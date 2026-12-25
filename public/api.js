export async function api(path, options = {}) {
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

export function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function isMobileDevice() {
  return (
    window.matchMedia("(pointer: coarse)").matches ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  );
}

export function sshDeepLink(vm) {
  if (!vm.tailscaleUrl) return null;
  try {
    const host = new URL(vm.tailscaleUrl).hostname;
    return host ? `ssh://user@${host}` : null;
  } catch {
    return null;
  }
}

export function unwrapPairingUrl(pairUrl, fallbackUrl) {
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
