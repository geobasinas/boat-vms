import type { BoatService } from "../services/boat";
import { sanitizeHostname, type Provisioner } from "../services/provisioner";
import type { TailscaleService } from "../services/tailscale";
import type { StateStore } from "../store/state";
import type { VmSize } from "../types";
import { toViewModel } from "./viewModel";

const VALID_SIZES = new Set<VmSize>(["small", "default", "large", "xlarge"]);

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export async function handleSandboxRoutes(
  req: Request,
  path: string,
  deps: {
    boat: BoatService;
    tailscale: TailscaleService;
    store: StateStore;
    provisioner: Provisioner;
  },
): Promise<Response | null> {
  const { boat, tailscale, store, provisioner } = deps;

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

  const match = path.match(/^\/api\/sandboxes\/([^/]+)(?:\/([^/]+))?$/);
  if (!match) return null;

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

  if (req.method === "POST" && action === "desktop") {
    const desktop = await boat.getDesktop(sandboxId);
    return json(desktop);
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

  return null;
}
