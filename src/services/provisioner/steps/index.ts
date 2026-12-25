import type { ProvisionStep } from "../types";
import { t3CodeStep } from "./t3Code";
import { t3PairingStep } from "./t3Pairing";
import { tailscaleStep } from "./tailscale";
import { waitReadyStep } from "./waitReady";

// Add provisioning steps here one at a time
export const PROVISION_STEPS: ProvisionStep[] = [
  waitReadyStep,
  tailscaleStep,
  t3CodeStep,
  t3PairingStep,
];
