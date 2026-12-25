import type { AppConfig } from "../config";
import type { StateStore } from "../store/state";
import type { BoatService } from "./boat";
import { extractLineValue, sanitizeHostname, shellSingleQuote } from "./provisioner/shell";
import { PROVISION_STEPS } from "./provisioner/steps/index";
import type { ProvisionContext } from "./provisioner/types";

export { sanitizeHostname, shellSingleQuote } from "./provisioner/shell";
export type { ProvisionContext, ProvisionStep } from "./provisioner/types";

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

    const dnsName = extractLineValue(res.stdout, "TS_DNS=");
    const pairUrl = extractLineValue(res.stdout, "T3_PAIR_URL=");

    const tailscaleUrl = dnsName ? `https://${dnsName}` : this.store.get(sandboxId)?.tailscaleUrl ?? null;
    const t3PairUrl = pairUrl || null;

    this.store.upsert(sandboxId, {
      ...(tailscaleUrl ? { tailscaleUrl } : {}),
      ...(t3PairUrl ? { t3PairUrl, paired: false } : {}),
    });

    return { tailscaleUrl, t3PairUrl };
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
