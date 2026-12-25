import { extractLineValue, shellSingleQuote } from "../shell";
import type { ProvisionStep } from "../types";

export const tailscaleStep: ProvisionStep = {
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

    const dnsName = extractLineValue(res.stdout, "TS_DNS=");
    const deviceId = extractLineValue(res.stdout, "TS_ID=");

    if (dnsName || deviceId) {
      store.upsert(sandboxId, {
        ...(dnsName ? { tailscaleUrl: `https://${dnsName}` } : {}),
        ...(deviceId ? { tailscaleDeviceId: deviceId } : {}),
      });
    }
  },
};
