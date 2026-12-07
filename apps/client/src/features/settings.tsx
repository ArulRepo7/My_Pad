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
export function SettingsDialog({ onClose }: { onClose(): void }) {
  const initial = useWorkspace((s) => s.snapshot.settings),
    update = useWorkspace((s) => s.updateSettings),
    [settings, setSettings] = useState<Settings>({ ...initial });
  const change = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    setSettings((s) => ({ ...s, [key]: value }));
  return (
    <Dialog title="Make MyPad yours" onClose={onClose}>
      <Field
        label="Your name"
        value={settings.name}
        maxLength={50}
        onChangeText={(v) => change("name", v)}
        placeholder="What should we call you?"
      />
      <Choice
        label="Appearance"
        options={["light", "dark", "system"]}
        value={settings.theme}
        onChange={(v) => change("theme", v as Settings["theme"])}
      />
      <Choice
        label="Summary currency"
        options={["INR", "USD", "EUR", "JPY"]}
        value={settings.currency}
        onChange={(v) => change("currency", v as Currency)}
      />
      <Label muted size={12}>
        Existing transactions keep their original currency. Summaries include
        only the selected currency.
      </Label>
      <Choice
        label="Financial information"
        options={["Visible", "Hidden"]}
        value={settings.hideFinance ? "Hidden" : "Visible"}
        onChange={(v) => change("hideFinance", v === "Hidden")}
      />
      <Choice
        label="Budgeting"
        options={["Disabled", "Enabled"]}
        value={settings.budgeting ? "Enabled" : "Disabled"}
        onChange={(v) => change("budgeting", v === "Enabled")}
      />
      <Choice
        label="Layout"
        options={["Comfortable", "Compact"]}
        value={settings.compact ? "Compact" : "Comfortable"}
        onChange={(v) => change("compact", v === "Compact")}
      />
      <Label muted size={12}>
        Local storage belongs to this browser profile or app installation.
        Clearing application data removes it. Cloud backup is not connected yet.
      </Label>
      <Button
        title="Save preferences"
        icon="checkmark"
        onPress={() => {
          void update(settings).then(() => {
            if (!useWorkspace.getState().error) onClose();
          });
        }}
      />
    </Dialog>
  );
}
