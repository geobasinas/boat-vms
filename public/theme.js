import { iconMoon, iconSun } from "./icons.js";

export function getTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function initTheme(toggleBtn) {
  function renderIcon() {
    const dark = getTheme() === "dark";
    toggleBtn.innerHTML = dark ? iconSun(16) : iconMoon(16);
    toggleBtn.title = dark ? "Switch to light mode" : "Switch to dark mode";
  }

  function apply(theme, persist = true) {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    root.style.backgroundColor = theme === "dark" ? "#111111" : "#FCFCFC";
    if (persist) {
      try {
        localStorage.setItem("theme", theme);
      } catch {}
    }
    renderIcon();
    window.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }));
  }

  toggleBtn.addEventListener("click", () => {
    apply(getTheme() === "dark" ? "light" : "dark", true);
  });

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
    let saved = null;
    try {
      saved = localStorage.getItem("theme");
    } catch {}
    if (!saved) apply(e.matches ? "dark" : "light", false);
  });

  renderIcon();
}
