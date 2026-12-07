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
import { Heading } from "./shared";
export function NoteCard({ note }: { note: Note }) {
  const t = useTheme(),
    ui = useContext(UI),
    put = useWorkspace((s) => s.put);
  return (
    <Card style={{ flex: 1, minWidth: 260, maxWidth: 700, gap: 13 }}>
      <Row style={{ justifyContent: "space-between" }}>
        <Pill>{note.category}</Pill>
        <Row style={{ gap: 0 }}>
          <IconButton
            name={note.pinned ? "pin" : "pin-outline"}
            label={note.pinned ? `Unpin ${note.title}` : `Pin ${note.title}`}
            color={note.pinned ? t.accent : t.muted}
            onPress={() => {
              void put({ ...note, pinned: !note.pinned }).catch(
                () => undefined,
              );
            }}
          />
          <IconButton
            name={note.favorite ? "heart" : "heart-outline"}
            label={`Favorite ${note.title}`}
            onPress={() => {
              void put({ ...note, favorite: !note.favorite }).catch(
                () => undefined,
              );
            }}
          />
        </Row>
      </Row>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${note.title}`}
        onPress={() => ui.edit({ kind: "note", record: note })}
        style={{ gap: 9, minHeight: 95 }}
      >
        <Label size={17} weight="600">
          {note.title}
        </Label>
        <Label size={13} muted>
          {note.body.slice(0, 170) || "An idea waiting to unfold…"}
          {note.body.length > 170 ? "…" : ""}
        </Label>
      </Pressable>
      <Row style={{ flexWrap: "wrap" }}>
        {note.tags.slice(0, 4).map((tag) => (
          <Label key={tag} size={11} color={t.accent}>
            #{tag}
          </Label>
        ))}
      </Row>
      <Row
        style={{
          justifyContent: "space-between",
          borderTopWidth: 1,
          borderTopColor: t.line,
          paddingTop: 7,
        }}
      >
        <Label size={11} muted>
          {new Date(note.updatedAt).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })}
        </Label>
        <Row style={{ gap: 0 }}>
          <IconButton
            name={note.archived ? "arrow-undo-outline" : "archive-outline"}
            label={
              note.archived ? `Restore ${note.title}` : `Archive ${note.title}`
            }
            onPress={() => {
              void put({ ...note, archived: !note.archived }).catch(
                () => undefined,
              );
            }}
          />
          <IconButton
            name="trash-outline"
            label={`Delete ${note.title}`}
            onPress={() => ui.remove(note)}
          />
        </Row>
      </Row>
    </Card>
  );
}

export function NotesPage() {
  const { notes } = useData(),
    ui = useContext(UI),
    [filter, setFilter] = useState("All notes"),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState("Recently updated");
  const filtered = notes
    .filter((n) =>
      filter === "Archived"
        ? n.archived
        : !n.archived &&
          (filter === "Pinned"
            ? n.pinned
            : filter === "Favorites"
              ? n.favorite
              : true),
    )
    .filter((n) =>
      `${n.title} ${n.body} ${n.category} ${n.tags.join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "Title"
        ? a.title.localeCompare(b.title)
        : b.updatedAt.localeCompare(a.updatedAt),
    );
  return (
    <>
      <Heading
        eyebrow="CAPTURE & CONNECT"
        title="A little room for thought."
        description={`${notes.filter((n) => !n.archived).length} notes · your ideas, always close by.`}
        action={
          <Button
            title="New note"
            icon="add"
            onPress={() => ui.edit({ kind: "note" })}
          />
        }
      />
      <Card>
        <Field
          label="Search notes"
          placeholder="Search titles, text, categories, or tags…"
          value={query}
          onChangeText={setQuery}
        />
        <Choice
          label="Collection"
          options={["All notes", "Pinned", "Favorites", "Archived"]}
          value={filter}
          onChange={setFilter}
        />
        <Choice
          label="Sort by"
          options={["Recently updated", "Title"]}
          value={sort}
          onChange={setSort}
        />
      </Card>
      <View style={layout.wrap}>
        {filtered.map((n) => (
          <NoteCard key={n.id} note={n} />
        ))}
        {!filtered.length && (
          <Card style={{ flex: 1 }}>
            <Empty
              icon="document-text-outline"
              title={
                query ? "No matching notes" : "A blank page is a beginning"
              }
              description={
                query
                  ? "Try another word or collection."
                  : "Capture an idea, a journal entry, or something worth remembering."
              }
            />
          </Card>
        )}
      </View>
    </>
  );
}
