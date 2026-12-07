import { create } from "zustand";
import * as Crypto from "expo-crypto";
import { Entity, emptySnapshot, Settings, Snapshot } from "./domain/models";
import { localStorage } from "./storage/local";
import { Repository } from "./storage/repository";
const repository = new Repository(localStorage);
interface WorkspaceStore {
  snapshot: Snapshot;
  ready: boolean;
  saving: number;
  error: string | null;
  load(): Promise<void>;
  put(record: Entity): Promise<void>;
  remove(record: Entity): Promise<void>;
  updateSettings(settings: Settings): Promise<void>;
  clearError(): void;
}
export const useWorkspace = create<WorkspaceStore>((set, get) => ({
  snapshot: emptySnapshot(),
  ready: false,
  saving: 0,
  error: null,
  async load() {
    try {
      set({ snapshot: await repository.load(), ready: true, error: null });
    } catch {
      set({
        error:
          "MyPad could not open local storage. Check storage permissions, then retry.",
      });
    }
  },
  async put(record) {
    set((s) => ({ saving: s.saving + 1, error: null }));
    try {
      set({
        snapshot: await repository.put(
          record,
          Crypto.randomUUID(),
          new Date().toISOString(),
        ),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to save locally.";
      try {
        set({ snapshot: await repository.load(), error: message });
      } catch {
        set({ error: message });
      }
      throw new Error(message);
    } finally {
      set((s) => ({ saving: s.saving - 1 }));
    }
  },
  async remove(record) {
    await get().put({ ...record, deletedAt: new Date().toISOString() });
  },
  async updateSettings(settings) {
    set((s) => ({ saving: s.saving + 1 }));
    try {
      set({ snapshot: await repository.settings(settings) });
    } catch {
      set({ error: "Settings could not be saved. Please retry." });
    } finally {
      set((s) => ({ saving: s.saving - 1 }));
    }
  },
  clearError() {
    set({ error: null });
  },
}));
export function base(kind: Entity["kind"]) {
  const now = new Date().toISOString();
  return {
    id: Crypto.randomUUID(),
    kind,
    version: 0,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}
