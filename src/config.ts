import { join } from "node:path";

export interface AppConfig {
  port: number;
  boatApiKey: string;
  boatApiBase: string;
  tsAuthKey: string;
  tsApiKey: string;
  defaultTtlSeconds: number;
  dataDir: string;
  stateFile: string;
}

export function loadConfig(): AppConfig {
  const port = Number(process.env.PORT ?? 4040);
  const defaultTtlSeconds = Number(process.env.DEFAULT_TTL_SECONDS ?? 28800);
  const dataDir = join(process.cwd(), "data");

  return {
    port: Number.isFinite(port) && port > 0 ? port : 4040,
    boatApiKey: (process.env.BOAT_API_KEY ?? "").trim(),
    boatApiBase: (process.env.BOAT_API_BASE ?? "https://boat.dev/api/v1").trim(),
    tsAuthKey: (process.env.TS_AUTHKEY ?? "").trim(),
    tsApiKey: (process.env.TS_API_KEY ?? "").trim(),
    defaultTtlSeconds:
      Number.isFinite(defaultTtlSeconds) && defaultTtlSeconds >= 300
        ? defaultTtlSeconds
        : 28800,
    dataDir,
    stateFile: join(dataDir, "state.json"),
  };
}
