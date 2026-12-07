import * as SQLite from "expo-sqlite";
import { emptySnapshot, Snapshot } from "../domain/models";
import { LocalStorage } from "./contract";
let connection: Promise<SQLite.SQLiteDatabase> | undefined;
async function database() {
  if (!connection)
    connection = (async () => {
      const db = await SQLite.openDatabaseAsync("mypad.db");
      await db.execAsync(
        "PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS workspace (id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL);",
      );
      return db;
    })().catch((error) => {
      connection = undefined;
      throw error;
    });
  return connection;
}
export const localStorage: LocalStorage = {
  async update(change) {
    const db = await database();
    let next: Snapshot | undefined;
    await db.withExclusiveTransactionAsync(async (tx) => {
      const row = await tx.getFirstAsync<{ payload: string }>(
        "SELECT payload FROM workspace WHERE id = ?",
        "local",
      );
      next = change(
        row ? (JSON.parse(row.payload) as Snapshot) : emptySnapshot(),
      );
      await tx.runAsync(
        "INSERT INTO workspace (id, payload) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload",
        "local",
        JSON.stringify(next),
      );
    });
    return next!;
  },
  async load() {
    const row = await (
      await database()
    ).getFirstAsync<{ payload: string }>(
      "SELECT payload FROM workspace WHERE id = ?",
      "local",
    );
    return row ? (JSON.parse(row.payload) as Snapshot) : emptySnapshot();
  },
  async save(snapshot) {
    await (
      await database()
    ).runAsync(
      "INSERT INTO workspace (id, payload) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload",
      "local",
      JSON.stringify(snapshot),
    );
  },
};
