import { api } from "./api.js";

export async function loadUsage(container) {
  try {
    const data = await api("/api/usage");
    const u = data.usage;
    if (!data.configured || !u) {
      container.innerHTML = "";
      return;
    }

    const parts = [];
    if (typeof u.vmHoursRemaining === "number") {
      const hrs =
        u.vmHoursRemaining >= 100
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

    container.innerHTML = parts.join('<span class="mx-1.5 opacity-40">·</span>');
  } catch {
    // Best-effort; keep UI clean if usage endpoint fails
  }
}
