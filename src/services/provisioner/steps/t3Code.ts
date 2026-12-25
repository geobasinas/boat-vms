import { shellSingleQuote } from "../shell";
import type { ProvisionStep } from "../types";

export const t3CodeStep: ProvisionStep = {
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
};
