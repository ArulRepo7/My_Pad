import "fake-indexeddb/auto";
import { localStorage } from "./local.web";
import { emptySnapshot } from "../domain/models";
import { Repository } from "./repository";
test("IndexedDB commits settings and queued changes across adapter reads", async () => {
  const snapshot = emptySnapshot();
  snapshot.settings.name = "Offline user";
  await localStorage.save(snapshot);
  expect(await localStorage.load()).toEqual(snapshot);
});
test("independent browser repositories do not lose concurrent updates", async () => {
  await localStorage.save(emptySnapshot());
  const makeNote = (id: string) => ({
    id,
    kind: "note" as const,
    title: id,
    body: "",
    category: "",
    tags: [],
    pinned: false,
    favorite: false,
    archived: false,
    version: 0,
    createdAt: "now",
    updatedAt: "now",
    deletedAt: null,
  });
  await Promise.all([
    new Repository(localStorage).put(makeNote("tab-a"), "a", "now"),
    new Repository(localStorage).put(makeNote("tab-b"), "b", "now"),
  ]);
  const stored = await localStorage.load();
  expect(stored.records).toHaveLength(2);
  expect(stored.outbox).toHaveLength(2);
});
