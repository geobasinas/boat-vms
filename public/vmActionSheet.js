import { escapeHtml, sshDeepLink } from "./api.js";
import {
  iconChevronsUp,
  iconMonitor,
  iconMoonStar,
  iconRefreshCw,
  iconTerminal,
  iconTrash,
} from "./icons.js";

const ROW_CLASS =
  "flex w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5 text-left text-[14px] text-[var(--foreground)] transition-colors hover:bg-[var(--field-bg)] active:bg-[var(--control)]";

export function createVmActionSheet({ onAction }) {
  const overlay = document.createElement("div");
  overlay.id = "vm-sheet-overlay";
  overlay.className =
    "fixed inset-0 z-50 hidden items-end justify-center bg-[var(--backdrop)] backdrop-blur-[2px]";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "VM actions");
  overlay.innerHTML = `
    <div id="vm-sheet-panel" class="w-full rounded-t-[18px] bg-[var(--modal-bg)] px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div class="mb-2 px-3">
        <div id="vm-sheet-name" class="truncate text-[15px] font-semibold text-[var(--foreground)]"></div>
        <div id="vm-sheet-status" class="text-[12px] text-[var(--muted)]"></div>
      </div>
      <div id="vm-sheet-actions" class="space-y-0.5"></div>
    </div>
  `;
  document.body.appendChild(overlay);

  const nameEl = overlay.querySelector("#vm-sheet-name");
  const statusEl = overlay.querySelector("#vm-sheet-status");
  const actionsEl = overlay.querySelector("#vm-sheet-actions");

  let activeVm = null;
  let confirmDelete = false;

  function close() {
    activeVm = null;
    confirmDelete = false;
    overlay.classList.add("hidden");
    overlay.classList.remove("flex");
  }

  function renderActions() {
    if (!activeVm) return;
    const vm = activeVm;
    const rows = [];

    if (vm.uiState === "Running") {
      const sshUrl = sshDeepLink(vm);
      if (sshUrl) {
        rows.push(`
          <a href="${escapeHtml(sshUrl)}" data-sheet-close class="${ROW_CLASS}">
            <span class="text-[var(--muted)]">${iconTerminal(18)}</span>
            <span>Open SSH</span>
          </a>
        `);
      }
      rows.push(`
        <button type="button" data-sheet-action="desktop" class="${ROW_CLASS}">
          <span class="text-[var(--muted)]">${iconMonitor(18)}</span>
          <span>Open Desktop</span>
        </button>
        <button type="button" data-sheet-action="refresh-pair" class="${ROW_CLASS}">
          <span class="text-[var(--muted)]">${iconRefreshCw(17)}</span>
          <span>New pairing link</span>
        </button>
        <button type="button" data-sheet-action="sleep" class="${ROW_CLASS}">
          <span class="text-[var(--muted)]">${iconMoonStar(18)}</span>
          <span>Sleep VM</span>
        </button>
      `);
    } else if (vm.uiState === "Sleeping") {
      rows.push(`
        <button type="button" data-sheet-action="wake" class="${ROW_CLASS}">
          <span class="text-[var(--muted)]">${iconChevronsUp(18)}</span>
          <span>Wake VM</span>
        </button>
      `);
    }

    rows.push(`
      <button type="button" data-sheet-action="${confirmDelete ? "delete-confirm" : "delete"}"
        class="${ROW_CLASS} ${confirmDelete ? "bg-[var(--control)] font-medium" : ""}">
        <span class="text-[var(--muted)]">${iconTrash(18)}</span>
        <span>${confirmDelete ? "Tap again to delete" : "Delete VM"}</span>
      </button>
    `);

    actionsEl.innerHTML = rows.join("");
  }

  function open(vm) {
    activeVm = vm;
    confirmDelete = false;
    nameEl.textContent = vm.name;
    statusEl.textContent = vm.setupStatus === "error" ? "Setup failed" : vm.uiState;
    renderActions();
    overlay.classList.remove("hidden");
    overlay.classList.add("flex");
  }

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });

  actionsEl.addEventListener("click", (e) => {
    if (e.target.closest("[data-sheet-close]")) {
      close();
      return;
    }
    const btn = e.target.closest("button[data-sheet-action]");
    if (!btn || !activeVm) return;
    const action = btn.dataset.sheetAction;
    if (action === "delete") {
      confirmDelete = true;
      renderActions();
      return;
    }
    const id = activeVm.id;
    close();
    onAction(action, id);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && activeVm) close();
  });

  return { open, close };
}
