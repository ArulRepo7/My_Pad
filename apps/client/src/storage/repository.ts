import { Entity, PendingOperation, Settings, Snapshot } from "../domain/models";
import { LocalStorage } from "./contract";

export function saveRecord(
  snapshot: Snapshot,
  record: Entity,
  operationId: string,
  now: string,
): Snapshot {
  const previous = snapshot.records.find((r) => r.id === record.id);
  if (
    previous &&
    (previous.kind !== record.kind || previous.version !== record.version)
  )
    throw new Error(
      "This record changed. Close the editor and reopen it before saving.",
    );
  if (!previous && record.version !== 0)
    throw new Error("The original record could not be found.");
  const next = {
    ...record,
    version: (previous?.version ?? 0) + 1,
    updatedAt: now,
  };
  const operation: PendingOperation = {
    id: operationId,
    entityId: next.id,
    version: next.version,
    baseVersion: previous?.version ?? 0,
    payload: next,
    createdAt: now,
    attempts: 0,
  };
  return {
    ...snapshot,
    records: [...snapshot.records.filter((r) => r.id !== next.id), next],
    outbox: [...snapshot.outbox, operation],
  };
}
// Serialize read-modify-write operations. Only publish state after durable commit.
export class Repository {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(private storage: LocalStorage) {}
  load() {
    return this.storage.load();
  }
  private commit(change: (snapshot: Snapshot) => Snapshot) {
    const work = this.queue.then(async () => {
      if (this.storage.update) return this.storage.update(change);
      const next = change(await this.storage.load());
      await this.storage.save(next);
      return next;
    });
    this.queue = work.catch(() => undefined);
    return work;
  }
  put(record: Entity, operationId: string, now: string) {
    return this.commit((s) => saveRecord(s, record, operationId, now));
  }
  settings(settings: Settings) {
    return this.commit((s) => ({ ...s, settings }));
  }
}
