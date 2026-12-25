import type { BoatApi } from "@boatdev/sdk";
import type { EnvironmentOption, SizeOption, VmSize } from "../../types";

const ALL_SIZES: VmSize[] = ["small", "default", "large", "xlarge"];

export async function fetchEnvironments(api: BoatApi): Promise<EnvironmentOption[]> {
  const res = await api.environments();
  return (res.environments ?? []).map((env) => ({
    id: env.id,
    name: env.name,
    isDefault: Boolean(env.isDefault),
  }));
}

export async function fetchSizes(api: BoatApi): Promise<SizeOption[]> {
  try {
    const res = await api.limits({});
    const reported = (
      res as { machineTypes?: Array<{ type?: string; available?: boolean; reason?: string }> }
    ).machineTypes;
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
