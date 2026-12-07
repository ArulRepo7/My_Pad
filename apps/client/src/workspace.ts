import { createContext } from "react";
import {
  Entity,
  Note,
  Task,
  CalendarEvent,
  Transaction,
  Budget,
  visible,
} from "./domain/models";
import { EditorRequest } from "./editors";
import { useWorkspace } from "./store";
export const UI = createContext<{
  edit(request: EditorRequest): void;
  search(): void;
  settings(): void;
  remove(record: Entity): void;
}>({ edit() {}, search() {}, settings() {}, remove() {} });
export function useData() {
  const snapshot = useWorkspace((s) => s.snapshot),
    records = visible(snapshot.records);
  return {
    ...snapshot,
    records,
    notes: records.filter((r): r is Note => r.kind === "note"),
    tasks: records.filter((r): r is Task => r.kind === "task"),
    events: records.filter((r): r is CalendarEvent => r.kind === "event"),
    transactions: records.filter(
      (r): r is Transaction => r.kind === "transaction",
    ),
    budgets: records.filter((r): r is Budget => r.kind === "budget"),
  };
}
