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
export function TaskRow({ task }: { task: Task }) {
  const t = useTheme(),
    ui = useContext(UI),
    put = useWorkspace((s) => s.put),
    done = task.status === "completed";
  return (
    <Row
      style={{
        borderBottomWidth: 1,
        borderBottomColor: t.line,
        paddingVertical: 11,
        gap: 9,
      }}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        aria-checked={done}
        accessibilityLabel={`Complete ${task.title}`}
        onPress={() => {
          void put({
            ...task,
            status: done ? "todo" : "completed",
            completedAt: done ? null : new Date().toISOString(),
          }).catch(() => undefined);
        }}
        style={{ padding: 8 }}
      >
        <Icon
          name={done ? "checkbox" : "square-outline"}
          color={done ? t.accent : t.muted}
          size={22}
        />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Edit ${task.title}`}
        onPress={() => ui.edit({ kind: "task", record: task })}
        style={{ flex: 1, gap: 3 }}
      >
        <Label
          size={13}
          style={{
            textDecorationLine: done ? "line-through" : "none",
            opacity: done ? 0.6 : 1,
          }}
        >
          {task.title}
        </Label>
        <Label size={11} muted>
          {task.category} · {task.dueDate}
          {task.status === "in-progress" ? " · In progress" : ""}
        </Label>
      </Pressable>
      <Pill
        color={
          task.priority === "high"
            ? t.danger
            : task.priority === "medium"
              ? t.amber
              : t.accent
        }
      >
        {task.priority}
      </Pill>
      <IconButton
        name="trash-outline"
        label={`Delete ${task.title}`}
        onPress={() => ui.remove(task)}
      />
    </Row>
  );
}

export function TasksPage() {
  const { tasks } = useData(),
    ui = useContext(UI),
    [filter, setFilter] = useState("All"),
    [query, setQuery] = useState(""),
    today = localDate();
  const filtered = tasks
    .filter((task) =>
      `${task.title} ${task.description} ${task.category}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .filter((task) => {
      if (filter === "Completed") return task.status === "completed";
      if (filter === "In progress") return task.status === "in-progress";
      if (filter === "Today")
        return task.dueDate === today && task.status !== "cancelled";
      if (filter === "Overdue")
        return (
          task.dueDate < today &&
          !["completed", "cancelled"].includes(task.status)
        );
      if (filter === "Upcoming")
        return (
          task.dueDate > today &&
          !["completed", "cancelled"].includes(task.status)
        );
      if (filter === "High priority")
        return (
          task.priority === "high" &&
          !["completed", "cancelled"].includes(task.status)
        );
      return true;
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return (
    <>
      <Heading
        eyebrow="ONE THING AT A TIME"
        title="Make progress, your way."
        description="Plan the important things. Celebrate the small wins."
        action={
          <Button
            title="Add task"
            icon="add"
            onPress={() => ui.edit({ kind: "task" })}
          />
        }
      />
      <Card>
        <Field
          label="Search tasks"
          value={query}
          onChangeText={setQuery}
          placeholder="Find a task or category…"
        />
        <Choice
          label="Show"
          options={[
            "All",
            "Today",
            "Upcoming",
            "Overdue",
            "In progress",
            "Completed",
            "High priority",
          ]}
          value={filter}
          onChange={setFilter}
        />
      </Card>
      <Card>
        <SectionTitle
          title={`${filter} tasks`}
          caption={`${filtered.length} ${filtered.length === 1 ? "task" : "tasks"}`}
        />
        {filtered.map((task) => (
          <TaskRow key={task.id} task={task} />
        ))}
        {!filtered.length && (
          <Empty
            icon="checkbox-outline"
            title="Nothing on this list yet"
            description="Add a task to give your next step a place to live."
          />
        )}
      </Card>
    </>
  );
}
