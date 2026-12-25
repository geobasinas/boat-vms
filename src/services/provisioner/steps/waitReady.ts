import type { ProvisionStep } from "../types";

export const waitReadyStep: ProvisionStep = {
  name: "Waiting for VM",
  run: async ({ sandboxId, boat }) => {
    await boat.waitReady(sandboxId);
  },
};
