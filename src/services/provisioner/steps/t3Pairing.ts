import { extractLineValue, shellSingleQuote } from "../shell";
import type { ProvisionStep } from "../types";

export const t3PairingStep: ProvisionStep = {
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

    const pairUrl = extractLineValue(res.stdout, "T3_PAIR_URL=");
    if (pairUrl) {
      store.upsert(sandboxId, {
        t3PairUrl: pairUrl,
        paired: false,
      });
    }
  },
};
