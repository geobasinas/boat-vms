import type { AppConfig } from "../config";
import { BoatService, formatBoatError } from "../services/boat";
import type { Provisioner } from "../services/provisioner";
import type { TailscaleService } from "../services/tailscale";
import type { StateStore } from "../store/state";
import { handleSandboxRoutes } from "./sandboxes";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export function createApiHandler(deps: {
  config: AppConfig;
  boat: BoatService;
  tailscale: TailscaleService;
  store: StateStore;
  provisioner: Provisioner;
}) {
  const { config, boat, tailscale, store, provisioner } = deps;

  return async function handleApi(req: Request, url: URL): Promise<Response | null> {
    const path = url.pathname;
    if (!path.startsWith("/api/")) return null;

    try {
      if (req.method === "GET" && path === "/api/health") {
        return json({
          ok: true,
          boatConfigured: boat.isConfigured(),
          tailscaleConfigured: Boolean(config.tsAuthKey),
        });
      }

      if (req.method === "GET" && path === "/api/usage") {
        if (!boat.isConfigured()) {
          return json({ configured: false, usage: null });
        }
        const usage = await boat.getUsage();
        return json({ configured: true, usage });
      }

      if (req.method === "GET" && path === "/api/meta") {
        if (!boat.isConfigured()) {
          return json({
            configured: false,
            environments: [],
            sizes: [
              { type: "small", available: true },
              { type: "default", available: true },
              { type: "large", available: true },
              { type: "xlarge", available: true },
            ],
          });
        }

        const [environments, sizes] = await Promise.all([
          boat.listEnvironments(),
          boat.listSizes(),
        ]);
        return json({ configured: true, environments, sizes });
      }

      const sandboxRes = await handleSandboxRoutes(req, path, {
        boat,
        tailscale,
        store,
        provisioner,
      });
      if (sandboxRes) return sandboxRes;

      return json({ error: "Not found" }, 404);
    } catch (err) {
      const formatted = await formatBoatError(err);
      return json({ error: formatted.message }, formatted.status);
    }
  };
}
