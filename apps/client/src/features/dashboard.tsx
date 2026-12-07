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
import { Heading, Stat } from "./shared";
import { TaskRow } from "./tasks";
import { NoteCard } from "./notes";
import { BudgetCards } from "./finance";
export function Dashboard() {
  const { settings, tasks, notes, transactions, events, budgets } = useData(),
    ui = useContext(UI),
    t = useTheme(),
    navigation = useNavigation<any>();
  const today = localDate(),
    month = today.slice(0, 7),
    active = tasks.filter(
      (task) => task.status !== "completed" && task.status !== "cancelled",
    ),
    todayTasks = tasks.filter(
      (task) => task.dueDate === today && task.status !== "cancelled",
    );
  const completed = tasks.filter(
      (task) =>
        task.status === "completed" &&
        task.completedAt &&
        localDate(new Date(task.completedAt)) === today,
    ).length,
    overdue = active.filter((task) => task.dueDate < today).length;
  const monthly = totals(
      transactions.filter((tx) => tx.date.startsWith(month)),
      settings.currency,
    ),
    daily = totals(
      transactions.filter((tx) => tx.date === today),
      settings.currency,
    ),
    pinned = notes.filter((n) => n.pinned && !n.archived),
    recent = notes
      .filter((n) => !n.archived)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const dateLabel = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date());
  const hour = new Date().getHours(),
    greeting =
      hour < 12
        ? "Good morning"
        : hour < 18
          ? "Good afternoon"
          : "Good evening";
  return (
    <>
      <Heading
        eyebrow="A LITTLE CLARITY, EVERY DAY"
        title={`${greeting}${settings.name ? ", " + settings.name : ""}.`}
        description="A fresh perspective on everything that matters to you."
        action={<Pill>{dateLabel}</Pill>}
      />
      <Card
        style={{ backgroundColor: t.tint, borderColor: t.tint, padding: 25 }}
      >
        <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <View style={{ gap: 5 }}>
            <Label size={20} weight="600">
              Make space for a good day.
            </Label>
            <Label size={13} muted>
              {todayTasks.length
                ? `You have ${todayTasks.filter((task) => task.status !== "completed").length} tasks left on today's list.`
                : "Capture a thought, plan your day, or track a little progress."}
            </Label>
          </View>
          <Icon name="sunny-outline" size={48} color={t.accent} />
        </Row>
        <Row style={{ flexWrap: "wrap", gap: 9 }}>
          <Button
            title="New note"
            icon="add"
            onPress={() => ui.edit({ kind: "note" })}
          />
          <Button
            title="Add task"
            subtle
            icon="checkbox-outline"
            onPress={() => ui.edit({ kind: "task" })}
          />
          <Button
            title="Add expense"
            subtle
            icon="wallet-outline"
            onPress={() => ui.edit({ kind: "transaction" })}
          />
          <IconButton
            name="calendar-outline"
            label="Open calendar"
            onPress={() => navigation.navigate("Calendar")}
          />
        </Row>
      </Card>
      <View style={layout.wrap}>
        <Stat
          title="Today's tasks"
          value={String(todayTasks.length)}
          caption={`${completed} completed today`}
          icon="checkbox-outline"
        />
        <Stat
          title="Pending tasks"
          value={String(active.length)}
          caption={`${overdue} overdue · one step at a time`}
          icon="time-outline"
          tone={t.amber}
        />
        <Stat
          title="Spent today"
          value={
            settings.hideFinance
              ? "••••"
              : money(daily.expense, settings.currency)
          }
          caption={`In ${settings.currency} · all categories`}
          icon="wallet-outline"
        />
        <Stat
          title="This month's expenses"
          value={
            settings.hideFinance
              ? "••••"
              : money(monthly.expense, settings.currency)
          }
          caption={
            settings.hideFinance
              ? "Financial privacy is on"
              : `${money(monthly.income, settings.currency)} income this month`
          }
          icon="stats-chart-outline"
          tone={t.blue}
        />
      </View>
      <View style={layout.wrap}>
        <Card style={{ flex: 1.35, minWidth: 280 }}>
          <SectionTitle
            title="Your focus today"
            caption="Small steps add up."
            action={
              <IconButton
                name="arrow-forward"
                label="View all tasks"
                onPress={() => navigation.navigate("Tasks")}
              />
            }
          />
          {todayTasks.length ? (
            todayTasks
              .slice(0, 5)
              .map((task) => <TaskRow key={task.id} task={task} />)
          ) : (
            <Empty
              icon="checkmark-done-outline"
              title="A little breathing room"
              description="Your task list is clear for today. Add something you'd like to move forward."
              action={
                <Button
                  title="Plan a task"
                  subtle
                  onPress={() => ui.edit({ kind: "task", date: today })}
                />
              }
            />
          )}
        </Card>
        <Card style={{ flex: 1, minWidth: 280 }}>
          <SectionTitle
            title="On your schedule"
            caption="Today's events"
            action={
              <IconButton
                name="add"
                label="Create an event"
                onPress={() => ui.edit({ kind: "event", date: today })}
              />
            }
          />
          {events
            .filter(
              (e) =>
                e.start.slice(0, 10) <= today && e.end.slice(0, 10) >= today,
            )
            .sort((a, b) => a.start.localeCompare(b.start))
            .map((e) => (
              <Pressable
                key={e.id}
                accessibilityRole="button"
                onPress={() => ui.edit({ kind: "event", record: e })}
              >
                <Row>
                  <View
                    style={{
                      height: 40,
                      width: 3,
                      borderRadius: 4,
                      backgroundColor: t.accent,
                    }}
                  />
                  <View>
                    <Label weight="500">{e.title}</Label>
                    <Label muted size={12}>
                      {e.start.slice(11, 16)} – {e.end.slice(11, 16)}
                    </Label>
                  </View>
                </Row>
              </Pressable>
            ))}
          {!events.some(
            (e) => e.start.slice(0, 10) <= today && e.end.slice(0, 10) >= today,
          ) && (
            <Empty
              icon="calendar-outline"
              title="Your day, at your pace"
              description="No events scheduled today. Keep time for what matters."
            />
          )}
        </Card>
      </View>
      <SectionTitle
        title={pinned.length ? "Pinned thoughts" : "Your latest thoughts"}
        caption="A home for ideas, big and small."
        action={
          <Button
            title="All notes"
            subtle
            onPress={() => navigation.navigate("Notes")}
          />
        }
      />
      <View style={layout.wrap}>
        {(pinned.length ? pinned : recent).slice(0, 3).map((n) => (
          <NoteCard key={n.id} note={n} />
        ))}
        {!recent.length && (
          <Card style={{ flex: 1 }}>
            <Empty
              icon="create-outline"
              title="Every idea starts somewhere"
              description="Write your first note. It will be here when you need it, even offline."
              action={
                <Button
                  title="Write a note"
                  subtle
                  onPress={() => ui.edit({ kind: "note" })}
                />
              }
            />
          </Card>
        )}
      </View>
      {settings.budgeting && budgets.length > 0 && <BudgetCards />}
      <Row style={{ justifyContent: "center" }}>
        <Icon name="leaf-outline" size={14} />
        <Label muted size={11}>
          A calmer place to keep your everyday life.
        </Label>
      </Row>
    </>
  );
}
