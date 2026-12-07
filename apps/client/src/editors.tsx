import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { base, useWorkspace } from "./store";
import {
  Budget,
  CalendarEvent,
  Currency,
  dateSchema,
  Entity,
  expenseCategories,
  incomeCategories,
  localDate,
  Note,
  paymentMethods,
  Task,
  titleSchema,
  Transaction,
} from "./domain/models";
import { decimalAmount, parseMoney } from "./domain/money";
import { Button, Choice, Dialog, Field, Label, Row } from "./ui";
export type EditorRequest = {
  kind: Entity["kind"];
  record?: Entity;
  date?: string;
  draft?: {
    title?: string;
    body?: string;
    date?: string;
    amount?: string;
    category?: string;
    tags?: string;
    currency?: Currency;
    type?: "expense" | "income";
  };
};
const schema = z.object({
  title: titleSchema,
  body: z.string().max(100000),
  date: dateSchema,
  endDate: dateSchema,
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm in 24-hour time."),
  endTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm in 24-hour time."),
  amount: z.string(),
  category: z.string().trim().max(80),
  tags: z.string().max(500),
});
type Values = z.infer<typeof schema>;
export function Editor({
  request,
  onClose,
}: {
  request: EditorRequest;
  onClose(): void;
}) {
  const { kind, record, draft } = request,
    settings = useWorkspace((s) => s.snapshot.settings),
    put = useWorkspace((s) => s.put);
  const n = record?.kind === "note" ? record : undefined,
    task = record?.kind === "task" ? record : undefined,
    tx = record?.kind === "transaction" ? record : undefined,
    event = record?.kind === "event" ? record : undefined,
    budget = record?.kind === "budget" ? record : undefined;
  const [priority, setPriority] = useState(task?.priority ?? "medium"),
    [status, setStatus] = useState(task?.status ?? "todo");
  const [type, setType] = useState(tx?.type ?? draft?.type ?? "expense"),
    [currency, setCurrency] = useState<Currency>(
      tx?.currency ?? budget?.currency ?? draft?.currency ?? settings.currency,
    ),
    [payment, setPayment] = useState(tx?.paymentMethod ?? "UPI");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [saveStatus, setSaveStatus] = useState(""),
    [discard, setDiscard] = useState(false);
  const current = useRef<Entity | undefined>(record),
    saving = useRef(false),
    mounted = useRef(true),
    lastPersisted = useRef("");
  const {
    control,
    handleSubmit,
    getValues,
    watch,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: record?.title ?? draft?.title ?? "",
      body:
        n?.body ??
        task?.description ??
        tx?.description ??
        event?.description ??
        draft?.body ??
        "",
      date:
        task?.dueDate ||
        tx?.date ||
        event?.start.slice(0, 10) ||
        budget?.startDate ||
        request.date ||
        draft?.date ||
        localDate(),
      endDate:
        event?.end.slice(0, 10) ||
        budget?.endDate ||
        request.date ||
        localDate(),
      time: event?.start.slice(11, 16) ?? "09:00",
      endTime: event?.end.slice(11, 16) ?? "10:00",
      amount: tx
        ? decimalAmount(tx.amountMinor, tx.currency)
        : budget
          ? decimalAmount(budget.amountMinor, budget.currency)
          : (draft?.amount ?? ""),
      category:
        n?.category ??
        task?.category ??
        tx?.category ??
        draft?.category ??
        (kind === "transaction" ? "Food" : "Personal"),
      tags: n?.tags.join(", ") ?? draft?.tags ?? "",
    },
  });
  const values = watch();
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  async function persist(v: Values, close: boolean) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    setSaveStatus("Saving locally…");
    try {
      const original = current.current,
        common = original ?? base(kind);
      let entity: Entity;
      if (kind === "note")
        entity = {
          ...common,
          kind,
          title: v.title.trim(),
          body: v.body,
          category: v.category || "Personal",
          tags: v.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          pinned: n?.pinned ?? false,
          favorite: n?.favorite ?? false,
          archived: n?.archived ?? false,
        } as Note;
      else if (kind === "task")
        entity = {
          ...common,
          kind,
          title: v.title,
          description: v.body,
          dueDate: v.date,
          priority,
          status,
          category: v.category || "Personal",
          completedAt:
            status === "completed"
              ? (task?.completedAt ?? new Date().toISOString())
              : null,
        } as Task;
      else if (kind === "event") {
        const start = `${v.date}T${v.time}`,
          end = `${v.endDate}T${v.endTime}`;
        if (end <= start)
          throw new Error("The event must end after it starts.");
        entity = {
          ...common,
          kind,
          title: v.title,
          description: v.body,
          start,
          end,
          allDay: false,
        } as CalendarEvent;
      } else if (kind === "transaction")
        entity = {
          ...common,
          kind,
          title: v.title,
          type,
          currency,
          amountMinor: parseMoney(v.amount, currency),
          date: v.date,
          category:
            v.category || (type === "income" ? "Other income" : "Others"),
          paymentMethod: payment,
          description: v.body,
        } as Transaction;
      else {
        if (v.endDate < v.date)
          throw new Error(
            "Budget end date must be on or after its start date.",
          );
        entity = {
          ...common,
          kind: "budget",
          title: v.title,
          amountMinor: parseMoney(v.amount, currency),
          currency,
          startDate: v.date,
          endDate: v.endDate,
        } as Budget;
      }
      await put(entity);
      lastPersisted.current = JSON.stringify(v);
      current.current = useWorkspace
        .getState()
        .snapshot.records.find((r) => r.id === entity.id);
      if (mounted.current) {
        setSaveStatus("Saved on this device");
        if (close) onClose();
      }
    } catch (e) {
      if (mounted.current) {
        setError(
          e instanceof Error
            ? e.message
            : "Save failed. Your editor is still open.",
        );
        setSaveStatus("Could not save");
      }
    } finally {
      saving.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const lastAuto = useRef("");
  useEffect(() => {
    if (draft || kind !== "note" || !isDirty || !values.title.trim()) return;
    const serialized = JSON.stringify(values);
    if (serialized === lastAuto.current) return;
    const timer = setTimeout(() => {
      const result = schema.safeParse(getValues());
      if (result.success && !saving.current) {
        lastAuto.current = serialized;
        void persist(result.data, false);
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [JSON.stringify(values), busy]);
  function close() {
    if (saving.current) return;
    if (error) {
      setDiscard(true);
      return;
    }
    if (!isDirty || JSON.stringify(getValues()) === lastPersisted.current) {
      onClose();
      return;
    }
    if (!draft && kind === "note" && values.title.trim()) {
      void handleSubmit((v) => persist(v, true))();
    } else setDiscard(true);
  }
  function field(
    name: keyof Values,
    label: string,
    options: { multiline?: boolean; placeholder?: string } = {},
  ) {
    return (
      <Controller
        key={name}
        control={control}
        name={name}
        render={({ field: f }) => (
          <Field
            label={label}
            value={f.value}
            onChangeText={f.onChange}
            onBlur={f.onBlur}
            error={errors[name]?.message}
            {...options}
            style={
              options.multiline
                ? { minHeight: kind === "note" ? 220 : 90 }
                : undefined
            }
          />
        )}
      />
    );
  }
  if (discard)
    return (
      <Dialog
        title="Discard unsaved changes?"
        onClose={() => setDiscard(false)}
      >
        <Label>Your unsaved edits will be lost.</Label>
        <Row>
          <Button
            title="Keep editing"
            subtle
            onPress={() => setDiscard(false)}
          />
          <Button title="Discard changes" danger onPress={onClose} />
        </Row>
      </Dialog>
    );
  return (
    <Dialog
      title={`${record ? "Edit" : "New"} ${kind === "transaction" ? "transaction" : kind}`}
      onClose={close}
    >
      {field("title", "Title", {
        placeholder:
          kind === "note"
            ? "Give your thought a title…"
            : "What would you like to add?",
      })}
      {draft && (
        <Label muted size={12}>
          AI suggestion. Check every field, then choose Save &amp; close.
          Nothing is saved automatically.
        </Label>
      )}
      {kind === "transaction" && (
        <Choice
          label="Transaction type"
          options={["expense", "income"]}
          value={type}
          onChange={(v) => setType(v as typeof type)}
        />
      )}
      {(kind === "transaction" || kind === "budget") && (
        <>
          {field("amount", "Amount", { placeholder: "0.00" })}
          <Choice
            label="Currency"
            options={["INR", "USD", "EUR", "JPY"]}
            value={currency}
            onChange={(v) => setCurrency(v as Currency)}
          />
        </>
      )}
      {kind !== "note" &&
        field(
          "date",
          kind === "budget" ? "Period start · YYYY-MM-DD" : "Date · YYYY-MM-DD",
        )}
      {(kind === "budget" || kind === "event") &&
        field("endDate", "Period end · YYYY-MM-DD")}
      {kind === "event" && (
        <>
          {field("time", "Start time · HH:mm")}
          {field("endTime", "End time · HH:mm")}
        </>
      )}
      {kind === "task" && (
        <>
          <Choice
            label="Priority"
            options={["low", "medium", "high"]}
            value={priority}
            onChange={(v) => setPriority(v as typeof priority)}
          />
          <Choice
            label="Status"
            options={["todo", "in-progress", "completed", "cancelled"]}
            value={status}
            onChange={(v) => setStatus(v as typeof status)}
          />
        </>
      )}
      {kind === "transaction" ? (
        <>
          <Controller
            control={control}
            name="category"
            render={({ field: f }) => (
              <Choice
                label="Category"
                options={
                  type === "expense" ? expenseCategories : incomeCategories
                }
                value={f.value}
                onChange={f.onChange}
              />
            )}
          />
          <Choice
            label="Payment method"
            options={paymentMethods}
            value={payment}
            onChange={setPayment}
          />
        </>
      ) : (
        kind !== "event" && kind !== "budget" && field("category", "Category")
      )}
      {kind === "note" &&
        field("tags", "Tags · separated by commas", {
          placeholder: "ideas, personal",
        })}
      {kind !== "budget" &&
        field("body", kind === "note" ? "Your note" : "Description", {
          multiline: true,
          placeholder: "Make room for the details…",
        })}
      {error ? (
        <Label color="#BD4650" size={13}>
          {error}
        </Label>
      ) : null}
      <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <Label muted size={12}>
          {saveStatus ||
            (draft
              ? "Review required before saving."
              : kind === "note"
                ? "Notes auto-save after you enter a title."
                : "Saved locally. No account needed.")}
        </Label>
        <Button
          title={busy ? "Saving…" : "Save & close"}
          disabled={busy}
          icon="checkmark"
          onPress={() => {
            void handleSubmit((v) => persist(v, true))();
          }}
        />
      </Row>
    </Dialog>
  );
}
