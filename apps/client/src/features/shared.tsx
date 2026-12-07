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
export function Heading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <Row
      style={{
        justifyContent: "space-between",
        alignItems: "flex-end",
        flexWrap: "wrap",
        gap: 20,
      }}
    >
      <View style={{ gap: 5, flex: 1, minWidth: 230 }}>
        {eyebrow && (
          <Label
            color={t.accent}
            size={10}
            weight="700"
            style={{ letterSpacing: 1.8 }}
          >
            {eyebrow}
          </Label>
        )}
        <Label size={29} weight="600" style={{ letterSpacing: -0.7 }}>
          {title}
        </Label>
        <Label muted size={13}>
          {description}
        </Label>
      </View>
      {action}
    </Row>
  );
}

export function Stat({
  title,
  value,
  caption,
  icon,
  tone,
}: {
  title: string;
  value: string;
  caption: string;
  icon: IconName;
  tone?: string;
}) {
  const t = useTheme();
  return (
    <Card style={{ flex: 1, minWidth: 185, gap: 15 }}>
      <Row style={{ justifyContent: "space-between" }}>
        <Label muted size={12}>
          {title}
        </Label>
        <Icon name={icon} color={tone ?? t.accent} size={19} />
      </Row>
      <Label size={28} weight="600">
        {value}
      </Label>
      <Label muted size={11}>
        {caption}
      </Label>
    </Card>
  );
}

export function RecordLine({
  entity,
  icon,
  detail,
}: {
  entity: Entity;
  icon: IconName;
  detail: string;
}) {
  const ui = useContext(UI),
    t = useTheme();
  return (
    <Row
      style={{
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: t.line,
      }}
    >
      <Icon name={icon} />
      <Pressable
        accessibilityRole="button"
        onPress={() => ui.edit({ kind: entity.kind, record: entity })}
        style={{ flex: 1 }}
      >
        <Label weight="500">{entity.title}</Label>
        <Label muted size={12}>
          {detail}
        </Label>
      </Pressable>
      <IconButton
        name="trash-outline"
        label={`Delete ${entity.title}`}
        onPress={() => ui.remove(entity)}
      />
    </Row>
  );
}
