import { emptySnapshot, Snapshot } from "../domain/models";
import { LocalStorage } from "./contract";
let connection: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (!connection)
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open("mypad-local-v1", 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("workspace");
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close();
          connection = undefined;
        };
        resolve(request.result);
      };
      request.onerror = () => {
        connection = undefined;
        reject(request.error);
      };
      request.onblocked = () => {
        connection = undefined;
        reject(
          new Error("Close other MyPad tabs to finish upgrading storage."),
        );
      };
    });
  return connection;
}
export const localStorage: LocalStorage = {
  async update(change) {
    const db = await database();
    return new Promise<Snapshot>((resolve, reject) => {
      const tx = db.transaction("workspace", "readwrite");
      const store = tx.objectStore("workspace"),
        request = store.get("local");
      let next: Snapshot, failure: unknown;
      request.onsuccess = () => {
        try {
          next = change(request.result ?? emptySnapshot());
          store.put(next, "local");
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(next);
      tx.onerror = () => reject(failure ?? tx.error);
      tx.onabort = () =>
        reject(
          failure ?? tx.error ?? new Error("Storage transaction was aborted."),
        );
    });
  },
  async load() {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("workspace", "readonly");
      const request = tx.objectStore("workspace").get("local");
      tx.oncomplete = () => resolve(request.result ?? emptySnapshot());
      tx.onerror = () => reject(tx.error);
      tx.onabort = () =>
        reject(tx.error ?? new Error("Storage read was aborted."));
    });
  },
  async save(snapshot: Snapshot) {
    const db = await database();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("workspace", "readwrite");
      tx.objectStore("workspace").put(snapshot, "local");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () =>
        reject(tx.error ?? new Error("Storage write was aborted."));
    });
  },
};
