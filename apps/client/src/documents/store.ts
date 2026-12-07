import * as SQLite from "expo-sqlite";
import {
  DocumentStore,
  DocumentRecord,
  Progress,
  initialProgress,
} from "./types";
let connection: Promise<SQLite.SQLiteDatabase> | undefined;
function database() {
  return (connection ??= (async () => {
    const d = await SQLite.openDatabaseAsync("mypad-documents-guest.db");
    await d.execAsync(
      "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, bytes TEXT NOT NULL); CREATE TABLE IF NOT EXISTS metadata(id TEXT PRIMARY KEY, payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS progress(id TEXT PRIMARY KEY, payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS folders(name TEXT PRIMARY KEY);",
    );
    return d;
  })());
}
export const documents: DocumentStore = {
  async list() {
    return (
      await (
        await database()
      ).getAllAsync<{ payload: string }>("SELECT payload FROM metadata")
    ).map((r) => JSON.parse(r.payload) as DocumentRecord);
  },
  async import(record, bytes) {
    await (
      await database()
    ).withExclusiveTransactionAsync(async (tx) => {
      await tx.runAsync("INSERT INTO files VALUES(?,?)", record.id, bytes);
      await tx.runAsync(
        "INSERT INTO metadata VALUES(?,?)",
        record.id,
        JSON.stringify(record),
      );
    });
  },
  async bytes(id) {
    const row = await (
      await database()
    ).getFirstAsync<{ bytes: string }>(
      "SELECT bytes FROM files WHERE id=?",
      id,
    );
    if (!row)
      throw new Error(
        "The original file is unavailable. Metadata is preserved.",
      );
    return row.bytes;
  },
  async update(record) {
    await (
      await database()
    ).withExclusiveTransactionAsync(async (tx) => {
      const row = await tx.getFirstAsync<{ payload: string }>(
        "SELECT payload FROM metadata WHERE id=?",
        record.id,
      );
      if (!row || JSON.parse(row.payload).version !== record.version)
        throw new Error("This document changed. Refresh and retry.");
      await tx.runAsync(
        "UPDATE metadata SET payload=? WHERE id=?",
        JSON.stringify({
          ...record,
          version: record.version + 1,
          updatedAt: new Date().toISOString(),
        }),
        record.id,
      );
    });
  },
  async progress(id) {
    const row = await (
      await database()
    ).getFirstAsync<{ payload: string }>(
      "SELECT payload FROM progress WHERE id=?",
      id,
    );
    return row ? (JSON.parse(row.payload) as Progress) : initialProgress;
  },
  async saveProgress(id, value) {
    await (
      await database()
    ).runAsync(
      "INSERT INTO progress VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",
      id,
      JSON.stringify(value),
    );
  },
  async folders() {
    return (
      await (
        await database()
      ).getAllAsync<{ name: string }>("SELECT name FROM folders")
    ).map((r) => r.name);
  },
  async addFolder(name) {
    await (
      await database()
    ).runAsync("INSERT OR IGNORE INTO folders VALUES(?)", name);
  },
};
