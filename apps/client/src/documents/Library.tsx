import React, { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import * as Picker from "expo-document-picker";
import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import {
  Button,
  Card,
  Choice,
  Dialog,
  Empty,
  Field,
  Label,
  Row,
  SectionTitle,
} from "../ui";
import { Heading } from "../features/shared";
import { DocumentRecord, formatOf, validName } from "./types";
import { documents } from "./store";
import { Reader } from "./Reader";
export function DocumentLibrary() {
  const [rows, setRows] = useState<DocumentRecord[]>([]),
    [folders, setFolders] = useState<string[]>([]),
    [folder, setFolder] = useState("All documents"),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reader, setReader] = useState<DocumentRecord | null>(null),
    [editing, setEditing] = useState<DocumentRecord | null>(null),
    [name, setName] = useState(""),
    [destination, setDestination] = useState("Unfiled"),
    [newFolder, setNewFolder] = useState(false),
    [deleting, setDeleting] = useState<DocumentRecord | null>(null);
  async function refresh() {
    try {
      setRows(await documents.list());
      setFolders(await documents.folders());
    } catch {
      setError(
        "Document storage could not be opened. Your existing workspace has not changed.",
      );
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "The operation could not be completed.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function importFile() {
    await act(async () => {
      const picked = await Picker.getDocumentAsync({
        multiple: false,
        copyToCacheDirectory: true,
        type: [
          "application/pdf",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "text/plain",
          "image/jpeg",
          "image/png",
        ],
      });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      if (!asset) return;
      const format = formatOf(asset.name);
      if (asset.size && asset.size > 10 * 1024 * 1024)
        throw new Error("Use a file no larger than 10 MB.");
      let bytes: string, size: number;
      if (Platform.OS === "web") {
        const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
        size = blob.size;
        bytes = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]!);
          reader.onerror = () => reject(new Error("File could not be read."));
          reader.readAsDataURL(blob);
        });
      } else {
        const file = new File(asset.uri);
        size = file.size;
        bytes = await file.base64();
      }
      if (size > 10 * 1024 * 1024)
        throw new Error("Use a file no larger than 10 MB.");
      if (!size) throw new Error("This file is empty.");
      const now = new Date().toISOString();
      await documents.import(
        {
          id: Crypto.randomUUID(),
          name: validName(asset.name),
          format,
          size,
          folder: folder === "All documents" ? "Unfiled" : folder,
          favorite: false,
          version: 1,
          createdAt: now,
          updatedAt: now,
          openedAt: null,
          deletedAt: null,
        },
        bytes,
      );
    });
  }
  const shown = rows
    .filter(
      (r) =>
        (filter === "Trash" ? !!r.deletedAt : !r.deletedAt) &&
        (filter !== "Recently opened" || !!r.openedAt) &&
        (folder === "All documents" || r.folder === folder) &&
        (filter !== "Favorites" || r.favorite) &&
        r.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
    )
    .sort((a, b) =>
      filter === "Recently opened"
        ? (b.openedAt ?? "").localeCompare(a.openedAt ?? "")
        : b.updatedAt.localeCompare(a.updatedAt),
    );
  return (
    <>
      <Heading
        eyebrow="READ AT YOUR OWN PACE"
        title="Your document library."
        description="Local originals, organized and ready to reopen."
        action={
          <Button
            title={busy ? "Working…" : "Import document"}
            icon="add"
            disabled={busy}
            onPress={() => {
              void importFile();
            }}
          />
        }
      />
      <Card>
        <Field
          label="Search document names"
          value={query}
          onChangeText={setQuery}
        />
        <Choice
          label="Collection"
          options={["All", "Favorites", "Recently opened", "Trash"]}
          value={filter}
          onChange={setFilter}
        />
        <Choice
          label="Folder"
          options={["All documents", "Unfiled", ...folders]}
          value={folder}
          onChange={setFolder}
        />
        <Button
          title="Create folder"
          subtle
          onPress={() => {
            setName("");
            setNewFolder(true);
          }}
        />
        <Label muted size={12}>
          PDF, DOCX, TXT, JPG and PNG · up to 10 MB. Files stay on this device;
          no upload is needed to read.
        </Label>
      </Card>
      {error && (
        <Card>
          <Label color="#B9404A">{error}</Label>
          <Button
            title="Refresh library"
            subtle
            onPress={() => {
              void refresh();
            }}
          />
        </Card>
      )}
      {!shown.length && (
        <Card>
          <Empty
            icon="folder-open-outline"
            title="Make room for a good read"
            description="Import a document. Your original bytes and reading position are stored separately from general notes."
          />
        </Card>
      )}
      {shown.map((record) => (
        <Card key={record.id}>
          <SectionTitle
            title={record.name}
            caption={`${record.format.toUpperCase()} · ${(record.size / 1024).toFixed(1)} KB · ${record.folder}`}
          />
          <Row style={{ flexWrap: "wrap" }}>
            <Button
              title={`Read ${record.name}`}
              icon="book-outline"
              disabled={busy}
              onPress={() => {
                void act(async () => {
                  await documents.update({
                    ...record,
                    openedAt: new Date().toISOString(),
                  });
                  setReader(record);
                });
              }}
            />
            <Button
              title={record.favorite ? "Unfavorite" : "Favorite"}
              subtle
              disabled={busy}
              onPress={() => {
                void act(() =>
                  documents.update({ ...record, favorite: !record.favorite }),
                );
              }}
            />
            <Button
              title="Rename or move"
              subtle
              onPress={() => {
                setEditing(record);
                setName(record.name);
                setDestination(record.folder);
              }}
            />
            {record.deletedAt ? (
              <Button
                title="Restore document"
                subtle
                disabled={busy}
                onPress={() => {
                  void act(() =>
                    documents.update({ ...record, deletedAt: null }),
                  );
                }}
              />
            ) : (
              <Button
                title="Move to trash"
                danger
                onPress={() => setDeleting(record)}
              />
            )}
          </Row>
          {record.openedAt && (
            <Label muted size={11}>
              Last opened {new Date(record.openedAt).toLocaleString()}
            </Label>
          )}
        </Card>
      ))}
      {reader && (
        <Reader
          key={reader.id}
          record={reader}
          onClose={() => {
            setReader(null);
            void refresh();
          }}
        />
      )}
      {editing && (
        <Dialog title="Document details" onClose={() => setEditing(null)}>
          <Field label="Document name" value={name} onChangeText={setName} />
          <Choice
            label="Move to folder"
            options={["Unfiled", ...folders]}
            value={destination}
            onChange={setDestination}
          />
          <Button
            title="Save document details"
            disabled={busy}
            onPress={() => {
              void act(async () => {
                await documents.update({
                  ...editing,
                  name: validName(name),
                  folder: destination,
                });
                setEditing(null);
              });
            }}
          />
        </Dialog>
      )}
      {newFolder && (
        <Dialog title="Create folder" onClose={() => setNewFolder(false)}>
          <Field label="Folder name" value={name} onChangeText={setName} />
          <Button
            title="Save folder"
            disabled={busy}
            onPress={() => {
              void act(async () => {
                const value = validName(name);
                if (["All documents", "Unfiled"].includes(value))
                  throw new Error("Choose another folder name.");
                await documents.addFolder(value);
                setNewFolder(false);
              });
            }}
          />
        </Dialog>
      )}
      {deleting && (
        <Dialog
          title="Move document to trash?"
          onClose={() => setDeleting(null)}
        >
          <Label>
            The original remains locally retained. Its stable document reference
            is preserved.
          </Label>
          <Button
            title="Confirm move to trash"
            danger
            disabled={busy}
            onPress={() => {
              void act(async () => {
                await documents.update({
                  ...deleting,
                  deletedAt: new Date().toISOString(),
                });
                setDeleting(null);
              });
            }}
          />
        </Dialog>
      )}
    </>
  );
}
