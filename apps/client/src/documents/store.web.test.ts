import "fake-indexeddb/auto";
import { documents } from "./store.web";
import { DocumentRecord } from "./types";
test("original bytes stay immutable across rename, move, progress, trash and restore", async () => {
  const record: DocumentRecord = {
    id: "original",
    name: "Original.txt",
    format: "txt",
    size: 3,
    folder: "Unfiled",
    favorite: false,
    version: 1,
    createdAt: "now",
    updatedAt: "now",
    openedAt: null,
    deletedAt: null,
  };
  await documents.import(record, "YWJj");
  await documents.addFolder("Learning");
  await documents.update({
    ...record,
    name: "Renamed.txt",
    folder: "Learning",
  });
  await expect(documents.update(record)).rejects.toThrow("changed");
  const latest = (await documents.list()).find((r) => r.id === record.id)!;
  await documents.saveProgress(record.id, {
    page: 1,
    scroll: 0.6,
    zoom: 1.5,
    rotation: 0,
  });
  await documents.update({ ...latest, deletedAt: "later" });
  const trashed = (await documents.list()).find((r) => r.id === record.id)!;
  await documents.update({ ...trashed, deletedAt: null });
  expect(await documents.bytes(record.id)).toBe("YWJj");
  expect((await documents.progress(record.id)).scroll).toBe(0.6);
  expect(await documents.folders()).toContain("Learning");
  expect((await documents.list())[0]?.name).toBe("Renamed.txt");
});
