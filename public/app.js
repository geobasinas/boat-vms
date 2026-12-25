import {
  iconCheck,
  iconChevronDown,
  iconChevronsUp,
  iconExternalLink,
  iconMoon,
  iconMoonStar,
  iconRefreshCw,
  iconSun,
  iconTerminal,
  iconTrash,
  iconX,
} from "./icons.js";

const POLL_MS = 4000;

const state = {
  sandboxes: [],
  environments: [],
  sizes: [
    { type: "small", available: true },
    { type: "default", available: true },
    { type: "large", available: true },
    { type: "xlarge", available: true },
  ],
  selectedSize: "default",
  selectedEnv: "",
  envMenuOpen: false,
  configured: true,
  busyIds: new Set(),
  refreshingIds: new Set(),
  confirmDeleteId: null,
  confirmDeleteTimer: null,
};

const els = {
  usageSummary: document.getElementById("usage-summary"),
  themeToggleBtn: document.getElementById("theme-toggle-btn"),
  openNewVmBtn: document.getElementById("open-new-vm-btn"),
  noticeBanner: document.getElementById("notice-banner"),
  vmList: document.getElementById("vm-list"),
  overlay: document.getElementById("new-vm-overlay"),
  panel: document.getElementById("new-vm-panel"),
  form: document.getElementById("new-vm-form"),
  sizeGroup: document.getElementById("size-group"),
  envDropdown: document.getElementById("env-dropdown"),
  envTrigger: document.getElementById("env-trigger"),
  envTriggerLabel: document.getElementById("env-trigger-label"),
  envChevron: document.getElementById("env-chevron"),
  envMenu: document.getElementById("env-menu"),
  formError: document.getElementById("form-error"),
  createBtn: document.getElementById("create-vm-btn"),
  termOverlay: document.getElementById("terminal-overlay"),
  termIcon: document.getElementById("terminal-modal-icon"),
  termTitle: document.getElementById("terminal-modal-title"),
  termExt: document.getElementById("terminal-modal-ext"),
  termClose: document.getElementById("terminal-modal-close"),
  termIframe: document.getElementById("terminal-iframe"),
};

els.envChevron.innerHTML = iconChevronDown(16);
els.termIcon.innerHTML = iconTerminal(16);
els.termExt.innerHTML = iconExternalLink(15);
els.termClose.innerHTML = iconX(16);

function isMobileDevice() {
  return (
    window.matchMedia("(pointer: coarse)").matches ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  );
}

function sshDeepLink(vm) {
  if (!vm.tailscaleUrl) return null;
  try {
    const host = new URL(vm.tailscaleUrl).hostname;
    return host ? `ssh://user@${host}` : null;
  } catch {
    return null;
  }
}

function unwrapPairingUrl(pairUrl, fallbackUrl) {
  if (!pairUrl) return fallbackUrl || null;
  if (pairUrl.startsWith("https://") || pairUrl.startsWith("http://")) return pairUrl;
  try {
    const u = new URL(pairUrl);
    const inner = u.searchParams.get("pairingUrl");
    if (inner) {
      return u.hash && !inner.includes("#") ? `${inner}${u.hash}` : inner;
    }
  } catch {}
  return fallbackUrl || null;
}

function openTerminalModal(name, url) {
  els.termTitle.textContent = name;
  els.termExt.href = url;
  els.termIframe.src = url;
  els.termOverlay.classList.remove("hidden");
  els.termOverlay.classList.add("flex");
}

function closeTerminalModal() {
  if (els.termOverlay.classList.contains("hidden")) return;
  els.termOverlay.classList.add("hidden");
  els.termOverlay.classList.remove("flex");
  els.termIframe.src = "about:blank";
}

function getTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function renderThemeIcon() {
  const dark = getTheme() === "dark";
  els.themeToggleBtn.innerHTML = dark ? iconSun(16) : iconMoon(16);
  els.themeToggleBtn.title = dark ? "Switch to light mode" : "Switch to dark mode";
}

function applyTheme(theme, persist = true) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  root.style.backgroundColor = theme === "dark" ? "#111111" : "#FCFCFC";
  if (persist) {
    try {
      localStorage.setItem("theme", theme);
    } catch {}
  }
  renderThemeIcon();
  window.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }));
}

els.themeToggleBtn.addEventListener("click", () => {
  applyTheme(getTheme() === "dark" ? "light" : "dark", true);
});

window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  let saved = null;
  try {
    saved = localStorage.getItem("theme");
  } catch {}
  if (!saved) {
    applyTheme(e.matches ? "dark" : "light", false);
  }
});

renderThemeIcon();

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function showNotice(message) {
  if (!message) {
    els.noticeBanner.classList.add("hidden");
    els.noticeBanner.textContent = "";
    return;
  }
  els.noticeBanner.textContent = message;
  els.noticeBanner.classList.remove("hidden");
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderSizeGroup() {
  els.sizeGroup.innerHTML = state.sizes
    .map((item) => {
      const selected = item.type === state.selectedSize;
      const disabled = !item.available;
      return `
        <button
          type="button"
          role="radio"
          aria-checked="${selected}"
          data-size="${item.type}"
          ${disabled ? `disabled title="${escapeHtml(item.reason || "Plan required")}"` : ""}
          class="cursor-pointer rounded-[7px] py-1.5 text-[12px] font-medium transition-colors ${
            selected
              ? "bg-[var(--control)] text-[var(--foreground)]"
              : "text-[var(--muted)] hover:text-[var(--foreground)]"
          } ${disabled ? "cursor-not-allowed opacity-40" : ""}"
        >
          ${item.type}
        </button>
      `;
    })
    .join("");
}

function setEnvMenuOpen(open) {
  state.envMenuOpen = open;
  els.envTrigger.setAttribute("aria-expanded", String(open));
  els.envMenu.classList.toggle("hidden", !open);
  els.envChevron.style.transform = open ? "rotate(180deg)" : "";
}

function renderEnvironments() {
  if (!state.selectedEnv || !state.environments.some((e) => e.name === state.selectedEnv)) {
    const def = state.environments.find((e) => e.isDefault);
    state.selectedEnv = def ? def.name : state.environments[0]?.name || "";
  }

  if (state.selectedEnv) {
    els.envTriggerLabel.textContent = state.selectedEnv;
    els.envTriggerLabel.classList.remove("text-[var(--muted)]");
    els.envTriggerLabel.classList.add("text-[var(--foreground)]");
  } else {
    els.envTriggerLabel.textContent = "Select environment";
    els.envTriggerLabel.classList.add("text-[var(--muted)]");
    els.envTriggerLabel.classList.remove("text-[var(--foreground)]");
  }

  if (state.environments.length === 0) {
    els.envMenu.innerHTML = `
      <div class="px-2.5 py-1.5 text-[12px] text-[var(--muted)]">No environments found</div>
    `;
    return;
  }

  els.envMenu.innerHTML = state.environments
    .map((env) => {
      const selected = env.name === state.selectedEnv;
      return `
        <button
          type="button"
          role="option"
          aria-selected="${selected}"
          data-env="${escapeHtml(env.name)}"
          class="flex w-full cursor-pointer items-center justify-between rounded-[7px] px-2.5 py-1.5 text-left text-[13px] ${
            selected
              ? "bg-[var(--control)] font-medium text-[var(--foreground)]"
              : "text-[var(--foreground)] hover:bg-[var(--surface)]"
          }"
        >
          <span class="truncate">${escapeHtml(env.name)}</span>
          ${selected ? `<span class="ml-2 shrink-0 text-[var(--muted)]">${iconCheck(14)}</span>` : ""}
        </button>
      `;
    })
    .join("");
}

function renderSandboxes() {
  if (!state.configured) {
    showNotice("Add BOAT_API_KEY and TS_AUTHKEY to your .env file, then restart Bun.");
    els.vmList.innerHTML = "";
    return;
  }

  if (state.sandboxes.length === 0) {
    els.vmList.innerHTML = `
      <div class="rounded-[10px] bg-[var(--surface)] px-4 py-3 text-[13px] text-[var(--muted)]">
        No VMs yet
      </div>
    `;
    return;
  }

  els.vmList.innerHTML = state.sandboxes
    .map((vm) => {
      const busy = state.busyIds.has(vm.id);
      const refreshing = state.refreshingIds.has(vm.id);
      const confirmingDelete = state.confirmDeleteId === vm.id;
      const statusLabel = vm.setupStatus === "error" ? "Setup failed" : vm.uiState;
      const statusTitle = vm.setupError ? ` title="${escapeHtml(vm.setupError)}"` : "";

      const iconBtnClass =
        "flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] text-[var(--muted)] transition-colors hover:bg-[var(--control)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40";

      let actions = "";
      if (vm.uiState === "Running") {
        const mobile = isMobileDevice();
        const openControl = mobile
          ? `
            <button
              type="button"
              data-action="open-mobile"
              data-id="${escapeHtml(vm.id)}"
              ${busy ? "disabled" : ""}
              class="cursor-pointer rounded-[8px] bg-[var(--control)] px-3.5 py-2 text-[13px] font-medium leading-none text-[var(--foreground)] transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Open T3
            </button>
          `
          : vm.openUrl
          ? `
            <a
              href="${escapeHtml(vm.openUrl)}"
              data-action="open-link"
              data-id="${escapeHtml(vm.id)}"
              class="inline-flex cursor-pointer items-center rounded-[8px] bg-[var(--control)] px-3.5 py-2 text-[13px] font-medium leading-none text-[var(--foreground)] transition-opacity hover:opacity-85 ${
                busy ? "pointer-events-none opacity-40" : ""
              }"
            >
              Open T3
            </a>
          `
          : `
            <button
              type="button"
              data-action="open"
              data-id="${escapeHtml(vm.id)}"
              ${busy ? "disabled" : ""}
              class="cursor-pointer rounded-[8px] bg-[var(--control)] px-3.5 py-2 text-[13px] font-medium leading-none text-[var(--foreground)] transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Open T3
            </button>
          `;

        const mobileSsh = mobile ? sshDeepLink(vm) : null;
        const terminalControl = mobileSsh
          ? `
            <a
              href="${escapeHtml(mobileSsh)}"
              aria-label="Open SSH in Termius for ${escapeHtml(vm.name)}"
              title="Open in Termius (SSH)"
              class="${iconBtnClass} ${busy ? "pointer-events-none opacity-40" : ""}"
            >
              ${iconTerminal(17)}
            </a>
          `
          : `
            <button
              type="button"
              data-action="terminal"
              data-id="${escapeHtml(vm.id)}"
              aria-label="Open terminal for ${escapeHtml(vm.name)}"
              title="Open terminal"
              ${busy ? "disabled" : ""}
              class="${iconBtnClass}"
            >
              ${iconTerminal(17)}
            </button>
          `;

        actions = `
          ${openControl}
          ${terminalControl}
          <button
            type="button"
            data-action="refresh-pair"
            data-id="${escapeHtml(vm.id)}"
            aria-label="New pairing link for ${escapeHtml(vm.name)}"
            title="New pairing link"
            ${busy || refreshing ? "disabled" : ""}
            class="${iconBtnClass}"
          >
            <span class="${refreshing ? "animate-spin" : ""}">${iconRefreshCw(15)}</span>
          </button>
          <button
            type="button"
            data-action="sleep"
            data-id="${escapeHtml(vm.id)}"
            aria-label="Sleep ${escapeHtml(vm.name)}"
            title="Sleep"
            ${busy ? "disabled" : ""}
            class="${iconBtnClass}"
          >
            ${iconMoonStar(18)}
          </button>
        `;
      } else if (vm.uiState === "Sleeping") {
        actions = `
          <button
            type="button"
            data-action="wake"
            data-id="${escapeHtml(vm.id)}"
            aria-label="Wake ${escapeHtml(vm.name)}"
            title="Wake"
            ${busy ? "disabled" : ""}
            class="${iconBtnClass}"
          >
            ${iconChevronsUp(18)}
          </button>
        `;
      }

      const deleteBtn = confirmingDelete
        ? `
          <button
            type="button"
            data-action="delete-confirm"
            data-id="${escapeHtml(vm.id)}"
            ${busy ? "disabled" : ""}
            class="cursor-pointer rounded-[8px] bg-[var(--control)] px-2.5 py-2 text-[12px] font-medium leading-none text-[var(--foreground)]"
          >
            Delete?
          </button>
        `
        : `
          <button
            type="button"
            data-action="delete"
            data-id="${escapeHtml(vm.id)}"
            aria-label="Delete ${escapeHtml(vm.name)}"
            title="Delete"
            ${busy ? "disabled" : ""}
            class="${iconBtnClass}"
          >
            ${iconTrash(18)}
          </button>
        `;

      return `
        <article class="flex min-h-[56px] items-center justify-between gap-3 rounded-[10px] bg-[var(--surface)] px-4 py-2.5">
          <div class="min-w-0 flex-1">
            <div class="truncate text-[14px] font-medium leading-snug text-[var(--foreground)]">
              ${escapeHtml(vm.name)}
            </div>
            <div class="mt-0.5 text-[12px] leading-snug text-[var(--muted)]"${statusTitle}>
              ${escapeHtml(statusLabel)}
            </div>
          </div>
          <div class="flex shrink-0 items-center gap-1.5">
            ${actions}
            ${deleteBtn}
          </div>
        </article>
      `;
    })
    .join("");
}

function openModal() {
  els.formError.classList.add("hidden");
  els.overlay.classList.remove("hidden");
  els.overlay.classList.add("flex");
  void loadMeta();
}

function closeModal() {
  setEnvMenuOpen(false);
  els.overlay.classList.add("hidden");
  els.overlay.classList.remove("flex");
}

async function loadMeta() {
  try {
    const data = await api("/api/meta");
    state.configured = data.configured;
    if (Array.isArray(data.environments)) {
      state.environments = data.environments;
      renderEnvironments();
    }
    if (Array.isArray(data.sizes) && data.sizes.length > 0) {
      state.sizes = data.sizes;
      if (!state.sizes.some((s) => s.type === state.selectedSize && s.available)) {
        const fallback = state.sizes.find((s) => s.available);
        if (fallback) state.selectedSize = fallback.type;
      }
      renderSizeGroup();
    }
  } catch (err) {
    els.formError.textContent = err.message;
    els.formError.classList.remove("hidden");
  }
}

async function loadUsage() {
  try {
    const data = await api("/api/usage");
    const u = data.usage;
    if (!data.configured || !u) {
      els.usageSummary.innerHTML = "";
      return;
    }

    const parts = [];
    if (typeof u.vmHoursRemaining === "number") {
      const hrs = u.vmHoursRemaining >= 100
        ? Math.round(u.vmHoursRemaining).toString()
        : u.vmHoursRemaining.toFixed(1);
      parts.push(`<span class="font-medium text-[var(--foreground)]">${hrs}h</span> left`);
    }
    if (typeof u.usageDollars === "number") {
      parts.push(`<span class="font-medium text-[var(--foreground)]">$${u.usageDollars.toFixed(2)}</span> used`);
    }
    if (u.renewsAt) {
      const dt = new Date(u.renewsAt);
      if (Number.isFinite(dt.getTime())) {
        const dd = String(dt.getDate()).padStart(2, "0");
        const mm = String(dt.getMonth() + 1).padStart(2, "0");
        const yyyy = dt.getFullYear();
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const renewStart = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
        const days = Math.max(0, Math.round((renewStart - todayStart) / 86400000));
        parts.push(
          `Renews <span class="font-medium text-[var(--foreground)]">${dd}/${mm}/${yyyy}</span> (${days}d)`,
        );
      }
    }

    els.usageSummary.innerHTML = parts.join('<span class="mx-1.5 opacity-40">·</span>');
  } catch {
    // Best-effort; keep UI clean if usage endpoint fails
  }
}

async function loadSandboxes() {
  try {
    const data = await api("/api/sandboxes");
    state.configured = data.configured;
    state.sandboxes = data.sandboxes ?? [];
    if (state.configured) showNotice("");
    renderSandboxes();
  } catch (err) {
    showNotice(err.message);
  }
}

function setConfirmDelete(id) {
  if (state.confirmDeleteTimer) clearTimeout(state.confirmDeleteTimer);
  state.confirmDeleteId = id;
  renderSandboxes();
  if (id) {
    state.confirmDeleteTimer = setTimeout(() => {
      state.confirmDeleteId = null;
      renderSandboxes();
    }, 3000);
  }
}

// Event wiring
els.openNewVmBtn.addEventListener("click", openModal);

els.overlay.addEventListener("click", (e) => {
  if (e.target === els.overlay) closeModal();
});

els.termOverlay.addEventListener("click", (e) => {
  if (e.target === els.termOverlay) closeTerminalModal();
});

els.termClose.addEventListener("click", closeTerminalModal);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!els.termOverlay.classList.contains("hidden")) {
      closeTerminalModal();
    } else if (state.envMenuOpen) {
      setEnvMenuOpen(false);
    } else if (!els.overlay.classList.contains("hidden")) {
      closeModal();
    }
  }
});

document.addEventListener("click", (e) => {
  if (state.envMenuOpen && !els.envDropdown.contains(e.target)) {
    setEnvMenuOpen(false);
  }
});

els.envTrigger.addEventListener("click", () => {
  setEnvMenuOpen(!state.envMenuOpen);
});

els.envMenu.addEventListener("click", (e) => {
  const opt = e.target.closest("button[data-env]");
  if (!opt) return;
  state.selectedEnv = opt.dataset.env;
  renderEnvironments();
  setEnvMenuOpen(false);
});

els.sizeGroup.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-size]");
  if (!btn || btn.disabled) return;
  state.selectedSize = btn.dataset.size;
  renderSizeGroup();
});

els.form.addEventListener("submit", async (e) => {
  e.preventDefault();
  els.formError.classList.add("hidden");
  els.createBtn.disabled = true;
  els.createBtn.textContent = "Creating…";

  try {
    const { sandbox } = await api("/api/sandboxes", {
      method: "POST",
      body: JSON.stringify({
        type: state.selectedSize,
        environment: state.selectedEnv || undefined,
      }),
    });
    state.sandboxes = [sandbox, ...state.sandboxes.filter((s) => s.id !== sandbox.id)];
    renderSandboxes();
    closeModal();
  } catch (err) {
    els.formError.textContent = err.message;
    els.formError.classList.remove("hidden");
  } finally {
    els.createBtn.disabled = false;
    els.createBtn.textContent = "Create";
  }
});

els.vmList.addEventListener("click", async (e) => {
  const link = e.target.closest('a[data-action="open-link"]');
  if (link) {
    // Let the browser open the t3code:// deep link directly in desktop/mobile T3 Code
    return;
  }

  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;
  if (!id) return;

  if (action === "delete") {
    setConfirmDelete(id);
    return;
  }

  if (action === "refresh-pair") {
    state.refreshingIds.add(id);
    renderSandboxes();
    try {
      const refreshed = await api(`/api/sandboxes/${encodeURIComponent(id)}/pair`, { method: "POST" });
      if (!refreshed.t3PairUrl && !refreshed.tailscaleUrl) {
        showNotice("Could not generate a new pairing link yet.");
      } else {
        showNotice("");
        await loadSandboxes();
      }
    } catch (err) {
      showNotice(err.message);
    } finally {
      state.refreshingIds.delete(id);
      renderSandboxes();
    }
    return;
  }

  state.busyIds.add(id);
  renderSandboxes();

  try {
    if (action === "open") {
      const { url } = await api(`/api/sandboxes/${encodeURIComponent(id)}/open`, { method: "POST" });
      if (url) {
        window.location.href = url;
        await loadSandboxes();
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
        await loadSandboxes();
      } else {
        showNotice("T3 pairing URL is not ready yet.");
      }
    } else if (action === "terminal") {
      const vm = state.sandboxes.find((s) => s.id === id);
      const name = vm?.name || id;
      if (vm?.terminalUrl) {
        openTerminalModal(name, vm.terminalUrl);
      } else {
        const { url } = await api(`/api/sandboxes/${encodeURIComponent(id)}/terminal`, { method: "POST" });
        if (url) {
          openTerminalModal(name, url);
          await loadSandboxes();
        } else {
          showNotice("Terminal URL is not ready yet. Make sure Tailscale is connected on this VM.");
        }
      }
    } else if (action === "sleep") {
      await api(`/api/sandboxes/${encodeURIComponent(id)}/sleep`, { method: "POST" });
      await loadSandboxes();
    } else if (action === "wake") {
      await api(`/api/sandboxes/${encodeURIComponent(id)}/wake`, { method: "POST" });
      await loadSandboxes();
    } else if (action === "delete-confirm") {
      setConfirmDelete(null);
      await api(`/api/sandboxes/${encodeURIComponent(id)}`, { method: "DELETE" });
      state.sandboxes = state.sandboxes.filter((s) => s.id !== id);
      renderSandboxes();
    }
  } catch (err) {
    showNotice(err.message);
  } finally {
    state.busyIds.delete(id);
    renderSandboxes();
  }
});

// Initial load + gentle polling
renderSizeGroup();
void loadSandboxes();
void loadUsage();
void loadMeta();
setInterval(() => {
  if (!document.hidden) void loadSandboxes();
}, POLL_MS);
setInterval(() => {
  if (!document.hidden) void loadUsage();
}, 30000);
