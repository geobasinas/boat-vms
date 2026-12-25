import type { AppConfig } from "../../config";
import type { StateStore } from "../../store/state";
import type { BoatService } from "../boat";

export interface ProvisionContext {
  sandboxId: string;
  sandboxName: string;
  hostname: string;
  config: AppConfig;
  boat: BoatService;
  store: StateStore;
}

export interface ProvisionStep {
  name: string;
  run: (ctx: ProvisionContext) => Promise<void>;
}
