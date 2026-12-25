import type { AppConfig } from "../config";
import type { StateStore } from "../store/state";
import type { BoatService } from "./boat";

export interface ProvisionContext {
  sandboxId: string;
  sandboxName: string;
  hostname: string;
  config: AppConfig;
  boat: BoatService;
  store: StateStore;
}

export interface ProvisionStep {
  name: string;
  run: (ctx: ProvisionContext) => Promise<void>;
}

export function sanitizeHostname(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
  return cleaned || "boat-vm";
}

export function shellSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

// Add provisioning steps here one at a time
const PROVISION_STEPS: ProvisionStep[] = [
  {
    name: "Waiting for VM",
    run: async ({ sandboxId, boat }) => {
      await boat.waitReady(sandboxId);
    },
  },
  {
    name: "Setting up Tailscale",
    run: async ({ sandboxId, hostname, config, boat, store }) => {
      if (!config.tsAuthKey) {
        throw new Error("TS_AUTHKEY is missing in .env");
      }

      const safeHost = shellSingleQuote(hostname);
      const safeKey = shellSingleQuote(config.tsAuthKey);

      const script = `
set -euo pipefail

if ! command -v tailscale >/dev/null 2>&1; then
  curl -fsSL https://tailscale.com/install.sh | sh
fi

sudo systemctl enable --now tailscaled
sudo tailscale up --authkey=${safeKey} --ssh --hostname=${safeHost}
sudo tailscale set --operator=user

TS_DNS=$(tailscale status --json | jq -r '.Self.DNSName // empty' | sed 's/\\.$//')
TS_ID=$(tailscale status --json | jq -r '.Self.ID // empty')
printf 'TS_DNS=%s\n' "$TS_DNS"
printf 'TS_ID=%s\n' "$TS_ID"
`.trim();

      const res = await boat.runCommand(sandboxId, `bash -lc ${shellSingleQuote(script)}`, 300);
      if (res.exitCode !== 0) {
        const snippet = (res.stderr || res.stdout || "Tailscale setup failed").slice(-400);
        throw new Error(snippet);
      }

      const lines = (res.stdout ?? "").split(/\r?\n/);
      const dnsName = (lines.find((line) => line.startsWith("TS_DNS=")) ?? "")
        .slice("TS_DNS=".length)
        .trim();
      const deviceId = (lines.find((line) => line.startsWith("TS_ID=")) ?? "")
        .slice("TS_ID=".length)
        .trim();

      if (dnsName || deviceId) {
        store.upsert(sandboxId, {
          ...(dnsName ? { tailscaleUrl: `https://${dnsName}` } : {}),
          ...(deviceId ? { tailscaleDeviceId: deviceId } : {}),
        });
      }
    },
  },
  {
    name: "Installing T3 Code",
    run: async ({ sandboxId, boat }) => {
      const script = `
set -euo pipefail

if [ ! -x "$HOME/.local/bin/t3" ]; then
  curl -fsSL https://t3.codes/install.sh | sh
fi

# Protect T3 Code's SQLite DB across Boat sleep/wake
sudo touch /etc/boat-exact-stop
mkdir -p "$HOME/.boat"
cat > "$HOME/.boat/pre-stop" <<'PRESTOP'
#!/bin/bash
sudo systemctl stop t3code.service || true
PRESTOP
chmod +x "$HOME/.boat/pre-stop"

# Persistent systemd service serving T3 Code over Tailscale HTTPS
sudo tee /etc/systemd/system/t3code.service >/dev/null <<'UNIT'
[Unit]
Description=T3 Code Server (Tailscale Serve)
After=network-online.target tailscaled.service
Wants=network-online.target tailscaled.service

[Service]
User=user
WorkingDirectory=/home/user
Environment=PATH=/home/user/.local/bin:/usr/local/bin:/usr/bin:/bin
ExecStart=/home/user/.local/bin/t3 serve --tailscale-serve
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable --now t3code.service
`.trim();

      const res = await boat.runCommand(sandboxId, `bash -lc ${shellSingleQuote(script)}`, 300);
      if (res.exitCode !== 0) {
        const snippet = (res.stderr || res.stdout || "T3 Code setup failed").slice(-400);
        throw new Error(snippet);
      }
    },
  },
  {
    name: "Configuring T3 pairing",
    run: async ({ sandboxId, sandboxName, boat, store }) => {
      const safeName = shellSingleQuote(sandboxName);

      const script = `
set -euo pipefail

# Enable Linked Environments + set environmentName in ~/.t3/userdata/settings.json
mkdir -p "$HOME/.t3/userdata"
SETTINGS="$HOME/.t3/userdata/settings.json"
if [ -f "$SETTINGS" ] && jq empty "$SETTINGS" >/dev/null 2>&1; then
  TMP=$(mktemp)
  jq --arg name ${safeName} '. + {linkedEnvironmentsEnabled: true, environmentName: $name}' "$SETTINGS" > "$TMP"
  mv "$TMP" "$SETTINGS"
else
  jq -n --arg name ${safeName} '{linkedEnvironmentsEnabled: true, environmentName: $name}' > "$SETTINGS"
fi

# Restart t3code.service so it picks up settings.json, then wait briefly
sudo systemctl restart t3code.service
sleep 3

# Generate one-time Tailscale client deep link (t3code://pair...)
PAIR_OUT=$(timeout 15 "$HOME/.local/bin/t3" pair --tailscale 2>&1 || true)
PAIR_URL=$(printf '%s\n' "$PAIR_OUT" | grep -Eo 't3code://[^[:space:]]+' | head -n1 || true)
if [ -z "$PAIR_URL" ]; then
  HTTPS_PAIR=$(printf '%s\n' "$PAIR_OUT" | grep -Eo 'https://[^[:space:]]+/pair\?[^[:space:]]+' | head -n1 || true)
  if [ -n "$HTTPS_PAIR" ]; then
    PAIR_URL="t3code://pair?\${HTTPS_PAIR#*?}"
  fi
fi
printf 'T3_PAIR_URL=%s\n' "$PAIR_URL"
`.trim();

      const res = await boat.runCommand(sandboxId, `bash -lc ${shellSingleQuote(script)}`, 120);
      if (res.exitCode !== 0) {
        const snippet = (res.stderr || res.stdout || "T3 pairing setup failed").slice(-400);
        throw new Error(snippet);
      }

      const pairLine = (res.stdout ?? "")
        .split(/\r?\n/)
        .find((line) => line.startsWith("T3_PAIR_URL="));
      const pairUrl = pairLine ? pairLine.slice("T3_PAIR_URL=".length).trim() : "";

      if (pairUrl) {
        store.upsert(sandboxId, {
          t3PairUrl: pairUrl,
          paired: false,
        });
      }
    },
  },
  {
    name: "Setting up web terminal",
    run: async ({ sandboxId, boat, store }) => {
      await installTtydTerminal(sandboxId, boat, store);
    },
  },
];

async function installTtydTerminal(
  sandboxId: string,
  boat: BoatService,
  store: StateStore,
): Promise<string | null> {
  const script = `
set -euo pipefail

if [ ! -x /usr/local/bin/ttyd ]; then
  ARCH=$(uname -m)
  case "$ARCH" in
    x86_64|aarch64) ;;
    *) echo "Unsupported arch: $ARCH" >&2; exit 1 ;;
  esac
  sudo curl -fsSL "https://github.com/tsl0922/ttyd/releases/latest/download/ttyd.\${ARCH}" -o /usr/local/bin/ttyd
  sudo chmod +x /usr/local/bin/ttyd
fi

sudo tee /etc/systemd/system/ttyd.service >/dev/null <<'UNIT'
[Unit]
Description=ttyd Web Terminal (Tailscale Serve)
After=network-online.target tailscaled.service
Wants=network-online.target tailscaled.service

[Service]
User=user
WorkingDirectory=/home/user
Environment=TERM=xterm-256color
Environment=PATH=/home/user/.local/bin:/usr/local/bin:/usr/bin:/bin
ExecStart=/usr/local/bin/ttyd -W -i 127.0.0.1 -p 7681 -t fontSize=14 -t cursorStyle=bar -t cursorBlink=true bash -lc 'if command -v tmux >/dev/null 2>&1; then exec tmux new -A -s main; else exec bash -l; fi'
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable --now ttyd.service
sudo tailscale serve --bg --https=7681 http://127.0.0.1:7681

TS_DNS=$(tailscale status --json 2>/dev/null | jq -r '.Self.DNSName // empty' | sed 's/\\.$//')
if [ -n "$TS_DNS" ]; then
  printf 'TERMINAL_URL=https://%s:7681\n' "$TS_DNS"
fi
`.trim();

  const res = await boat.runCommand(sandboxId, `bash -lc ${shellSingleQuote(script)}`, 180);
  if (res.exitCode !== 0) {
    const snippet = (res.stderr || res.stdout || "Web terminal setup failed").slice(-400);
    throw new Error(snippet);
  }

  const termLine = (res.stdout ?? "")
    .split(/\r?\n/)
    .find((line) => line.startsWith("TERMINAL_URL="));
  const terminalUrl = termLine ? termLine.slice("TERMINAL_URL=".length).trim() : "";

  if (terminalUrl) {
    store.upsert(sandboxId, { terminalUrl });
    return terminalUrl;
  }
  return store.get(sandboxId)?.terminalUrl ?? null;
}

export class Provisioner {
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly config: AppConfig,
    private readonly boat: BoatService,
    private readonly store: StateStore,
  ) {}

  startInBackground(sandboxId: string, sandboxName: string): void {
    if (this.inFlight.has(sandboxId)) return;
    this.inFlight.add(sandboxId);

    const hostname = sanitizeHostname(sandboxName);
    this.store.upsert(sandboxId, {
      setupStatus: "setting_up",
      setupStep: "Starting",
      setupError: undefined,
      tailscaleHostname: hostname,
    });

    void this.run(sandboxId, sandboxName, hostname).finally(() => {
      this.inFlight.delete(sandboxId);
    });
  }

  private async run(sandboxId: string, sandboxName: string, hostname: string): Promise<void> {
    const ctx: ProvisionContext = {
      sandboxId,
      sandboxName,
      hostname,
      config: this.config,
      boat: this.boat,
      store: this.store,
    };

    try {
      for (const step of PROVISION_STEPS) {
        this.store.upsert(sandboxId, {
          setupStatus: "setting_up",
          setupStep: step.name,
        });
        await step.run(ctx);
      }

      this.store.upsert(sandboxId, {
        setupStatus: "ready",
        setupStep: undefined,
        setupError: undefined,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Provisioning failed";
      this.store.upsert(sandboxId, {
        setupStatus: "error",
        setupStep: undefined,
        setupError: message,
      });
    }
  }

  async refreshPairingUrl(sandboxId: string): Promise<{ tailscaleUrl: string | null; t3PairUrl: string | null }> {
    const script = `
set -euo pipefail
TS_DNS=$(tailscale status --json 2>/dev/null | jq -r '.Self.DNSName // empty' | sed 's/\\.$//')
PAIR_OUT=$(timeout 15 "$HOME/.local/bin/t3" pair --tailscale 2>&1 || true)
PAIR_URL=$(printf '%s\n' "$PAIR_OUT" | grep -Eo 't3code://[^[:space:]]+' | head -n1 || true)
if [ -z "$PAIR_URL" ]; then
  HTTPS_PAIR=$(printf '%s\n' "$PAIR_OUT" | grep -Eo 'https://[^[:space:]]+/pair\\?[^[:space:]]+' | head -n1 || true)
  if [ -n "$HTTPS_PAIR" ]; then
    PAIR_URL="t3code://pair?\${HTTPS_PAIR#*?}"
  fi
fi
printf 'TS_DNS=%s\n' "$TS_DNS"
printf 'T3_PAIR_URL=%s\n' "$PAIR_URL"
`.trim();

    const res = await this.boat.runCommand(sandboxId, `bash -lc ${shellSingleQuote(script)}`, 60);
    if (res.exitCode !== 0) {
      const snippet = (res.stderr || res.stdout || "Failed to generate pairing link").slice(-400);
      throw new Error(snippet);
    }

    const lines = (res.stdout ?? "").split(/\r?\n/);
    const dnsName = (lines.find((l) => l.startsWith("TS_DNS=")) ?? "").slice("TS_DNS=".length).trim();
    const pairUrl = (lines.find((l) => l.startsWith("T3_PAIR_URL=")) ?? "").slice("T3_PAIR_URL=".length).trim();

    const tailscaleUrl = dnsName ? `https://${dnsName}` : this.store.get(sandboxId)?.tailscaleUrl ?? null;
    const t3PairUrl = pairUrl || null;

    this.store.upsert(sandboxId, {
      ...(tailscaleUrl ? { tailscaleUrl } : {}),
      ...(t3PairUrl ? { t3PairUrl, paired: false } : {}),
    });

    return { tailscaleUrl, t3PairUrl };
  }

  async setupTerminal(sandboxId: string): Promise<string | null> {
    return installTtydTerminal(sandboxId, this.boat, this.store);
  }

  async deauthTailscale(sandboxId: string): Promise<void> {
    try {
      await this.boat.runCommand(
        sandboxId,
        "bash -lc 'if command -v tailscale >/dev/null 2>&1; then sudo tailscale logout || true; fi'",
        20,
      );
    } catch {
      // Ignore if VM is sleeping or unreachable so Boat deletion still succeeds
    }
  }
}
