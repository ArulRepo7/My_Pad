import { z } from "zod";

export type Kind = "note" | "task" | "event" | "transaction" | "budget";
export type Status = "todo" | "in-progress" | "completed" | "cancelled";
export type Priority = "high" | "medium" | "low";
export interface BaseRecord {
  id: string;
  kind: Kind;
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}
export interface Note extends BaseRecord {
  kind: "note";
  title: string;
  body: string;
  category: string;
  tags: string[];
  pinned: boolean;
  favorite: boolean;
  archived: boolean;
}
export interface Task extends BaseRecord {
  kind: "task";
  title: string;
  description: string;
  dueDate: string;
  priority: Priority;
  status: Status;
  category: string;
  completedAt: string | null;
}
export interface CalendarEvent extends BaseRecord {
  kind: "event";
  title: string;
  description: string;
  start: string;
  end: string;
  allDay: boolean;
}
export interface Transaction extends BaseRecord {
  kind: "transaction";
  title: string;
  type: "expense" | "income";
  amountMinor: string;
  currency: Currency;
  date: string;
  category: string;
  paymentMethod: string;
  description: string;
}
export interface Budget extends BaseRecord {
  kind: "budget";
  title: string;
  amountMinor: string;
  currency: Currency;
  startDate: string;
  endDate: string;
}
export type Entity = Note | Task | CalendarEvent | Transaction | Budget;
export type Currency = "INR" | "USD" | "EUR" | "JPY";
export const precisions: Record<Currency, number> = {
  INR: 2,
  USD: 2,
  EUR: 2,
  JPY: 0,
};
export const expenseCategories = [
  "Food",
  "Travel",
  "Transportation",
  "Shopping",
  "Bills",
  "Health",
  "Education",
  "Entertainment",
  "Subscriptions",
  "Personal",
  "Others",
];
export const incomeCategories = [
  "Salary",
  "Freelance",
  "Business",
  "Investments",
  "Gifts",
  "Other income",
];
export const paymentMethods = [
  "Cash",
  "UPI",
  "Debit card",
  "Credit card",
  "Bank transfer",
  "Other",
];
export interface Settings {
  aiServiceUrl?: string;
  aiProvider?: "openai" | "ollama";
  name: string;
  currency: Currency;
  theme: "light" | "dark" | "system";
  hideFinance: boolean;
  budgeting: boolean;
  compact: boolean;
}
export const defaultSettings: Settings = {
  name: "",
  currency: "INR",
  theme: "system",
  hideFinance: false,
  budgeting: false,
  compact: false,
};
export interface PendingOperation {
  id: string;
  entityId: string;
  version: number;
  baseVersion: number;
  payload: Entity;
  createdAt: string;
  attempts: number;
}
export interface Snapshot {
  schemaVersion: 1;
  records: Entity[];
  outbox: PendingOperation[];
  settings: Settings;
}
export const emptySnapshot = (): Snapshot => ({
  schemaVersion: 1,
  records: [],
  outbox: [],
  settings: { ...defaultSettings },
});
export const titleSchema = z
  .string()
  .trim()
  .min(1, "Please enter a title.")
  .max(200, "Use 200 characters or fewer.");
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.")
  .refine((value) => {
    const d = new Date(value + "T12:00:00Z");
    return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === value;
  }, "Enter a valid date.");
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function visible<T extends Entity>(records: T[]): T[] {
  return records.filter((r) => !r.deletedAt);
}
