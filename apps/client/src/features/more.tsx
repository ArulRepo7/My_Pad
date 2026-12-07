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
export function MorePage() {
  const navigation = useNavigation<any>();
  const ui = useContext(UI),
    { outbox, records } = useData();
  return (
    <>
      <Heading
        eyebrow="YOUR PERSONAL WORKSPACE"
        title="A place for everything."
        description="MyPad grows one carefully built piece at a time."
      />
      <Card>
        <SectionTitle
          title="Document library"
          caption="Read local PDF, DOCX, text and images"
        />
        <Button
          title="Open document library"
          icon="library-outline"
          onPress={() => navigation.navigate("Documents")}
        />
      </Card>
      <Card>
        <SectionTitle
          title="AI assistant"
          caption="Documents, receipts, financial insights, and voice"
        />
        <Label muted>
          Choose local Ollama or OpenAI. You control what is shared, and every
          generated entry stays a draft until you save it.
        </Label>
        <Button
          title="Open AI assistant"
          icon="sparkles-outline"
          onPress={() => navigation.navigate("AI")}
        />
      </Card>
      <Card>
        <SectionTitle title="Local workspace" caption="No account required" />
        <Label muted>
          Your {records.length} records live on this device. {outbox.length}{" "}
          durable changes are tracked for a future synchronization connection.
          Cloud synchronization is not connected in this release.
        </Label>
        <Button
          title="Settings & preferences"
          icon="settings-outline"
          subtle
          onPress={ui.settings}
        />
      </Card>
      <Card>
        <SectionTitle title="What is available" />
        <Label>
          Notes with auto-save, pinning, favorites, and archives. Tasks with
          priorities and completion tracking. A monthly calendar with events.
          Income, expenses, optional budgets, and local financial summaries.
          Search across your saved records.
        </Label>
      </Card>
      <Card>
        <SectionTitle title="Next development milestones" />
        <Label muted>
          Document highlights and document-specific personal notes, recurring
          task occurrences, native reminders, rich-text editing, account
          security, and conflict-aware cloud synchronization are planned
          increments. AI tools are available separately and do not affect
          offline use.
        </Label>
        <Label muted size={12}>
          This is the first development increment. Document storage and
          notification permissions are not enabled yet.
        </Label>
      </Card>
    </>
  );
}
