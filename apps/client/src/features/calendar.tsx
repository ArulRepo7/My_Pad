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
import { Heading, RecordLine } from "./shared";
import { TaskRow } from "./tasks";
export function CalendarPage() {
  const t = useTheme(),
    { tasks, events, transactions, settings } = useData(),
    ui = useContext(UI),
    today = localDate(),
    [selected, setSelected] = useState(today),
    [month, setMonth] = useState(today.slice(0, 7));
  const first = new Date(`${month}-01T12:00:00`),
    start = new Date(first);
  start.setDate(1 - first.getDay());
  const dates = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return localDate(d);
  });
  function move(amount: number) {
    const next = new Date(first);
    next.setMonth(next.getMonth() + amount);
    setMonth(localDate(next).slice(0, 7));
  }
  const dayTasks = tasks.filter((task) => task.dueDate === selected),
    dayEvents = events.filter(
      (e) => e.start.slice(0, 10) <= selected && e.end.slice(0, 10) >= selected,
    ),
    dayTx = transactions.filter((tx) => tx.date === selected);
  return (
    <>
      <Heading
        eyebrow="MAKE TIME FOR WHAT MATTERS"
        title="Your days, thoughtfully planned."
        description="Tasks, events, and transactions together in one place."
        action={
          <Button
            title="New event"
            icon="add"
            onPress={() => ui.edit({ kind: "event", date: selected })}
          />
        }
      />
      <Card>
        <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <Label size={21} weight="600">
            {first.toLocaleDateString(undefined, {
              month: "long",
              year: "numeric",
            })}
          </Label>
          <Row>
            <IconButton
              name="chevron-back"
              label="Previous month"
              onPress={() => move(-1)}
            />
            <Button
              title="Today"
              subtle
              onPress={() => {
                setSelected(today);
                setMonth(today.slice(0, 7));
              }}
            />
            <IconButton
              name="chevron-forward"
              label="Next month"
              onPress={() => move(1)}
            />
          </Row>
        </Row>
        <View>
          <Row style={{ gap: 0 }}>
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <View
                key={d}
                style={{ flex: 1, alignItems: "center", paddingVertical: 12 }}
              >
                <Label muted size={11}>
                  {d}
                </Label>
              </View>
            ))}
          </Row>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {dates.map((d) => {
              const count =
                tasks.filter((r) => r.dueDate === d).length +
                events.filter(
                  (e) => e.start.slice(0, 10) <= d && e.end.slice(0, 10) >= d,
                ).length +
                transactions.filter((tx) => tx.date === d).length;
              return (
                <Pressable
                  key={d}
                  accessibilityRole="button"
                  accessibilityLabel={`${d}, ${count} items`}
                  accessibilityState={{ selected: selected === d }}
                  onPress={() => setSelected(d)}
                  style={{
                    width: `${100 / 7}%`,
                    minHeight: 70,
                    alignItems: "center",
                    padding: 12,
                    gap: 6,
                    borderWidth: 0.5,
                    borderColor: t.line,
                    backgroundColor: d === selected ? t.tint : t.surface,
                    opacity: d.startsWith(month) ? 1 : 0.35,
                  }}
                >
                  <Label
                    size={14}
                    weight={d === today ? "700" : "400"}
                    color={d === today || d === selected ? t.accent : t.text}
                  >
                    {Number(d.slice(-2))}
                  </Label>
                  {count > 0 && (
                    <View
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: 4,
                        backgroundColor: t.accent,
                      }}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Card>
      <Card>
        <SectionTitle
          title={`Agenda · ${selected}`}
          action={
            <Button
              title="Add task"
              subtle
              onPress={() => ui.edit({ kind: "task", date: selected })}
            />
          }
        />
        {dayTasks.map((task) => (
          <TaskRow key={task.id} task={task} />
        ))}
        {dayEvents.map((event) => (
          <RecordLine
            key={event.id}
            entity={event}
            icon="calendar-outline"
            detail={`${event.start.slice(11, 16)} – ${event.end.slice(11, 16)}`}
          />
        ))}
        {dayTx.map((tx) => (
          <RecordLine
            key={tx.id}
            entity={tx}
            icon="wallet-outline"
            detail={
              settings.hideFinance ? "••••" : money(tx.amountMinor, tx.currency)
            }
          />
        ))}
        {!dayTasks.length && !dayEvents.length && !dayTx.length && (
          <Empty
            icon="calendar-clear-outline"
            title="An open day"
            description="Choose Add task or New event to start planning."
          />
        )}
      </Card>
    </>
  );
}
