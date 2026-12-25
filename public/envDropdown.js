import { escapeHtml } from "./api.js";
import { iconCheck, iconChevronDown } from "./icons.js";

export function createEnvDropdown() {
  const dropdown = document.getElementById("env-dropdown");
  const trigger = document.getElementById("env-trigger");
  const triggerLabel = document.getElementById("env-trigger-label");
  const chevron = document.getElementById("env-chevron");
  const menu = document.getElementById("env-menu");

  let environments = [];
  let selectedEnv = "";
  let open = false;

  chevron.innerHTML = iconChevronDown(16);

  function setOpen(next) {
    open = next;
    trigger.setAttribute("aria-expanded", String(next));
    menu.classList.toggle("hidden", !next);
    chevron.style.transform = next ? "rotate(180deg)" : "";
  }

  function render() {
    if (!selectedEnv || !environments.some((e) => e.name === selectedEnv)) {
      const def = environments.find((e) => e.isDefault);
      selectedEnv = def ? def.name : environments[0]?.name || "";
    }

    if (selectedEnv) {
      triggerLabel.textContent = selectedEnv;
      triggerLabel.classList.remove("text-[var(--muted)]");
      triggerLabel.classList.add("text-[var(--foreground)]");
    } else {
      triggerLabel.textContent = "Select environment";
      triggerLabel.classList.add("text-[var(--muted)]");
      triggerLabel.classList.remove("text-[var(--foreground)]");
    }

    if (environments.length === 0) {
      menu.innerHTML = `<div class="px-2.5 py-1.5 text-[12px] text-[var(--muted)]">No environments found</div>`;
      return;
    }

    menu.innerHTML = environments
      .map((env) => {
        const selected = env.name === selectedEnv;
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

  trigger.addEventListener("click", () => setOpen(!open));
  menu.addEventListener("click", (e) => {
    const opt = e.target.closest("button[data-env]");
    if (!opt) return;
    selectedEnv = opt.dataset.env;
    render();
    setOpen(false);
  });
  document.addEventListener("click", (e) => {
    if (open && !dropdown.contains(e.target)) setOpen(false);
  });

  return {
    setEnvironments(list) {
      environments = list;
      render();
    },
    getSelected: () => selectedEnv,
    isOpen: () => open,
    close: () => setOpen(false),
  };
}
