import type { DocumentPickerAsset } from "expo-document-picker";
import { Platform } from "react-native";
import { z } from "zod";
import { localDate, type Currency, type Transaction } from "../domain/models";
import { parseMoney } from "../domain/money";

export interface AIConfig {
  baseUrl: string;
  provider: "openai" | "ollama";
  token?: string;
}
const MAX_FILE = 10 * 1024 * 1024;
const warnings = z.array(z.string()).default([]);
const healthSchema = z.object({
  providers: z.object({
    openai: z.object({ available: z.boolean(), model: z.string() }),
    ollama: z.object({ available: z.boolean(), model: z.string() }),
  }),
  capabilities: z.record(z.string(), z.boolean()).optional(),
});
const documentSchema = z.object({
  answer: z.string().min(1).max(100000),
  sources: z
    .array(z.object({ page: z.number().int().positive(), excerpt: z.string() }))
    .default([]),
  warnings,
});
const receiptSchema = z.object({
  merchant: z.string().max(200),
  date: z.string().nullable(),
  currency: z.enum(["INR", "USD", "EUR", "JPY"]),
  amount: z.string(),
  category: z.string(),
  lineItems: z
    .array(z.object({ description: z.string(), amount: z.string() }))
    .default([]),
  warnings,
});
const financeSchema = z.object({
  answer: z.string().min(1).max(100000),
  forecast: z
    .object({
      amountMinor: z.string().regex(/^\d+$/),
      days: z.number().int().positive(),
      method: z.string(),
    })
    .nullable()
    .optional(),
  anomalies: z
    .array(
      z.object({
        date: z.string(),
        title: z.string(),
        amountMinor: z.string().regex(/^\d+$/),
        reason: z.string(),
      }),
    )
    .default([]),
  warnings,
});
export type DocumentResult = z.infer<typeof documentSchema>;
export type ReceiptResult = z.infer<typeof receiptSchema>;
export type FinanceResult = z.infer<typeof financeSchema>;
export type AIHealth = z.infer<typeof healthSchema>;

export function serviceOrigin(baseUrl: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl.trim());
  } catch {
    throw new Error("Enter the AI service URL, such as http://127.0.0.1:8001.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.pathname !== "/" && url.pathname !== "")
  )
    throw new Error(
      "Use an http(s) service origin without a path, credentials, or query string.",
    );
  return url.origin;
}

async function request<T>(
  config: AIConfig,
  path: string,
  schema: z.ZodType<T>,
  body?: BodyInit,
  signal?: AbortSignal,
): Promise<T> {
  const origin = serviceOrigin(config.baseUrl),
    controller = new AbortController();
  if (signal?.aborted) throw new Error("Request cancelled.");
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(cancel, body ? 180000 : 12000);
  try {
    const headers: Record<string, string> = {
      "X-MyPad-Provider": config.provider,
    };
    if (config.token?.trim()) headers["X-MyPad-Token"] = config.token.trim();
    if (body !== undefined) headers["X-MyPad-Consent"] = "true";
    if (typeof body === "string") headers["Content-Type"] = "application/json";
    const response = await fetch(origin + path, {
      method: body === undefined ? "GET" : "POST",
      headers,
      body,
      signal: controller.signal,
    });
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new Error("The AI service returned an unreadable response.");
    }
    if (!response.ok) {
      const detail =
        typeof json === "object" && json !== null && "detail" in json
          ? (json as { detail: unknown }).detail
          : null;
      throw new Error(
        typeof detail === "string"
          ? detail.slice(0, 500)
          : `AI service request failed (${response.status}). Check its configuration and try again.`,
      );
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success)
      throw new Error(
        "The AI response could not be validated. Nothing has been saved. Try again or enter the details manually.",
      );
    return parsed.data;
  } catch (error) {
    if (controller.signal.aborted)
      throw new Error(
        signal?.aborted
          ? "Request cancelled."
          : "The AI request timed out. Try a smaller document or check the model server.",
      );
    if (error instanceof TypeError)
      throw new Error(
        "Cannot reach the AI service. Start it on your PC, check the URL and access token, and allow this origin in its CORS settings.",
      );
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
  }
}

async function upload(
  asset: DocumentPickerAsset,
  signal?: AbortSignal,
): Promise<FormData> {
  if (asset.size && asset.size > MAX_FILE)
    throw new Error("Choose a file smaller than 10 MB.");
  const form = new FormData();
  if (Platform.OS === "web") {
    const file =
      asset.file ?? (await (await fetch(asset.uri, { signal })).blob());
    if (file.size > MAX_FILE)
      throw new Error("Choose a file smaller than 10 MB.");
    form.append("file", file, asset.name);
  } else {
    form.append("file", {
      uri: asset.uri,
      name: asset.name,
      type: asset.mimeType || "application/octet-stream",
    } as unknown as Blob);
  }
  return form;
}
export function getAIHealth(config: AIConfig, signal?: AbortSignal) {
  return request(config, "/health", healthSchema, undefined, signal);
}
export async function analyzeDocument(
  config: AIConfig,
  asset: DocumentPickerAsset,
  mode: "summary" | "question",
  question: string,
  signal?: AbortSignal,
) {
  if (question.length > 2000)
    throw new Error("Keep your question within 2,000 characters.");
  if (mode === "question" && !question.trim())
    throw new Error("Enter a question about the document.");
  const form = await upload(asset, signal);
  form.append("mode", mode);
  form.append("question", question.trim());
  return request(
    config,
    "/api/ai/documents/analyze",
    documentSchema,
    form,
    signal,
  );
}
export async function extractReceipt(
  config: AIConfig,
  asset: DocumentPickerAsset,
  signal?: AbortSignal,
) {
  const result = await request(
    config,
    "/api/ai/receipts/extract",
    receiptSchema,
    await upload(asset, signal),
    signal,
  );
  parseMoney(result.amount, result.currency);
  return result;
}
export function analyzeFinance(
  config: AIConfig,
  records: Transaction[],
  currency: Currency,
  signal?: AbortSignal,
) {
  const transactions = records
    .filter((row) => !row.deletedAt && row.currency === currency)
    .map(({ date, title, type, category, amountMinor }) => ({
      date,
      title,
      type,
      category,
      amountMinor,
    }));
  if (!transactions.length)
    throw new Error("Add transactions in the selected currency first.");
  if (transactions.length > 2000)
    throw new Error(
      "This analysis supports up to 2,000 transactions. Narrow the selected period.",
    );
  return request(
    config,
    "/api/ai/finance/analyze",
    financeSchema,
    JSON.stringify({ currency, transactions, asOfDate: localDate() }),
    signal,
  );
}
export async function transcribeAudio(
  config: AIConfig,
  uri: string,
  signal?: AbortSignal,
  metadata?: { name?: string; mimeType?: string },
) {
  const isWeb = Platform.OS === "web";
  const form = await upload(
    {
      uri,
      lastModified: Date.now(),
      name: metadata?.name ?? (isWeb ? "recording.webm" : "recording.m4a"),
      mimeType: metadata?.mimeType ?? (isWeb ? "audio/webm" : "audio/mp4"),
    },
    signal,
  );
  return request(
    config,
    "/api/ai/voice/transcribe",
    z.object({ text: z.string().min(1).max(20000) }),
    form,
    signal,
  );
}
