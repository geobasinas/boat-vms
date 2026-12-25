import {
  BoatApi,
  Configuration,
  ResponseError,
  execCommand,
  waitUntilReady,
} from "@boatdev/sdk";
import type { CommandResponse, Sandbox } from "@boatdev/sdk";
import genname from "genname";
import type { AppConfig } from "../config";
import type { EnvironmentOption, SizeOption, UsageSummary, VmSize } from "../types";

const ALL_SIZES: VmSize[] = ["small", "default", "large", "xlarge"];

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

  async listEnvironments(): Promise<EnvironmentOption[]> {
    const res = await this.client().environments();
    return (res.environments ?? []).map((env) => ({
      id: env.id,
      name: env.name,
      isDefault: Boolean(env.isDefault),
    }));
  }

  async listSizes(): Promise<SizeOption[]> {
    try {
      const res = await this.client().limits({});
      const reported = (res as { machineTypes?: Array<{ type?: string; available?: boolean; reason?: string }> }).machineTypes;
      if (Array.isArray(reported) && reported.length > 0) {
        const byType = new Map(reported.map((m) => [m.type, m]));
        return ALL_SIZES.map((size) => {
          const match = byType.get(size);
          return {
            type: size,
            available: match ? Boolean(match.available) : true,
            reason: match?.reason,
          };
        });
      }
    } catch {
      // Fall back to listing all four standard sizes
    }
    return ALL_SIZES.map((type) => ({ type, available: true }));
  }

  async getUsage(): Promise<UsageSummary> {
    const res = await this.client().limits({});
    const vmHoursRemaining =
      typeof res.planIncluded?.vmHoursRemaining === "number"
        ? res.planIncluded.vmHoursRemaining
        : typeof res.subscriptionRemainingSeconds === "number"
          ? res.subscriptionRemainingSeconds / 3600
          : null;
    const vmHoursTotal =
      typeof res.planIncluded?.vmHours === "number"
        ? res.planIncluded.vmHours
        : typeof res.subscriptionQuotaSeconds === "number"
          ? res.subscriptionQuotaSeconds / 3600
          : null;

    const usedSeconds =
      (typeof res.creditUsedSeconds === "number" ? res.creditUsedSeconds : 0) +
      (typeof res.liveUsageSeconds === "number" ? res.liveUsageSeconds : 0);
    const secPerDollar =
      typeof res.creditSecondsPerDollar === "number" && res.creditSecondsPerDollar > 0
        ? res.creditSecondsPerDollar
        : null;
    const usageDollars = secPerDollar ? usedSeconds / secPerDollar : null;
    const planDollars = typeof res.sandboxPlanDollars === "number" ? res.sandboxPlanDollars : null;

    const rawEnd = res.subscriptionCurrentPeriodEnd ?? res.planIncluded?.periodEnd ?? null;
    const renewsAt =
      rawEnd instanceof Date
        ? rawEnd.toISOString()
        : typeof rawEnd === "string" && rawEnd
          ? rawEnd
          : null;

    return {
      vmHoursRemaining,
      vmHoursTotal,
      usageDollars,
      planDollars,
      renewsAt,
    };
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
}

export async function formatBoatError(err: unknown): Promise<{ status: number; message: string }> {
  if (err instanceof ResponseError) {
    const status = err.response.status;
    try {
      const body = (await err.response.json()) as { error?: { message?: string }; message?: string; code?: string };
      const msg = body?.error?.message ?? body?.message ?? body?.code ?? `Boat API error (${status})`;
      return { status, message: msg };
    } catch {
      return { status, message: `Boat API error (${status})` };
    }
  }
  if (err instanceof Error) {
    return { status: 500, message: err.message };
  }
  return { status: 500, message: "Unexpected server error" };
}
