import { escapeHtml, sshDeepLink } from "./api.js";
import {
  iconChevronsUp,
  iconEllipsis,
  iconMonitor,
  iconMoonStar,
  iconRefreshCw,
  iconTerminal,
  iconTrash,
} from "./icons.js";

const ICON_BTN_CLASS =
  "flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] text-[var(--muted)] transition-colors hover:bg-[var(--control)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40";

export function renderVmCard(vm, { busy, refreshing, confirmingDelete, mobile }) {
  const statusLabel = vm.setupStatus === "error" ? "Setup failed" : vm.uiState;
  const statusTitle = vm.setupError ? ` title="${escapeHtml(vm.setupError)}"` : "";

  let actions = "";
  if (vm.uiState === "Running") {
    const openControl = mobile
      ? `<button type="button" data-action="open-mobile" data-id="${escapeHtml(vm.id)}" ${busy ? "disabled" : ""}
          class="cursor-pointer rounded-[8px] bg-[var(--control)] px-3.5 py-2 text-[13px] font-medium leading-none text-[var(--foreground)] transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40">Open T3</button>`
      : vm.openUrl
        ? `<a href="${escapeHtml(vm.openUrl)}" data-action="open-link" data-id="${escapeHtml(vm.id)}"
            class="inline-flex cursor-pointer items-center rounded-[8px] bg-[var(--control)] px-3.5 py-2 text-[13px] font-medium leading-none text-[var(--foreground)] transition-opacity hover:opacity-85 ${busy ? "pointer-events-none opacity-40" : ""}">Open T3</a>`
        : `<button type="button" data-action="open" data-id="${escapeHtml(vm.id)}" ${busy ? "disabled" : ""}
            class="cursor-pointer rounded-[8px] bg-[var(--control)] px-3.5 py-2 text-[13px] font-medium leading-none text-[var(--foreground)] transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40">Open T3</button>`;

    const sshUrl = sshDeepLink(vm);
    const terminalControl = sshUrl
      ? `<a href="${escapeHtml(sshUrl)}" aria-label="Open SSH for ${escapeHtml(vm.name)}" title="Open SSH (${escapeHtml(sshUrl)})"
          class="${ICON_BTN_CLASS} ${busy ? "pointer-events-none opacity-40" : ""}">${iconTerminal(17)}</a>`
      : "";

    actions = `
      ${openControl}
      ${terminalControl}
      <button type="button" data-action="desktop" data-id="${escapeHtml(vm.id)}" aria-label="Open desktop for ${escapeHtml(vm.name)}" title="Open desktop" ${busy ? "disabled" : ""} class="${ICON_BTN_CLASS}">
        ${iconMonitor(17)}
      </button>
      <button type="button" data-action="refresh-pair" data-id="${escapeHtml(vm.id)}" aria-label="New pairing link for ${escapeHtml(vm.name)}" title="New pairing link" ${busy || refreshing ? "disabled" : ""} class="${ICON_BTN_CLASS}">
        <span class="${refreshing ? "animate-spin" : ""}">${iconRefreshCw(15)}</span>
      </button>
      <button type="button" data-action="sleep" data-id="${escapeHtml(vm.id)}" aria-label="Sleep ${escapeHtml(vm.name)}" title="Sleep" ${busy ? "disabled" : ""} class="${ICON_BTN_CLASS}">
        ${iconMoonStar(18)}
      </button>
    `;
  } else if (vm.uiState === "Sleeping") {
    actions = `
      <button type="button" data-action="wake" data-id="${escapeHtml(vm.id)}" aria-label="Wake ${escapeHtml(vm.name)}" title="Wake" ${busy ? "disabled" : ""} class="${ICON_BTN_CLASS}">
        ${iconChevronsUp(18)}
      </button>
    `;
  }

  const deleteBtn = confirmingDelete
    ? `<button type="button" data-action="delete-confirm" data-id="${escapeHtml(vm.id)}" ${busy ? "disabled" : ""} class="cursor-pointer rounded-[8px] bg-[var(--control)] px-2.5 py-2 text-[12px] font-medium leading-none text-[var(--foreground)]">Delete?</button>`
    : `<button type="button" data-action="delete" data-id="${escapeHtml(vm.id)}" aria-label="Delete ${escapeHtml(vm.name)}" title="Delete" ${busy ? "disabled" : ""} class="${ICON_BTN_CLASS}">${iconTrash(18)}</button>`;

  const mobileOpenControl =
    vm.uiState === "Running"
      ? `<button type="button" data-action="open-mobile" data-id="${escapeHtml(vm.id)}" ${busy ? "disabled" : ""}
          class="cursor-pointer rounded-[8px] bg-[var(--control)] px-3 py-2 text-[13px] font-medium leading-none text-[var(--foreground)] transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40">Open T3</button>`
      : "";

  const mobileMenuBtn = `
    <button type="button" data-action="menu" data-id="${escapeHtml(vm.id)}" aria-label="More actions for ${escapeHtml(vm.name)}" title="More actions" ${busy ? "disabled" : ""} class="${ICON_BTN_CLASS}">
      ${iconEllipsis(18)}
    </button>
  `;

  return `
    <article class="flex min-h-[56px] items-center justify-between gap-3 rounded-[10px] bg-[var(--surface)] px-4 py-2.5">
      <div class="min-w-0 flex-1">
        <div class="truncate text-[14px] font-medium leading-snug text-[var(--foreground)]">${escapeHtml(vm.name)}</div>
        <div class="mt-0.5 text-[12px] leading-snug text-[var(--muted)]"${statusTitle}>${escapeHtml(statusLabel)}</div>
      </div>
      <div class="hidden shrink-0 items-center gap-1.5 sm:flex">
        ${actions}
        ${deleteBtn}
      </div>
      <div class="flex shrink-0 items-center gap-1 sm:hidden">
        ${mobileOpenControl}
        ${mobileMenuBtn}
      </div>
    </article>
  `;
}
