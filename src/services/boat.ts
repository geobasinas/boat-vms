import { BoatApi, Configuration, execCommand, waitUntilReady } from "@boatdev/sdk";
import type { CommandResponse, Sandbox } from "@boatdev/sdk";
import genname from "genname";
import type { AppConfig } from "../config";
import type { EnvironmentOption, SizeOption, UsageSummary, VmSize } from "../types";
import { fetchEnvironments, fetchSizes } from "./boat/meta";
import { fetchUsage } from "./boat/usage";

export { formatBoatError } from "./boat/errors";

export class BoatService {
  private readonly api: BoatApi | null;
  private readonly defaultTtlSeconds: number;

  constructor(config: AppConfig) {
    this.defaultTtlSeconds = config.defaultTtlSeconds;
    this.api = config.boatApiKey
      ? new BoatApi(
          new Configuration({
            basePath: config.boatApiBase,
            accessToken: config.boatApiKey,
          }),
        )
      : null;
  }

  isConfigured(): boolean {
    return this.api !== null;
  }

  private client(): BoatApi {
    if (!this.api) {
      throw new Error("BOAT_API_KEY is not configured. Add it to your .env file.");
    }
    return this.api;
  }

  async listSandboxes(): Promise<Sandbox[]> {
    const res = await this.client().sandboxes({ limit: 100 });
    return res.sandboxes ?? [];
  }

  listEnvironments(): Promise<EnvironmentOption[]> {
    return fetchEnvironments(this.client());
  }

  listSizes(): Promise<SizeOption[]> {
    return fetchSizes(this.client());
  }

  getUsage(): Promise<UsageSummary> {
    return fetchUsage(this.client());
  }

  async createSandbox(params: { type: VmSize; environment?: string; name?: string }): Promise<Sandbox> {
    const name = params.name?.trim() || genname().dashed;
    const created = await this.client().create({
      name,
      type: params.type,
      environment: params.environment || undefined,
      ttlSeconds: this.defaultTtlSeconds,
    });
    return created.sandbox;
  }

  async waitReady(sandboxId: string): Promise<void> {
    await waitUntilReady(this.client(), sandboxId);
  }

  async runCommand(sandboxId: string, command: string, timeoutSeconds = 300): Promise<CommandResponse> {
    return (await execCommand(
      this.client(),
      sandboxId,
      command,
      undefined,
      timeoutSeconds,
    )) as CommandResponse;
  }

  async stopSandbox(sandboxId: string): Promise<void> {
    await this.client().stop({ sandboxId, exact: true });
  }

  async resumeSandbox(sandboxId: string): Promise<void> {
    await this.client().resume({
      sandboxId,
      ttlSeconds: this.defaultTtlSeconds,
    });
  }

  async deleteSandbox(sandboxId: string): Promise<void> {
    await this.client().deleteSandbox({
      sandboxId,
      xAsciiConfirmDelete: sandboxId,
    });
  }

  async getDesktop(sandboxId: string): Promise<{
    url: string | null;
    provisioning: boolean;
    message: string | null;
  }> {
    const res = await this.client().desktop({ sandboxId, desktopRequest: {} });
    return {
      url: res.desktopUrl ?? null,
      provisioning: Boolean(res.provisioning),
      message: res.message ?? null,
    };
  }
}
