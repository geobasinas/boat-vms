import type { AppConfig } from "../config";

interface TailscaleDevice {
  id: string;
  nodeId?: string;
  hostname?: string;
  name?: string;
}

export class TailscaleService {
  private readonly apiKey: string;

  constructor(config: AppConfig) {
    this.apiKey = config.tsApiKey;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  private authHeader(): string {
    return `Basic ${Buffer.from(`${this.apiKey}:`).toString("base64")}`;
  }

  async deleteDevice(params: { deviceId?: string; hostname?: string; tailscaleUrl?: string }): Promise<boolean> {
    if (!this.apiKey) return false;

    try {
      let targetId = params.deviceId;

      if (!targetId) {
        const listRes = await fetch("https://api.tailscale.com/api/v2/tailnet/-/devices", {
          headers: { Authorization: this.authHeader() },
        });
        if (!listRes.ok) return false;

        const data = (await listRes.json()) as { devices?: TailscaleDevice[] };
        const devices = data.devices ?? [];

        const expectedDns = params.tailscaleUrl
          ? params.tailscaleUrl.replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase()
          : "";
        const expectedHost = (params.hostname ?? "").toLowerCase();

        const match = devices.find((d) => {
          const dName = (d.name ?? "").replace(/\.$/, "").toLowerCase();
          const dHost = (d.hostname ?? "").toLowerCase();
          if (expectedDns && dName === expectedDns) return true;
          if (expectedHost && (dHost === expectedHost || dName.startsWith(`${expectedHost}.`))) {
            return true;
          }
          return false;
        });

        targetId = match?.id;
      }

      if (!targetId) return false;

      const delRes = await fetch(
        `https://api.tailscale.com/api/v2/device/${encodeURIComponent(targetId)}`,
        {
          method: "DELETE",
          headers: { Authorization: this.authHeader() },
        },
      );
      return delRes.ok;
    } catch {
      return false;
    }
  }
}
