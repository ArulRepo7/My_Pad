import {
  DocumentStore,
  DocumentRecord,
  Progress,
  initialProgress,
} from "./types";
let connection: Promise<IDBDatabase> | undefined;
function database() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("mypad-documents-guest", 1);
    r.onupgradeneeded = () => {
      for (const name of ["files", "metadata", "progress", "folders"])
        r.result.createObjectStore(name);
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () =>
      reject(
        new Error("Close other MyPad windows to upgrade document storage."),
      );
  }));
}
async function read<T>(
  table: string,
  key: IDBValidKey,
): Promise<T | undefined> {
  const d = await database();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(table);
    const r = tx.objectStore(table).get(key);
    tx.oncomplete = () => resolve(r.result);
    tx.onabort = () => reject(tx.error);
  });
}
async function write(tables: string[], action: (tx: IDBTransaction) => void) {
  const d = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = d.transaction(tables, "readwrite");
    action(tx);
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(tx.error ?? new Error("Document storage failed."));
    tx.onerror = () => reject(tx.error);
  });
}
export const documents: DocumentStore = {
  async list() {
    const d = await database();
    return new Promise((resolve, reject) => {
      const tx = d.transaction("metadata");
      const r = tx.objectStore("metadata").getAll();
      tx.oncomplete = () => resolve(r.result);
      tx.onabort = () => reject(tx.error);
    });
  },
  async import(record, bytes) {
    await write(["files", "metadata"], (tx) => {
      tx.objectStore("files").add(bytes, record.id);
      tx.objectStore("metadata").add(record, record.id);
    });
  },
  async bytes(id) {
    const result = await read<string>("files", id);
    if (!result)
      throw new Error(
        "The original file is unavailable. Metadata is preserved.",
      );
    return result;
  },
  async update(record) {
    let conflict = false;
    try {
      await write(["metadata"], (tx) => {
        const store = tx.objectStore("metadata"),
          r = store.get(record.id);
        r.onsuccess = () => {
          if (!r.result || r.result.version !== record.version) {
            conflict = true;
            tx.abort();
            return;
          }
          store.put(
            {
              ...record,
              version: record.version + 1,
              updatedAt: new Date().toISOString(),
            },
            record.id,
          );
        };
      });
    } catch (e) {
      if (conflict)
        throw new Error(
          "This document changed in another window. Refresh the library and retry.",
        );
      throw e;
    }
  },
  async progress(id) {
    return (await read<Progress>("progress", id)) ?? initialProgress;
  },
  async saveProgress(id, value) {
    await write(["progress"], (tx) => {
      tx.objectStore("progress").put(value, id);
    });
  },
  async folders() {
    const d = await database();
    return new Promise((resolve, reject) => {
      const tx = d.transaction("folders");
      const r = tx.objectStore("folders").getAllKeys();
      tx.oncomplete = () => resolve(r.result.map(String));
      tx.onabort = () => reject(tx.error);
    });
  },
  async addFolder(name) {
    await write(["folders"], (tx) => {
      tx.objectStore("folders").put(true, name);
    });
  },
};
