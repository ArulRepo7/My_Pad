import React, { useContext, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import * as DocumentPicker from "expo-document-picker";
import {
  AIConfig,
  analyzeDocument,
  analyzeFinance,
  extractReceipt,
  getAIHealth,
} from "../ai/client";
import { Currency, localDate, Settings } from "../domain/models";
import { money } from "../domain/money";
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
  Label,
  Pill,
  Row,
  SectionTitle,
  useTheme,
} from "../ui";
import { Heading } from "./shared";
import { VoicePanel } from "./voice";

type DocumentResult = Awaited<ReturnType<typeof analyzeDocument>> & {
  fileName: string;
};
type ReceiptResult = Awaited<ReturnType<typeof extractReceipt>>;
type FinanceResult = Awaited<ReturnType<typeof analyzeFinance>>;
type Health = Awaited<ReturnType<typeof getAIHealth>>;
type ConnectionPreferences = Settings & {
  aiServiceUrl?: string;
  aiProvider?: "ollama" | "openai";
};
type ConsentRequest = { description: string; run(): void };

export function AIPage() {
  const focused = useIsFocused();
  const { settings, transactions } = useData(),
    ui = useContext(UI),
    t = useTheme();
  const preferences = settings as ConnectionPreferences;
  const [config, setConfig] = useState<AIConfig>({
    baseUrl: preferences.aiServiceUrl || "http://127.0.0.1:8001",
    provider: preferences.aiProvider || "ollama",
    token: "",
  });
  const [mode, setMode] = useState("Documents"),
    [health, setHealth] = useState<Health | null>(null);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [error, setError] = useState("");
  const [consent, setConsent] = useState<ConsentRequest | null>(null);
  const [document, setDocument] =
    useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [receipt, setReceipt] =
    useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [question, setQuestion] = useState(""),
    [documentMode, setDocumentMode] = useState("Summary");
  const [documentResult, setDocumentResult] = useState<DocumentResult | null>(
    null,
  );
  const [receiptResult, setReceiptResult] = useState<ReceiptResult | null>(
    null,
  );
  const [financeResult, setFinanceResult] = useState<FinanceResult | null>(
    null,
  );
  const [revealFinance, setRevealFinance] = useState(false);
  const [currency, setCurrency] = useState<Currency>(settings.currency),
    [period, setPeriod] = useState("Last 90 days");
  const controller = useRef<AbortController | null>(null),
    requestId = useRef(0),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      requestId.current += 1;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!focused) {
      requestId.current += 1;
      controller.current?.abort();
      controller.current = null;
      setBusy(false);
      setStatus("");
      setConsent(null);
    }
  }, [focused]);

  function cancel() {
    requestId.current += 1;
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
    setStatus("");
    setConsent(null);
  }
  function updateConfig(change: Partial<AIConfig>) {
    cancel();
    setConfig((previous) => ({ ...previous, ...change }));
    setHealth(null);
    setError("");
    setConsent(null);
    setDocumentResult(null);
    setReceiptResult(null);
    setFinanceResult(null);
    setRevealFinance(false);
  }
  async function run<T>(
    label: string,
    work: (signal: AbortSignal) => Promise<T>,
    success: (value: T) => void,
  ) {
    controller.current?.abort();
    const id = ++requestId.current,
      next = new AbortController();
    controller.current = next;
    setBusy(true);
    setError("");
    setStatus(label);
    try {
      const value = await work(next.signal);
      if (alive.current && id === requestId.current) {
        success(value);
        setStatus(
          label === "Checking the service…"
            ? "Connection check finished."
            : "Finished. Review the result before saving anything.",
        );
      }
    } catch (failure) {
      if (alive.current && id === requestId.current && !next.signal.aborted) {
        setError(
          failure instanceof Error
            ? failure.message
            : "The AI request failed. Please try again.",
        );
        setStatus("");
      }
    } finally {
      if (alive.current && id === requestId.current) {
        setBusy(false);
        controller.current = null;
      }
    }
  }
  async function pick(kind: "document" | "receipt") {
    setError("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        multiple: false,
        copyToCacheDirectory: true,
        type:
          kind === "receipt"
            ? ["image/jpeg", "image/png"]
            : [
                "application/pdf",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "text/plain",
              ],
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      cancel();
      if (asset.size && asset.size > 10 * 1024 * 1024) {
        setError("Choose a file smaller than 10 MB.");
        return;
      }
      if (kind === "document") {
        setDocument(asset);
        setDocumentResult(null);
      } else {
        setReceipt(asset);
        setReceiptResult(null);
      }
      setStatus("File selected on this device. Nothing has been sent.");
    } catch {
      setError("The file could not be selected. Please try again.");
    }
  }
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (period === "Last 30 days" ? 29 : 89));
  const startDate = localDate(cutoff),
    today = localDate();
  const financeRows = transactions.filter(
    (row) =>
      row.currency === currency &&
      row.date <= today &&
      (period === "All history" || row.date >= startDate),
  );
  const providerName = config.provider === "openai" ? "OpenAI" : "Ollama";
  const providerDescription =
    config.provider === "openai"
      ? "The service will send this content to OpenAI using its server-side API key."
      : "The service will process this content with its configured Ollama model. The service URL determines which computer receives it.";
  const configuredProvider = health?.providers?.[config.provider];

  function requestDocument() {
    if (!document) return;
    if (documentMode === "Question" && !question.trim()) {
      setError("Enter a question about the selected document.");
      return;
    }
    const selected = document,
      submittedQuestion = question.trim(),
      selectedMode = documentMode;
    setConsent({
      description: `Send the contents of “${selected.name}”${selectedMode === "Question" ? " and your question" : ""} to ${config.baseUrl} for ${selectedMode === "Question" ? "a document answer" : "a summary"}. ${providerDescription}`,
      run: () => {
        setDocumentResult(null);
        void run(
          "Reading your document…",
          (signal) =>
            analyzeDocument(
              config,
              selected,
              selectedMode === "Question" ? "question" : "summary",
              submittedQuestion,
              signal,
            ),
          (result) => setDocumentResult({ ...result, fileName: selected.name }),
        );
      },
    });
  }
  function requestReceipt() {
    if (!receipt) return;
    const selected = receipt;
    setConsent({
      description: `Send the image “${selected.name}” to ${config.baseUrl} to extract merchant, date, amount, and line items. ${providerDescription} No transaction will be saved automatically.`,
      run: () => {
        setReceiptResult(null);
        void run(
          "Reading your receipt…",
          (signal) => extractReceipt(config, selected, signal),
          setReceiptResult,
        );
      },
    });
  }
  function requestFinance() {
    if (!financeRows.length) {
      setError(
        "There are no transactions in this currency and period to analyze.",
      );
      return;
    }
    if (financeRows.length > 2000) {
      setError("Choose a shorter period with 2,000 transactions or fewer.");
      return;
    }
    const rows = [...financeRows],
      selectedCurrency = currency;
    setConsent({
      description: `Send ${rows.length} ${selectedCurrency} transactions, including their titles, dates, categories, types, and amounts, to ${config.baseUrl}. ${providerDescription} This request does not change your financial records.`,
      run: () => {
        setFinanceResult(null);
        setRevealFinance(false);
        void run(
          "Looking for spending patterns…",
          (signal) => analyzeFinance(config, rows, selectedCurrency, signal),
          setFinanceResult,
        );
      },
    });
  }
  function saveReceiptDraft() {
    if (!receiptResult) return;
    const lines = receiptResult.lineItems
      .map((item) => `${item.description}: ${item.amount}`)
      .join("\n");
    ui.edit({
      kind: "transaction",
      draft: {
        title: receiptResult.merchant || "Receipt expense",
        amount: receiptResult.amount,
        currency: receiptResult.currency,
        date: receiptResult.date || localDate(),
        category: receiptResult.category,
        type: "expense",
        body: `Extracted from ${receipt?.name || "a receipt"}. Review against the original.\n${lines}${receiptResult.warnings.length ? "\n" + receiptResult.warnings.join("\n") : ""}`,
      },
    });
  }
  function renderWarnings(warnings: string[]) {
    return warnings.length > 0 ? (
      <View style={{ gap: 5 }}>
        {warnings.map((warning, index) => (
          <Label key={index} size={12} color={t.amber}>
            {warning}
          </Label>
        ))}
      </View>
    ) : null;
  }

  return (
    <>
      <Heading
        eyebrow="A LITTLE HELP, ON YOUR TERMS"
        title="Your AI workspace."
        description="Read, reflect, and capture ideas with a model you choose."
      />
      <Card>
        <SectionTitle
          title="Choose your connection"
          caption="No private content is sent by opening this page."
          action={<Pill>{providerName}</Pill>}
        />
        <Choice
          label="AI provider"
          options={["Ollama", "OpenAI"]}
          value={config.provider === "ollama" ? "Ollama" : "OpenAI"}
          onChange={(value) =>
            updateConfig({ provider: value === "Ollama" ? "ollama" : "openai" })
          }
        />
        <Field
          label="AI service URL"
          autoCapitalize="none"
          autoCorrect={false}
          value={config.baseUrl}
          onChangeText={(value) => updateConfig({ baseUrl: value })}
          placeholder="http://127.0.0.1:8001"
        />
        <Field
          label="Service access token · optional for localhost"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          value={config.token || ""}
          onChangeText={(value) => updateConfig({ token: value })}
          placeholder="Kept only for this session"
        />
        <Label muted size={12}>
          {Platform.OS === "web"
            ? "Localhost points to this computer. "
            : "On Android, use your PC's LAN IP address, such as http://192.168.1.10:8001. "}
          For phone or LAN access, configure the service to accept LAN
          connections and supply its access token. OpenAI API keys stay on the
          service, never in these fields.
        </Label>
        <Row style={{ flexWrap: "wrap" }}>
          <Button
            title="Check AI connection"
            subtle
            icon="pulse-outline"
            disabled={busy}
            onPress={() => {
              void run(
                "Checking the service…",
                (signal) => getAIHealth(config, signal),
                (result) => {
                  setHealth(result);
                },
              );
            }}
          />
          <Button
            title="Save connection preferences"
            subtle
            icon="save-outline"
            disabled={busy}
            onPress={() => {
              void useWorkspace
                .getState()
                .updateSettings({
                  ...useWorkspace.getState().snapshot.settings,
                  aiServiceUrl: config.baseUrl,
                  aiProvider: config.provider,
                } as ConnectionPreferences)
                .then(() => {
                  if (!useWorkspace.getState().error)
                    setStatus(
                      "Connection preferences saved. The access token remains session-only.",
                    );
                });
            }}
          />
        </Row>
        {health && (
          <Row style={{ flexWrap: "wrap" }}>
            <Icon
              name={
                configuredProvider?.available
                  ? "checkmark-circle-outline"
                  : "alert-circle-outline"
              }
              color={configuredProvider?.available ? t.accent : t.amber}
            />
            <Label size={13}>
              {configuredProvider?.available
                ? `${providerName} is available${configuredProvider.model ? " · " + configuredProvider.model : ""}`
                : `${providerName} is not ready. Start the service/model or configure its credentials.`}
            </Label>
          </Row>
        )}
      </Card>
      <Choice
        label="What would you like help with?"
        options={["Documents", "Receipts", "Finance", "Voice"]}
        value={mode}
        onChange={(value) => {
          cancel();
          setMode(value);
          setError("");
          setDocumentResult(null);
          setReceiptResult(null);
          setFinanceResult(null);
        }}
      />
      {busy && (
        <Card>
          <Row style={{ flexWrap: "wrap" }}>
            <ActivityIndicator color={t.accent} />
            <View style={{ flex: 1 }}>
              <Label>{status}</Label>
            </View>
            <Button title="Cancel request" subtle onPress={cancel} />
          </Row>
        </Card>
      )}
      {error && (
        <Card>
          <Label color={t.danger}>{error}</Label>
          <Label muted size={12}>
            Your existing notes, tasks, and transactions have not been changed.
          </Label>
        </Card>
      )}
      {!busy && !error && status ? (
        <Label muted size={12}>
          {status}
        </Label>
      ) : null}

      {mode === "Documents" && (
        <>
          <Card>
            <SectionTitle
              title="Make a document easier to understand"
              caption="PDF, DOCX, or TXT · up to 10 MB"
            />
            <Label muted size={13}>
              Select a file, then request a summary or ask a question. The
              original stays unchanged. Scanned PDFs need a text layer from OCR
              before document analysis.
            </Label>
            <Button
              title={document ? "Choose another document" : "Choose document"}
              icon="document-attach-outline"
              subtle
              disabled={busy}
              onPress={() => {
                void pick("document");
              }}
            />
            {document && <Pill>{document.name}</Pill>}
            <Choice
              label="Document action"
              options={["Summary", "Question"]}
              value={documentMode}
              onChange={(value) => {
                cancel();
                setDocumentMode(value);
                setDocumentResult(null);
              }}
            />
            {documentMode === "Question" && (
              <Field
                label="Your document question"
                value={question}
                onChangeText={(value) => {
                  cancel();
                  setQuestion(value);
                  setDocumentResult(null);
                  setError("");
                }}
                editable={!busy}
                maxLength={2000}
                multiline
                placeholder="What does this document say about…?"
              />
            )}
            <Button
              title={
                documentMode === "Question"
                  ? "Ask about this document"
                  : "Summarize document"
              }
              icon="sparkles-outline"
              disabled={!document || busy}
              onPress={requestDocument}
            />
          </Card>
          {documentResult ? (
            <Card>
              <SectionTitle
                title="Document response"
                caption={documentResult.fileName}
              />
              <Label>{documentResult.answer}</Label>
              {documentResult.sources.length > 0 && (
                <View style={{ gap: 10 }}>
                  <Label weight="600" size={13}>
                    Source passages
                  </Label>
                  {documentResult.sources.map((source, index) => (
                    <View key={index} style={{ gap: 4 }}>
                      <Pill>Page {source.page}</Pill>
                      <Label muted size={13}>
                        {source.excerpt}
                      </Label>
                    </View>
                  ))}
                </View>
              )}
              {renderWarnings(documentResult.warnings)}
              <Button
                title="Review as a new note"
                subtle
                icon="create-outline"
                onPress={() =>
                  ui.edit({
                    kind: "note",
                    draft: {
                      title: `AI notes · ${documentResult.fileName}`.slice(
                        0,
                        200,
                      ),
                      body: `${documentResult.answer}${documentResult.sources.length ? "\n\nSources\n" + documentResult.sources.map((source) => `Page ${source.page}: ${source.excerpt}`).join("\n\n") : ""}`,
                      category: "AI documents",
                      tags: "AI, document",
                    },
                  })
                }
              />
            </Card>
          ) : (
            <Card>
              <Empty
                icon="document-text-outline"
                title="Start with a document"
                description="Nothing is uploaded until you confirm an AI request. Responses can be reviewed as a new note."
              />
            </Card>
          )}
        </>
      )}

      {mode === "Receipts" && (
        <>
          <Card>
            <SectionTitle
              title="Turn a receipt into a draft"
              caption="JPG or PNG · up to 10 MB"
            />
            <Label muted size={13}>
              Use a clear photo with the total and date visible. For Ollama,
              choose a vision-capable model on the service.
            </Label>
            <Button
              title={
                receipt ? "Choose another receipt" : "Choose receipt image"
              }
              icon="receipt-outline"
              subtle
              disabled={busy}
              onPress={() => {
                void pick("receipt");
              }}
            />
            {receipt && <Pill>{receipt.name}</Pill>}
            <Button
              title="Extract receipt details"
              icon="sparkles-outline"
              disabled={!receipt || busy}
              onPress={requestReceipt}
            />
          </Card>
          {receiptResult ? (
            <Card>
              <SectionTitle
                title="Check the extracted details"
                caption="Compare these values with the original receipt before saving."
              />
              <Label size={20} weight="600">
                {receiptResult.merchant || "Merchant not identified"}
              </Label>
              <Row style={{ flexWrap: "wrap" }}>
                <Pill>
                  {receiptResult.currency} {receiptResult.amount}
                </Pill>
                <Pill>{receiptResult.date || "Date not found"}</Pill>
                <Pill>{receiptResult.category}</Pill>
              </Row>
              {receiptResult.lineItems.map((item, index) => (
                <Row key={index} style={{ justifyContent: "space-between" }}>
                  <View style={{ flex: 1 }}>
                    <Label size={13}>{item.description}</Label>
                  </View>
                  <Label size={13}>{item.amount}</Label>
                </Row>
              ))}
              {renderWarnings(receiptResult.warnings)}
              <Button
                title="Review expense draft"
                icon="create-outline"
                onPress={saveReceiptDraft}
              />
              <Label muted size={12}>
                The editor lets you correct every field. Nothing has been added
                to your finances yet.
              </Label>
            </Card>
          ) : (
            <Card>
              <Empty
                icon="scan-outline"
                title="Less typing, more checking"
                description="Extract an amount, merchant, date, and line items. You decide what becomes a transaction."
              />
            </Card>
          )}
        </>
      )}

      {mode === "Finance" && (
        <>
          <Card>
            <SectionTitle
              title="Reflect on your spending"
              caption="Patterns, unusual amounts, and a cautious estimate from your recorded history."
            />
            <Choice
              label="Analysis currency"
              options={["INR", "USD", "EUR", "JPY"]}
              value={currency}
              onChange={(value) => {
                cancel();
                setCurrency(value as Currency);
                setFinanceResult(null);
              }}
            />
            <Choice
              label="Analysis period"
              options={["Last 30 days", "Last 90 days", "All history"]}
              value={period}
              onChange={(value) => {
                cancel();
                setPeriod(value);
                setFinanceResult(null);
              }}
            />
            <Label muted size={13}>
              {financeRows.length} transactions selected. Other currencies and
              future-dated entries are excluded.
            </Label>
            {settings.hideFinance && (
              <Label color={t.amber} size={12}>
                Financial privacy is enabled. Analysis will still send the
                selected transaction details if you confirm.
              </Label>
            )}
            <Button
              title="Analyze selected finances"
              icon="stats-chart-outline"
              disabled={!financeRows.length || busy}
              onPress={requestFinance}
            />
          </Card>
          {financeResult && (
            <Card>
              <SectionTitle
                title="Your financial reflection"
                caption="An interpretation of recorded transactions, not a guaranteed prediction."
              />
              {settings.hideFinance && !revealFinance ? (
                <>
                  <Label muted>
                    Financial privacy is enabled. The response may contain
                    transaction amounts.
                  </Label>
                  <Button
                    title="Reveal financial response"
                    subtle
                    onPress={() => setRevealFinance(true)}
                  />
                </>
              ) : (
                <>
                  <Label>{financeResult.answer}</Label>
                  {financeResult.forecast && (
                    <View style={{ gap: 8 }}>
                      <Label weight="600">
                        Estimated next {financeResult.forecast.days} days
                      </Label>
                      <Label size={24} weight="600">
                        {settings.hideFinance
                          ? "••••"
                          : money(financeResult.forecast.amountMinor, currency)}
                      </Label>
                      <Label muted size={12}>
                        {financeResult.forecast.method}
                      </Label>
                    </View>
                  )}
                  {Boolean(financeResult.anomalies?.length) && (
                    <View style={{ gap: 12 }}>
                      <SectionTitle
                        title="Unusual spending to review"
                        caption="Flags compare recorded amounts with your history; they may be ordinary purchases."
                      />
                      {financeResult.anomalies
                        ?.slice(0, 10)
                        .map((item, index) => (
                          <View key={index} style={{ gap: 4 }}>
                            <Row
                              style={{
                                flexWrap: "wrap",
                                justifyContent: "space-between",
                              }}
                            >
                              <Label size={13} weight="600">
                                {item.title}
                              </Label>
                              <Pill>{money(item.amountMinor, currency)}</Pill>
                            </Row>
                            <Label muted size={12}>
                              {item.date} · {item.reason}
                            </Label>
                          </View>
                        ))}
                      {(financeResult.anomalies?.length ?? 0) > 10 && (
                        <Label muted size={12}>
                          Showing the first 10 flagged transactions.
                        </Label>
                      )}
                    </View>
                  )}
                  {renderWarnings(financeResult.warnings)}
                  <Button
                    title="Review analysis as a note"
                    subtle
                    icon="create-outline"
                    onPress={() =>
                      ui.edit({
                        kind: "note",
                        draft: {
                          title: `Financial reflection · ${today}`,
                          body: financeResult.answer,
                          category: "Finance",
                          tags: "AI, finance",
                        },
                      })
                    }
                  />
                </>
              )}
            </Card>
          )}
        </>
      )}
      {mode === "Voice" && <VoicePanel config={config} />}

      {consent && (
        <Dialog
          title="Send this content for AI processing?"
          onClose={() => setConsent(null)}
        >
          <Pill>{providerName}</Pill>
          <Label>{consent.description}</Label>
          <Label muted size={12}>
            The AI service processes the request without adding records to
            MyPad. Review all generated information. A cancelled request may
            already have reached the provider.
          </Label>
          <Row style={{ flexWrap: "wrap" }}>
            <Button
              title="Keep it on this device"
              subtle
              onPress={() => setConsent(null)}
            />
            <Button
              title={`Send to ${providerName}`}
              icon="sparkles-outline"
              onPress={() => {
                const action = consent.run;
                setConsent(null);
                action();
              }}
            />
          </Row>
        </Dialog>
      )}
    </>
  );
}
