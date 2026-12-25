import { api, escapeHtml } from "./api.js";
import { createEnvDropdown } from "./envDropdown.js";

export function createNewVmModal({ onCreated }) {
  const els = {
    openBtn: document.getElementById("open-new-vm-btn"),
    overlay: document.getElementById("new-vm-overlay"),
    form: document.getElementById("new-vm-form"),
    sizeGroup: document.getElementById("size-group"),
    formError: document.getElementById("form-error"),
    createBtn: document.getElementById("create-vm-btn"),
  };

  const envDropdown = createEnvDropdown();
  let sizes = [
    { type: "small", available: true },
    { type: "default", available: true },
    { type: "large", available: true },
    { type: "xlarge", available: true },
  ];
  let selectedSize = "default";

  function renderSizeGroup() {
    els.sizeGroup.innerHTML = sizes
      .map((item) => {
        const selected = item.type === selectedSize;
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

  async function loadMeta() {
    try {
      const data = await api("/api/meta");
      if (Array.isArray(data.environments)) {
        envDropdown.setEnvironments(data.environments);
      }
      if (Array.isArray(data.sizes) && data.sizes.length > 0) {
        sizes = data.sizes;
        if (!sizes.some((s) => s.type === selectedSize && s.available)) {
          const fallback = sizes.find((s) => s.available);
          if (fallback) selectedSize = fallback.type;
        }
        renderSizeGroup();
      }
    } catch (err) {
      els.formError.textContent = err.message;
      els.formError.classList.remove("hidden");
    }
  }

  function open() {
    els.formError.classList.add("hidden");
    els.overlay.classList.remove("hidden");
    els.overlay.classList.add("flex");
    void loadMeta();
  }

  function close() {
    envDropdown.close();
    els.overlay.classList.add("hidden");
    els.overlay.classList.remove("flex");
  }

  els.openBtn.addEventListener("click", open);
  els.overlay.addEventListener("click", (e) => {
    if (e.target === els.overlay) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (envDropdown.isOpen()) envDropdown.close();
      else if (!els.overlay.classList.contains("hidden")) close();
    }
  });
  els.sizeGroup.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-size]");
    if (!btn || btn.disabled) return;
    selectedSize = btn.dataset.size;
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
          type: selectedSize,
          environment: envDropdown.getSelected() || undefined,
        }),
      });
      onCreated(sandbox);
      close();
    } catch (err) {
      els.formError.textContent = err.message;
      els.formError.classList.remove("hidden");
    } finally {
      els.createBtn.disabled = false;
      els.createBtn.textContent = "Create";
    }
  });

  renderSizeGroup();
  return { loadMeta };
}
