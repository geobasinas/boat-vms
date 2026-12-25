import type { Sandbox } from "@boatdev/sdk";
import type { AppConfig } from "../config";
import { BoatService, formatBoatError } from "../services/boat";
import { sanitizeHostname, type Provisioner } from "../services/provisioner";
import type { TailscaleService } from "../services/tailscale";
import type { StateStore } from "../store/state";
import type { UiVmState, VmSize, VmViewModel } from "../types";

const VALID_SIZES = new Set<VmSize>(["small", "default", "large", "xlarge"]);

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function mapUiState(rawState: string, setupStatus?: string): UiVmState {
  if (setupStatus === "setting_up") return "Setting up";
  const s = rawState.toLowerCase();
  if (s === "archived" || s === "stopped" || s === "archiving" || s === "stopping") {
    return "Sleeping";
  }
  if (s === "creating" || s === "starting" || s === "restoring" || s === "pending") {
    return "Setting up";
  }
  return "Running";
}

function toViewModel(sb: Sandbox, store: StateStore): VmViewModel {
  const meta = store.get(sb.id);
  const rawState = String(sb.state ?? "unknown");
  const uiState = mapUiState(rawState, meta?.setupStatus);
  const tailscaleUrl = meta?.tailscaleUrl ?? null;
  const terminalUrl = meta?.terminalUrl ?? null;
  const t3PairUrl = meta?.t3PairUrl ?? null;

  return {
    id: sb.id,
    name: sb.name || sb.id,
    rawState,
    uiState,
    size: String((sb as { type?: string }).type ?? "default"),
    tailscaleUrl,
    terminalUrl,
    t3PairUrl,
    openUrl: t3PairUrl,
    setupStatus: meta?.setupStatus ?? "idle",
    setupStep: meta?.setupStep ?? null,
    setupError: meta?.setupError ?? null,
  };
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
      // GET /api/health
      if (req.method === "GET" && path === "/api/health") {
        return json({
          ok: true,
          boatConfigured: boat.isConfigured(),
          tailscaleConfigured: Boolean(config.tsAuthKey),
        });
      }

      // GET /api/usage (remaining hours, dollar usage, renewal date)
      if (req.method === "GET" && path === "/api/usage") {
        if (!boat.isConfigured()) {
          return json({ configured: false, usage: null });
        }
        const usage = await boat.getUsage();
        return json({ configured: true, usage });
      }

      // GET /api/meta (environments + available sizes for the New VM modal)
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

      // GET /api/sandboxes
      if (req.method === "GET" && path === "/api/sandboxes") {
        if (!boat.isConfigured()) {
          return json({ configured: false, sandboxes: [] });
        }
        const rawList = await boat.listSandboxes();
        const activeIds = new Set(rawList.map((s) => s.id));
        store.pruneMissing(activeIds);

        const sandboxes = rawList
          .filter((s) => String(s.state) !== "deleted" && String(s.state) !== "cancelled")
          .map((s) => toViewModel(s, store));

        return json({ configured: true, sandboxes });
      }

      // POST /api/sandboxes
      if (req.method === "POST" && path === "/api/sandboxes") {
        const body = (await req.json().catch(() => ({}))) as {
          type?: string;
          environment?: string;
        };
        const size = (body.type ?? "default") as VmSize;
        if (!VALID_SIZES.has(size)) {
          return json({ error: "Invalid VM size" }, 400);
        }

        const created = await boat.createSandbox({
          type: size,
          environment: body.environment?.trim() || undefined,
        });

        provisioner.startInBackground(created.id, created.name || created.id);
        return json({ sandbox: toViewModel(created, store) }, 201);
      }

      // Sandbox-specific routes: /api/sandboxes/:id[/action]
      const match = path.match(/^\/api\/sandboxes\/([^/]+)(?:\/([^/]+))?$/);
      if (match) {
        const sandboxId = decodeURIComponent(match[1]);
        const action = match[2];

        if (req.method === "POST" && action === "sleep") {
          await boat.stopSandbox(sandboxId);
          return json({ ok: true });
        }

        if (req.method === "POST" && action === "wake") {
          await boat.resumeSandbox(sandboxId);
          return json({ ok: true });
        }

        if (req.method === "POST" && action === "pair") {
          const refreshed = await provisioner.refreshPairingUrl(sandboxId);
          return json({
            tailscaleUrl: refreshed.tailscaleUrl,
            t3PairUrl: refreshed.t3PairUrl,
          });
        }

        if (req.method === "POST" && action === "open") {
          const existing = store.get(sandboxId);
          if (existing?.t3PairUrl) {
            return json({ url: existing.t3PairUrl });
          }
          const refreshed = await provisioner.refreshPairingUrl(sandboxId);
          return json({ url: refreshed.t3PairUrl });
        }

        if (req.method === "POST" && action === "terminal") {
          const existing = store.get(sandboxId);
          if (existing?.terminalUrl) {
            return json({ url: existing.terminalUrl });
          }
          const url = await provisioner.setupTerminal(sandboxId);
          return json({ url });
        }

        if (req.method === "DELETE" && !action) {
          const meta = store.get(sandboxId);
          let fallbackHostname = meta?.tailscaleHostname;
          if (!fallbackHostname && !meta?.tailscaleDeviceId) {
            try {
              const all = await boat.listSandboxes();
              const found = all.find((s) => s.id === sandboxId);
              if (found?.name) fallbackHostname = sanitizeHostname(found.name);
            } catch {
              // Ignore lookup failure
            }
          }

          await provisioner.deauthTailscale(sandboxId);
          await tailscale.deleteDevice({
            deviceId: meta?.tailscaleDeviceId,
            hostname: fallbackHostname,
            tailscaleUrl: meta?.tailscaleUrl,
          });
          await boat.deleteSandbox(sandboxId);
          store.remove(sandboxId);
          return json({ ok: true });
        }
      }

      return json({ error: "Not found" }, 404);
    } catch (err) {
      const formatted = await formatBoatError(err);
      return json({ error: formatted.message }, formatted.status);
    }
  };
}
