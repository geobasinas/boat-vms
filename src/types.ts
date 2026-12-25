export type VmSize = "small" | "default" | "large" | "xlarge";

export type SetupStatus = "idle" | "setting_up" | "ready" | "error";

export type UiVmState = "Running" | "Sleeping" | "Setting up";

export interface VmLocalMeta {
  sandboxId: string;
  setupStatus: SetupStatus;
  setupStep?: string;
  setupError?: string;
  tailscaleDeviceId?: string;
  tailscaleHostname?: string;
  tailscaleUrl?: string;
  terminalUrl?: string;
  t3PairUrl?: string;
  paired?: boolean;
  updatedAt: string;
}

export interface VmViewModel {
  id: string;
  name: string;
  rawState: string;
  uiState: UiVmState;
  size: string;
  tailscaleUrl: string | null;
  terminalUrl: string | null;
  t3PairUrl: string | null;
  openUrl: string | null;
  setupStatus: SetupStatus;
  setupStep: string | null;
  setupError: string | null;
}

export interface EnvironmentOption {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface SizeOption {
  type: VmSize;
  available: boolean;
  reason?: string;
}

export interface UsageSummary {
  vmHoursRemaining: number | null;
  vmHoursTotal: number | null;
  usageDollars: number | null;
  planDollars: number | null;
  renewsAt: string | null;
}
