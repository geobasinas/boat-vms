import { api, isMobileDevice, unwrapPairingUrl } from "./api.js";
import { createVmActionSheet } from "./vmActionSheet.js";
import { renderVmCard } from "./vmCard.js";

export function createVmList({ container, showNotice }) {
  const state = {
    sandboxes: [],
    configured: true,
    busyIds: new Set(),
    refreshingIds: new Set(),
    confirmDeleteId: null,
    confirmDeleteTimer: null,
  };

  function setConfirmDelete(id) {
    if (state.confirmDeleteTimer) clearTimeout(state.confirmDeleteTimer);
    state.confirmDeleteId = id;
    render();
    if (id) {
      state.confirmDeleteTimer = setTimeout(() => {
        state.confirmDeleteId = null;
        render();
      }, 3000);
    }
  }

  function render() {
    if (!state.configured) {
      showNotice("Add BOAT_API_KEY and TS_AUTHKEY to your .env file, then restart Bun.");
      container.innerHTML = "";
      return;
    }

    if (state.sandboxes.length === 0) {
      container.innerHTML = `
        <div class="rounded-[10px] bg-[var(--surface)] px-4 py-3 text-[13px] text-[var(--muted)]">
          No VMs yet
        </div>
      `;
      return;
    }

    const mobile = isMobileDevice();
    container.innerHTML = state.sandboxes
      .map((vm) =>
        renderVmCard(vm, {
          busy: state.busyIds.has(vm.id),
          refreshing: state.refreshingIds.has(vm.id),
          confirmingDelete: state.confirmDeleteId === vm.id,
          mobile,
        }),
      )
      .join("");
  }

  async function load() {
    try {
      const data = await api("/api/sandboxes");
      state.configured = data.configured;
      state.sandboxes = data.sandboxes ?? [];
      if (state.configured) showNotice("");
      render();
    } catch (err) {
      showNotice(err.message);
    }
  }

  function prepend(sandbox) {
    state.sandboxes = [sandbox, ...state.sandboxes.filter((s) => s.id !== sandbox.id)];
    render();
  }

  const actionSheet = createVmActionSheet({
    onAction: (action, id) => void runAction(action, id),
  });

  async function runAction(action, id) {
    if (action === "menu") {
      const vm = state.sandboxes.find((s) => s.id === id);
      if (vm) actionSheet.open(vm);
      return;
    }

    if (action === "delete") {
      setConfirmDelete(id);
      return;
    }

    if (action === "refresh-pair") {
      state.refreshingIds.add(id);
      render();
      try {
        const refreshed = await api(`/api/sandboxes/${encodeURIComponent(id)}/pair`, { method: "POST" });
        if (!refreshed.t3PairUrl && !refreshed.tailscaleUrl) {
          showNotice("Could not generate a new pairing link yet.");
        } else {
          showNotice("");
          await load();
        }
      } catch (err) {
        showNotice(err.message);
      } finally {
        state.refreshingIds.delete(id);
        render();
      }
      return;
    }

    state.busyIds.add(id);
    render();

    try {
      if (action === "open") {
        const { url } = await api(`/api/sandboxes/${encodeURIComponent(id)}/open`, { method: "POST" });
        if (url) {
          window.location.href = url;
          await load();
        } else {
          showNotice("Pairing deep link is not ready yet. Click refresh to generate one.");
        }
      } else if (action === "open-mobile") {
        const refreshed = await api(`/api/sandboxes/${encodeURIComponent(id)}/pair`, { method: "POST" });
        const targetUrl = unwrapPairingUrl(refreshed.t3PairUrl, refreshed.tailscaleUrl);
        if (targetUrl) {
          let copied = false;
          try {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(targetUrl);
              copied = true;
            }
          } catch {}
          showNotice(
            copied
              ? "Pairing URL copied — paste it in T3 Code."
              : `Copy pairing URL for T3 Code: ${targetUrl}`,
          );
          window.location.href = "t3code://";
          await load();
        } else {
          showNotice("T3 pairing URL is not ready yet.");
        }
      } else if (action === "desktop") {
        let res = await api(`/api/sandboxes/${encodeURIComponent(id)}/desktop`, { method: "POST" });
        for (let i = 0; i < 8 && !res.url && res.provisioning; i++) {
          await new Promise((r) => setTimeout(r, 1500));
          res = await api(`/api/sandboxes/${encodeURIComponent(id)}/desktop`, { method: "POST" });
        }
        if (res.url) {
          window.open(res.url, "_blank", "noopener");
        } else {
          showNotice(res.message || "Desktop is still starting up. Try clicking Desktop again in a moment.");
        }
      } else if (action === "sleep") {
        await api(`/api/sandboxes/${encodeURIComponent(id)}/sleep`, { method: "POST" });
        await load();
      } else if (action === "wake") {
        await api(`/api/sandboxes/${encodeURIComponent(id)}/wake`, { method: "POST" });
        await load();
      } else if (action === "delete-confirm") {
        setConfirmDelete(null);
        await api(`/api/sandboxes/${encodeURIComponent(id)}`, { method: "DELETE" });
        state.sandboxes = state.sandboxes.filter((s) => s.id !== id);
        render();
      }
    } catch (err) {
      showNotice(err.message);
    } finally {
      state.busyIds.delete(id);
      render();
    }
  }

  container.addEventListener("click", (e) => {
    if (e.target.closest('a[data-action="open-link"]')) return;
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (id) void runAction(action, id);
  });

  return { load, prepend };
}
