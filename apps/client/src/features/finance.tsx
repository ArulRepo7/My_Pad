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
import { Heading, Stat, RecordLine } from "./shared";
export function FinancePage() {
  const t = useTheme(),
    { transactions, settings } = useData(),
    ui = useContext(UI),
    [month, setMonth] = useState(localDate().slice(0, 7)),
    [filter, setFilter] = useState("All"),
    [query, setQuery] = useState("");
  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month),
    rows = transactions.filter((tx) => validMonth && tx.date.startsWith(month)),
    summary = totals(rows, settings.currency),
    categoryMap = new Map<string, bigint>();
  rows
    .filter((tx) => tx.type === "expense" && tx.currency === settings.currency)
    .forEach((tx) =>
      categoryMap.set(
        tx.category,
        (categoryMap.get(tx.category) ?? 0n) + BigInt(tx.amountMinor),
      ),
    );
  const categories = [...categoryMap].sort((a, b) =>
      a[1] > b[1] ? -1 : a[1] < b[1] ? 1 : 0,
    ),
    filtered = rows
      .filter((tx) => filter === "All" || tx.type === filter.toLowerCase())
      .filter((tx) =>
        `${tx.title} ${tx.category} ${tx.description}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  const amount = (value: bigint) =>
    settings.hideFinance ? "••••" : money(value, settings.currency);
  return (
    <>
      <Heading
        eyebrow="A CLEARER PICTURE"
        title="Feel at home with your money."
        description="Everyday tracking, with a little more perspective."
        action={
          <Button
            title="Add transaction"
            icon="add"
            onPress={() => ui.edit({ kind: "transaction" })}
          />
        }
      />
      <Card>
        <Row style={{ flexWrap: "wrap", alignItems: "flex-end" }}>
          <View style={{ flex: 1, minWidth: 180 }}>
            <Field
              label="Month · YYYY-MM"
              value={month}
              onChangeText={setMonth}
              error={validMonth ? undefined : "Enter a month such as 2026-11."}
            />
          </View>
          <View style={{ flex: 2, minWidth: 200 }}>
            <Field
              label="Search transactions"
              value={query}
              onChangeText={setQuery}
              placeholder="Title, category, or description…"
            />
          </View>
        </Row>
        <Choice
          label="Transactions"
          options={["All", "Expense", "Income"]}
          value={filter}
          onChange={setFilter}
        />
        <Label muted size={11}>
          Summary currency: {settings.currency}. Other currencies remain
          separate; no conversion is applied.
        </Label>
      </Card>
      <View style={layout.wrap}>
        <Stat
          title="Total income"
          value={amount(summary.income)}
          caption={`${month} · ${settings.currency}`}
          icon="arrow-down-outline"
        />
        <Stat
          title="Total expenses"
          value={amount(summary.expense)}
          caption={`${rows.filter((tx) => tx.type === "expense" && tx.currency === settings.currency).length} expense transactions`}
          icon="arrow-up-outline"
          tone={t.amber}
        />
        <Stat
          title="Net transaction balance"
          value={amount(summary.net)}
          caption="Income less expenses · excludes opening balance"
          icon="wallet-outline"
          tone={t.blue}
        />
      </View>
      <View style={layout.wrap}>
        <Card style={layout.grow}>
          <SectionTitle title="Where it goes" caption="Expenses by category" />
          {categories.map(([category, value], i) => (
            <View key={category} style={{ gap: 7 }}>
              <Row style={{ justifyContent: "space-between" }}>
                <Label size={13}>{category}</Label>
                <Label size={13} weight="500">
                  {amount(value)}
                </Label>
              </Row>
              <View
                style={{ height: 7, borderRadius: 5, backgroundColor: t.line }}
              >
                <View
                  style={{
                    height: 7,
                    borderRadius: 5,
                    backgroundColor: [t.accent, t.blue, t.amber][i % 3],
                    width: `${summary.expense ? Number((value * 10000n) / summary.expense) / 100 : 0}%`,
                  }}
                />
              </View>
            </View>
          ))}
          {!categories.length && (
            <Empty
              icon="pie-chart-outline"
              title="Insights begin with a transaction"
              description="Record expenses to see your spending by category."
            />
          )}
        </Card>
        <Card style={layout.grow}>
          <SectionTitle
            title="Monthly perspective"
            caption="Income and expenses in your summary currency"
          />
          {(["income", "expense"] as const).map((key) => {
            const largest =
              summary.income > summary.expense
                ? summary.income
                : summary.expense;
            return (
              <View key={key} style={{ gap: 10 }}>
                <Row style={{ justifyContent: "space-between" }}>
                  <Label>{key === "income" ? "Income" : "Expenses"}</Label>
                  <Label weight="600">{amount(summary[key])}</Label>
                </Row>
                <View
                  style={{
                    height: 20,
                    backgroundColor: t.line,
                    borderRadius: 7,
                  }}
                >
                  <View
                    style={{
                      height: 20,
                      borderRadius: 7,
                      backgroundColor: key === "income" ? t.accent : t.amber,
                      width: `${largest ? Number((summary[key] * 10000n) / largest) / 100 : 0}%`,
                    }}
                  />
                </View>
              </View>
            );
          })}
          <Label muted size={12}>
            {categories[0]
              ? `${categories[0][0]} is your largest expense category this month.`
              : "Your spending overview will update as you add transactions."}
          </Label>
        </Card>
      </View>
      {settings.budgeting && (
        <>
          <SectionTitle
            title="Your budgets"
            caption="Limits are separate from income and opening balances."
            action={
              <Button
                title="Create budget"
                subtle
                onPress={() => ui.edit({ kind: "budget" })}
              />
            }
          />
          <BudgetCards />
        </>
      )}
      <Card>
        <SectionTitle
          title="Transaction history"
          caption={`${filtered.length} transactions · all currencies`}
        />
        {filtered.map((tx) => (
          <RecordLine
            key={tx.id}
            entity={tx}
            icon={
              tx.type === "expense"
                ? "arrow-up-circle-outline"
                : "arrow-down-circle-outline"
            }
            detail={`${tx.date} · ${tx.category} · ${tx.paymentMethod} · ${settings.hideFinance ? "••••" : (tx.type === "expense" ? "−" : "+") + money(tx.amountMinor, tx.currency)}`}
          />
        ))}
        {!filtered.length && (
          <Empty
            icon="receipt-outline"
            title="A fresh page for your finances"
            description="Add income or an expense. Budgeting is entirely optional."
          />
        )}
      </Card>
    </>
  );
}

export function BudgetCards() {
  const { budgets, transactions, settings } = useData(),
    ui = useContext(UI),
    t = useTheme();
  if (!settings.budgeting) return null;
  return (
    <View style={layout.wrap}>
      {budgets.map((b) => {
        const spent = totals(
            transactions.filter(
              (tx) => tx.date >= b.startDate && tx.date <= b.endDate,
            ),
            b.currency,
          ).expense,
          limit = BigInt(b.amountMinor),
          remaining = limit - spent,
          percent = Number((spent * 100n) / limit);
        return (
          <Card key={b.id} style={layout.grow}>
            <SectionTitle
              title={b.title}
              caption={`${b.startDate} – ${b.endDate}`}
              action={
                <IconButton
                  name="create-outline"
                  label={`Edit ${b.title}`}
                  onPress={() => ui.edit({ kind: "budget", record: b })}
                />
              }
            />
            <Label size={23} weight="600">
              {settings.hideFinance ? "••••" : money(remaining, b.currency)}{" "}
              <Label muted size={12}>
                remaining
              </Label>
            </Label>
            <View
              style={{ height: 8, borderRadius: 6, backgroundColor: t.line }}
            >
              <View
                style={{
                  height: 8,
                  borderRadius: 6,
                  backgroundColor: percent >= 90 ? t.danger : t.accent,
                  width: `${Math.min(100, percent)}%`,
                }}
              />
            </View>
            <Row style={{ justifyContent: "space-between" }}>
              <Label muted size={12}>
                {settings.hideFinance
                  ? "••••"
                  : `${percent}% used · ${money(spent, b.currency)} of ${money(limit, b.currency)}`}
              </Label>
              <IconButton
                name="trash-outline"
                label={`Delete ${b.title}`}
                onPress={() => ui.remove(b)}
              />
            </Row>
          </Card>
        );
      })}
      {!budgets.length && (
        <Card style={{ flex: 1 }}>
          <Empty
            icon="flag-outline"
            title="Set an intention for your spending"
            description="Create a budget for a date range. Your expense tracking works with or without it."
            action={
              <Button
                title="Create budget"
                subtle
                onPress={() => ui.edit({ kind: "budget" })}
              />
            }
          />
        </Card>
      )}
    </View>
  );
}
