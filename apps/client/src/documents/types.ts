export type Format = "pdf" | "docx" | "txt" | "jpg" | "png";
export interface DocumentRecord {
  id: string;
  name: string;
  format: Format;
  size: number;
  folder: string;
  favorite: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  openedAt: string | null;
  deletedAt: string | null;
}
export interface Progress {
  page: number;
  scroll: number;
  zoom: number;
  rotation: number;
}
export const initialProgress: Progress = {
  page: 1,
  scroll: 0,
  zoom: 1,
  rotation: 0,
};
export interface DocumentStore {
  list(): Promise<DocumentRecord[]>;
  import(record: DocumentRecord, bytes: string): Promise<void>;
  bytes(id: string): Promise<string>;
  update(record: DocumentRecord): Promise<void>;
  progress(id: string): Promise<Progress>;
  saveProgress(id: string, value: Progress): Promise<void>;
  folders(): Promise<string[]>;
  addFolder(name: string): Promise<void>;
}
export function formatOf(name: string): Format {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "jpeg") return "jpg";
  if (!["pdf", "docx", "txt", "jpg", "png"].includes(ext ?? ""))
    throw new Error("Choose PDF, DOCX, TXT, JPG, or PNG.");
  return ext as Format;
}
export function validName(name: string) {
  const value = name.trim();
  if (!value || value.length > 180)
    throw new Error("Use a name between 1 and 180 characters.");
  return value;
}
