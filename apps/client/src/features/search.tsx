import React, { useContext, useState } from "react";
import { Pressable, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import {
  Budget,
  CalendarEvent,
  Currency,
  Entity,
  localDate,
  Note,
  Settings,
  Task,
  Transaction,
} from "../domain/models";
import { money, totals } from "../domain/money";
import { useWorkspace } from "../store";
import { UI, useData } from "../workspace";
import {
  Button,
  Card,
  Choice,
  Dialog,
  Empty,
  Field,
  Icon,
  IconButton,
  IconName,
  Label,
  layout,
  Pill,
  Row,
  SectionTitle,
  useTheme,
} from "../ui";
export function SearchDialog({
  onClose,
  onOpen,
}: {
  onClose(): void;
  onOpen(record: Entity): void;
}) {
  const { records } = useData(),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All"),
    needle = query.trim().toLowerCase();
  const results = needle
    ? records
        .filter((r) => filter === "All" || r.kind === filter)
        .filter((r) => {
          const text =
            r.kind === "note"
              ? `${r.title} ${r.body} ${r.category} ${r.tags.join(" ")}`
              : r.kind === "task" || r.kind === "event"
                ? `${r.title} ${r.description}`
                : r.kind === "transaction"
                  ? `${r.title} ${r.category} ${r.description}`
                  : r.title;
          return text.toLowerCase().includes(needle);
        })
    : [];
  return (
    <Dialog title="Search your workspace" onClose={onClose} wide>
      <Field
        label="Search"
        autoFocus
        placeholder="Find a thought, task, or transaction…"
        value={query}
        onChangeText={setQuery}
      />
      <Choice
        label="Search in"
        options={["All", "note", "task", "event", "transaction", "budget"]}
        value={filter}
        onChange={setFilter}
      />
      {["note", "task", "event", "transaction", "budget"].map((kind) => {
        const group = results.filter((r) => r.kind === kind);
        return group.length ? (
          <View key={kind} style={{ gap: 10 }}>
            <Label muted weight="600" size={11}>
              {kind.toUpperCase()} · {group.length}
            </Label>
            {group.slice(0, 30).map((r) => (
              <Pressable
                key={r.id}
                accessibilityRole="button"
                onPress={() => onOpen(r)}
                style={{ paddingVertical: 9 }}
              >
                <Label>{r.title}</Label>
              </Pressable>
            ))}
            {group.length > 30 && (
              <Label muted size={12}>
                Refine your search to see more results.
              </Label>
            )}
          </View>
        ) : null;
      })}
      {!results.length && (
        <Empty
          icon="search-outline"
          title={needle ? "No matches yet" : "Find your way back to something"}
          description={
            needle
              ? "Try a different word or filter."
              : "Search notes, tasks, events, transactions, and budgets stored on this device."
          }
        />
      )}
    </Dialog>
  );
}
