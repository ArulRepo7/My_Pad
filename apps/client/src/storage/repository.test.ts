import { emptySnapshot, Note, Snapshot } from "../domain/models";
import { Repository, saveRecord } from "./repository";
const note = (): Note => ({
  id: "n1",
  kind: "note",
  title: "A thought",
  body: "offline",
  version: 0,
  createdAt: "2026-11-30T00:00:00Z",
  updatedAt: "2026-11-30T00:00:00Z",
  deletedAt: null,
  category: "Personal",
  tags: [],
  pinned: false,
  favorite: false,
  archived: false,
});
test("commits record and outbox together with version tracking", () => {
  const snapshot = saveRecord(emptySnapshot(), note(), "op1", "now");
  expect(snapshot.records[0]?.version).toBe(1);
  expect(snapshot.outbox[0]?.baseVersion).toBe(0);
  expect(snapshot.outbox[0]?.payload).toEqual(snapshot.records[0]);
});
test("rejects stale writes instead of losing changes", () => {
  const snapshot = saveRecord(emptySnapshot(), note(), "op1", "now");
  expect(() => saveRecord(snapshot, note(), "op2", "later")).toThrow("changed");
});
test("deletions remain durable tombstones", () => {
  const snapshot = saveRecord(emptySnapshot(), note(), "op1", "now"),
    existing = snapshot.records[0]!;
  const removed = saveRecord(
    snapshot,
    { ...existing, deletedAt: "later" },
    "op2",
    "later",
  );
  expect(removed.records).toHaveLength(1);
  expect(removed.records[0]?.deletedAt).toBe("later");
  expect(removed.outbox[1]?.baseVersion).toBe(1);
});
test("failed storage writes do not publish success and queue can recover", async () => {
  let stored = emptySnapshot(),
    fail = true;
  const repo = new Repository({
    load: async () => structuredClone(stored),
    save: async (s) => {
      if (fail) throw new Error("Disk full");
      stored = structuredClone(s);
    },
  });
  await expect(repo.put(note(), "op1", "now")).rejects.toThrow("Disk full");
  expect(stored.records).toHaveLength(0);
  fail = false;
  await repo.put(note(), "op2", "later");
  expect(stored.records).toHaveLength(1);
});
test("serializes concurrent operations", async () => {
  let stored: Snapshot = emptySnapshot();
  const repo = new Repository({
    load: async () => structuredClone(stored),
    save: async (s) => {
      await Promise.resolve();
      stored = structuredClone(s);
    },
  });
  await Promise.all([
    repo.put(note(), "op1", "now"),
    repo.put({ ...note(), id: "n2" }, "op2", "now"),
  ]);
  expect(stored.records).toHaveLength(2);
  expect(stored.outbox).toHaveLength(2);
});
