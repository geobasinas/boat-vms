import type { Sandbox } from "@boatdev/sdk";
import type { StateStore } from "../store/state";
import type { UiVmState, VmViewModel } from "../types";

export function mapUiState(rawState: string, setupStatus?: string): UiVmState {
  if (setupStatus === "setting_up") return "Setting up";
  const s = rawState.toLowerCase();
  if (s === "archived" || s === "stopped" || s === "archiving" || s === "stopping") {
    return "Sleeping";
  }
  if (s === "creating" || s === "starting" || s === "restoring" || s === "pending") {
    return "Setting up";
  }
  return "Running";
}

export function toViewModel(sb: Sandbox, store: StateStore): VmViewModel {
  const meta = store.get(sb.id);
  const rawState = String(sb.state ?? "unknown");
  const uiState = mapUiState(rawState, meta?.setupStatus);
  const tailscaleUrl = meta?.tailscaleUrl ?? null;
  const t3PairUrl = meta?.t3PairUrl ?? null;

  return {
    id: sb.id,
    name: sb.name || sb.id,
    rawState,
    uiState,
    size: String((sb as { type?: string }).type ?? "default"),
    tailscaleUrl,
    t3PairUrl,
    openUrl: t3PairUrl,
    setupStatus: meta?.setupStatus ?? "idle",
    setupStep: meta?.setupStep ?? null,
    setupError: meta?.setupError ?? null,
  };
}
