import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import type { VmLocalMeta } from "../types";

export class StateStore {
  private records = new Map<string, VmLocalMeta>();
  private readonly dataDir: string;
  private readonly stateFile: string;

  constructor(dataDir: string, stateFile: string) {
    this.dataDir = dataDir;
    this.stateFile = stateFile;
    this.load();
  }

  private load(): void {
    if (!existsSync(this.stateFile)) return;
    try {
      const raw = readFileSync(this.stateFile, "utf8");
      const parsed = JSON.parse(raw) as Record<string, VmLocalMeta>;
      for (const [id, meta] of Object.entries(parsed)) {
        this.records.set(id, meta);
      }
    } catch {
      // Ignore corrupt state file; start fresh
    }
  }

  private persist(): void {
    mkdirSync(this.dataDir, { recursive: true });
    const obj = Object.fromEntries(this.records.entries());
    writeFileSync(this.stateFile, JSON.stringify(obj, null, 2), "utf8");
  }

  get(sandboxId: string): VmLocalMeta | undefined {
    return this.records.get(sandboxId);
  }

  upsert(sandboxId: string, patch: Partial<Omit<VmLocalMeta, "sandboxId">>): VmLocalMeta {
    const existing = this.records.get(sandboxId);
    const next: VmLocalMeta = {
      sandboxId,
      setupStatus: existing?.setupStatus ?? "idle",
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.records.set(sandboxId, next);
    this.persist();
    return next;
  }

  remove(sandboxId: string): void {
    if (this.records.delete(sandboxId)) {
      this.persist();
    }
  }

  pruneMissing(activeIds: Set<string>): void {
    let changed = false;
    for (const [id, meta] of this.records.entries()) {
      if (!activeIds.has(id) && meta.setupStatus !== "setting_up") {
        this.records.delete(id);
        changed = true;
      }
    }
    if (changed) this.persist();
  }
}
