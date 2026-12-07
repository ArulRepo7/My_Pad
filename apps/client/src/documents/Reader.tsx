import React, { useEffect, useRef, useState } from "react";
import { Modal, View, Platform, useWindowDimensions } from "react-native";
import { Button, Field, Label, Row, useTheme } from "../ui";
import { documents } from "./store";
import { DocumentRecord, initialProgress, Progress } from "./types";
import { Surface, SurfaceHandle } from "./Surface";
export function Reader({
  record,
  onClose,
}: {
  record: DocumentRecord;
  onClose(): void;
}) {
  const compact = useWindowDimensions().width < 700;
  const [tools, setTools] = useState(false);
  const t = useTheme(),
    surface = useRef<SurfaceHandle>(null),
    data = useRef<{ bytes: string; progress: Progress } | null>(null),
    bridgeReady = useRef(false),
    position = useRef({ ...initialProgress });
  const [state, setState] = useState({
      page: 1,
      pages: 1,
      zoom: 1,
      rotation: 0,
      matches: 0,
      matchIndex: 0,
      searchable: false,
    }),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [jump, setJump] = useState("1"),
    [sensitive, setSensitive] = useState(false),
    [ready, setReady] = useState(false);
  const alive = useRef(true);
  const send = (message: object) => surface.current?.send(message);
  const load = () => {
    if (bridgeReady.current && data.current)
      send({ type: "load", format: record.format, ...data.current });
  };
  useEffect(() => {
    alive.current = true;
    Promise.all([documents.bytes(record.id), documents.progress(record.id)])
      .then(([bytes, progress]) => {
        if (!alive.current) return;
        data.current = { bytes, progress };
        position.current = progress;
        load();
      })
      .catch((e) => setError(e.message));
    return () => {
      alive.current = false;
    };
  }, [record.id]);
  async function close() {
    try {
      await documents.saveProgress(record.id, position.current);
      onClose();
    } catch {
      setError(
        "Reading position could not be saved. Retry closing after checking storage space.",
      );
    }
  }
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={() => {
        void close();
      }}
    >
      <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: 25 }}>
        <Row
          style={{
            paddingHorizontal: 16,
            justifyContent: "space-between",
            flexWrap: "wrap",
          }}
        >
          <View style={{ flex: 1 }}>
            <Label weight="600">{record.name}</Label>
            <Label muted size={11}>
              {record.format.toUpperCase()} · {(record.size / 1024).toFixed(1)}{" "}
              KB · original stored locally
            </Label>
          </View>
          {compact && (
            <Button
              title={tools ? "Hide tools" : "Reading tools"}
              subtle
              onPress={() => setTools((v) => !v)}
            />
          )}
          {Platform.OS === "web" && !compact && (
            <Button
              title="Fullscreen"
              subtle
              onPress={() => send({ type: "fullscreen" })}
            />
          )}
          <Button
            title="Close reader"
            subtle
            onPress={() => {
              void close();
            }}
          />
        </Row>
        <Row style={{ padding: 12, flexWrap: "wrap", gap: 7 }}>
          <Button
            title="Previous page"
            subtle
            disabled={!ready || state.page <= 1}
            onPress={() => send({ type: "page", page: state.page - 1 })}
          />
          <Label size={12}>
            {state.page} / {state.pages}
            {record.format !== "pdf" ? " · continuous view" : ""}
          </Label>
          <Button
            title="Next page"
            subtle
            disabled={!ready || state.page >= state.pages}
            onPress={() => send({ type: "page", page: state.page + 1 })}
          />
          {(!compact || tools) && (
            <>
              {record.format === "pdf" && (
                <>
                  <View style={{ width: 70 }}>
                    <Field
                      label="Page"
                      value={jump}
                      onChangeText={setJump}
                      keyboardType="number-pad"
                    />
                  </View>
                  <Button
                    title="Go to page"
                    subtle
                    onPress={() => {
                      const page = Number(jump);
                      if (
                        Number.isInteger(page) &&
                        page >= 1 &&
                        page <= state.pages
                      )
                        send({ type: "page", page });
                      else
                        setError("Enter a page number within this document.");
                    }}
                  />
                </>
              )}
              <Button
                title="Zoom out"
                subtle
                disabled={!ready}
                onPress={() => send({ type: "zoom", zoom: state.zoom - 0.25 })}
              />
              <Label size={12}>{Math.round(state.zoom * 100)}%</Label>
              <Button
                title="Zoom in"
                subtle
                disabled={!ready}
                onPress={() => send({ type: "zoom", zoom: state.zoom + 0.25 })}
              />
              <Button
                title="Fit width"
                subtle
                disabled={!ready}
                onPress={() => send({ type: "fit", mode: "width" })}
              />
              <Button
                title="Fit page"
                subtle
                disabled={!ready}
                onPress={() => send({ type: "fit", mode: "page" })}
              />
              {["pdf", "jpg", "png"].includes(record.format) && (
                <Button
                  title="Rotate"
                  subtle
                  disabled={!ready}
                  onPress={() => send({ type: "rotate" })}
                />
              )}
            </>
          )}
        </Row>
        {state.searchable && (!compact || tools) && (
          <Row
            style={{
              paddingHorizontal: 12,
              paddingBottom: 10,
              flexWrap: "wrap",
            }}
          >
            <View style={{ flex: 1, minWidth: 140 }}>
              <Field
                label="Find in document"
                value={query}
                maxLength={200}
                onChangeText={setQuery}
              />
            </View>
            <Button
              title={sensitive ? "Case: exact" : "Case: ignore"}
              subtle
              onPress={() => setSensitive((v) => !v)}
            />
            <Button
              title="Find"
              disabled={!ready}
              onPress={() => send({ type: "search", query, sensitive })}
            />
            <Label size={12}>
              {state.matchIndex} / {state.matches} matches
            </Label>
            <Button
              title="Previous match"
              subtle
              disabled={!state.matches}
              onPress={() => send({ type: "match", delta: -1 })}
            />
            <Button
              title="Next match"
              subtle
              disabled={!state.matches}
              onPress={() => send({ type: "match", delta: 1 })}
            />
            <Button
              title="Clear search"
              subtle
              onPress={() => {
                setQuery("");
                send({ type: "search", query: "", sensitive });
              }}
            />
          </Row>
        )}
        {error ? (
          <Row style={{ padding: 10 }}>
            <Label color={t.danger} style={{ flex: 1 }}>
              {error}
            </Label>
            <Button
              title="Dismiss message"
              subtle
              onPress={() => setError("")}
            />
          </Row>
        ) : (
          !ready && (
            <Label muted style={{ padding: 12 }}>
              Opening locally…
            </Label>
          )
        )}
        <View style={{ flex: 1 }}>
          <Surface
            ref={surface}
            onMessage={(message) => {
              if (!alive.current) return;
              if (message.type === "ready") {
                bridgeReady.current = true;
                load();
              }
              if (message.type === "error") {
                setError(message.message);
                setReady(false);
              }
              if (message.type === "state") {
                setReady(true);
                setState(message);
                setJump(String(message.page));
                const changed = position.current.page !== message.page;
                position.current = {
                  ...position.current,
                  page: message.page,
                  zoom: message.zoom,
                  rotation: message.rotation,
                  ...(changed ? { scroll: 0 } : {}),
                };
              }
              if (message.type === "progress") {
                position.current = {
                  page: message.page,
                  zoom: message.zoom,
                  rotation: message.rotation,
                  scroll: message.scroll,
                };
                void documents
                  .saveProgress(record.id, position.current)
                  .catch(() =>
                    setError("Reading position could not be saved."),
                  );
              }
            }}
          />
        </View>
        <Label muted size={11} style={{ padding: 8 }}>
          Text formats support selection and the system Copy menu. Images have
          no selectable text. DOCX uses reflowed layout.
        </Label>
      </View>
    </Modal>
  );
}
