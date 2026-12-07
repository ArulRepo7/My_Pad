import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, Platform, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { AIConfig, transcribeAudio } from "../ai/client";
import { makeVoiceDraft, VoiceIntent } from "../ai/voiceDraft";
import { useWorkspace } from "../store";
import { UI } from "../workspace";
import {
  Button,
  Card,
  Choice,
  Dialog,
  Field,
  Icon,
  Label,
  Pill,
  Row,
  SectionTitle,
  useTheme,
} from "../ui";

const MAX_RECORDING_MS = 60_000;

export function VoicePanel({ config }: { config: AIConfig }) {
  const focused = useIsFocused(),
    focusedRef = useRef(focused),
    preparationVersion = useRef(0);
  focusedRef.current = focused;
  const t = useTheme(),
    ui = useContext(UI),
    currency = useWorkspace((s) => s.snapshot.settings.currency);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false),
    [elapsed, setElapsed] = useState(0),
    [uri, setUri] = useState<string | null>(null);
  const [busy, setBusy] = useState<
    "preparing" | "stopping" | "transcribing" | null
  >(null);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [text, setText] = useState("");
  const [intent, setIntent] = useState<VoiceIntent>("note"),
    [consent, setConsent] = useState(false);
  const mounted = useRef(true),
    active = useRef(false),
    stopLock = useRef(false),
    startedAt = useRef(0);
  const request = useRef<AbortController | null>(null),
    requestVersion = useRef(0);

  const stop = useCallback(async () => {
    if (!active.current || stopLock.current) return;
    stopLock.current = true;
    if (mounted.current) setBusy("stopping");
    try {
      await recorder.stop();
      active.current = false;
      if (mounted.current) {
        setRecording(false);
        setUri(recorder.uri);
        setNotice(
          recorder.uri
            ? "Recording ready on this device. Nothing has been uploaded."
            : "The recording was empty. Please try again.",
        );
      }
    } catch (e) {
      if (mounted.current)
        setError(
          e instanceof Error ? e.message : "Could not finish recording.",
        );
    } finally {
      active.current = false;
      stopLock.current = false;
      if (mounted.current) {
        setRecording(false);
        setBusy(null);
      }
      void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    }
  }, [recorder]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      preparationVersion.current++;
      requestVersion.current++;
      request.current?.abort();
      if (active.current)
        void Promise.resolve()
          .then(() => recorder.stop())
          .catch(() => undefined);
      active.current = false;
      void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    };
  }, [recorder]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        preparationVersion.current++;
        if (active.current) void stop();
      }
    });
    return () => subscription.remove();
  }, [stop]);

  useEffect(() => {
    if (!focused) {
      preparationVersion.current++;
      if (active.current) void stop();
      if (request.current) {
        requestVersion.current++;
        request.current.abort();
        request.current = null;
        setBusy((current) => (current === "transcribing" ? null : current));
      }
    }
  }, [focused, stop]);

  useEffect(() => {
    requestVersion.current++;
    request.current?.abort();
    request.current = null;
    setBusy((current) => (current === "transcribing" ? null : current));
    setConsent(false);
  }, [config.baseUrl, config.provider, config.token]);

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => {
      const duration = Math.min(
        MAX_RECORDING_MS,
        Date.now() - startedAt.current,
      );
      setElapsed(duration);
      if (duration >= MAX_RECORDING_MS) void stop();
    }, 250);
    return () => clearInterval(timer);
  }, [recording, stop]);

  async function start() {
    if (busy || active.current) return;
    const version = ++preparationVersion.current;
    const canContinue = () =>
      mounted.current &&
      version === preparationVersion.current &&
      focusedRef.current &&
      AppState.currentState === "active";
    setBusy("preparing");
    setError("");
    setNotice("");
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!canContinue()) return;
      if (!permission.granted)
        throw new Error(
          "Microphone permission was denied. Allow it in device/browser settings or enter text below.",
        );
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
      });
      if (!canContinue()) return;
      await recorder.prepareToRecordAsync();
      if (!canContinue()) {
        await recorder.stop().catch(() => undefined);
        return;
      }
      recorder.record();
      active.current = true;
      startedAt.current = Date.now();
      setElapsed(0);
      setUri(null);
      setRecording(true);
    } catch (e) {
      if (mounted.current)
        setError(
          e instanceof Error
            ? e.message
            : "Recording is unavailable. You can enter text below instead.",
        );
      void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    } finally {
      if (!active.current)
        void setAudioModeAsync({ allowsRecording: false }).catch(
          () => undefined,
        );
      if (mounted.current) {
        setBusy(null);
        if (version !== preparationVersion.current)
          setNotice(
            "Recording was cancelled when the screen lost focus. Start again when ready.",
          );
      }
    }
  }

  async function transcribe() {
    setConsent(false);
    if (!uri || busy || recording) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const version = ++requestVersion.current;
    setBusy("transcribing");
    setError("");
    setNotice("");
    try {
      const result = await transcribeAudio(
        config,
        uri,
        controller.signal,
        Platform.OS === "web"
          ? { name: "voice.webm", mimeType: "audio/webm" }
          : { name: "voice.m4a", mimeType: "audio/mp4" },
      );
      if (mounted.current && version === requestVersion.current) {
        setText(result.text);
        setNotice(
          "Transcription ready. Correct the text, then create a draft for review.",
        );
      }
    } catch (e) {
      if (
        mounted.current &&
        version === requestVersion.current &&
        !controller.signal.aborted
      )
        setError(
          e instanceof Error
            ? e.message
            : "Transcription failed. Your recording is still on this device.",
        );
    } finally {
      if (mounted.current && version === requestVersion.current) {
        setBusy(null);
        request.current = null;
      }
    }
  }

  function cancel() {
    requestVersion.current++;
    request.current?.abort();
    request.current = null;
    setBusy(null);
    setNotice("Transcription cancelled. The recording remains on this device.");
  }
  function draft() {
    try {
      const result = makeVoiceDraft(text, intent, currency);
      ui.edit({ kind: result.kind, draft: result.draft });
      setNotice(
        result.warnings.length
          ? result.warnings.join(" ")
          : "Review the draft before saving.",
      );
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to prepare a draft.");
    }
  }

  return (
    <>
      <Card>
        <SectionTitle
          title="Speak, then make it yours"
          caption="Record up to one minute. Every result stays a draft until you save it."
        />
        <Row style={{ flexWrap: "wrap", justifyContent: "space-between" }}>
          <Row>
            <Icon
              name={recording ? "mic" : "mic-outline"}
              color={recording ? t.danger : t.accent}
              size={30}
            />
            <View>
              <Label weight="600">
                {recording
                  ? "Recording on this device"
                  : uri
                    ? "Recording ready"
                    : "Ready when you are"}
              </Label>
              <Label muted size={12}>
                {Math.floor(elapsed / 1000)} / 60 seconds
              </Label>
            </View>
          </Row>
          <Pill>
            {config.provider === "openai"
              ? "OpenAI transcription"
              : "Local Whisper transcription"}
          </Pill>
        </Row>
        <Row style={{ flexWrap: "wrap" }}>
          {recording ? (
            <Button
              title={busy === "stopping" ? "Stopping…" : "Stop recording"}
              icon="stop-circle-outline"
              danger
              disabled={busy === "stopping"}
              onPress={() => {
                void stop();
              }}
            />
          ) : (
            <Button
              title={
                busy === "preparing"
                  ? "Preparing…"
                  : uri
                    ? "Record again"
                    : "Start recording"
              }
              icon="mic-outline"
              disabled={!!busy}
              onPress={() => {
                void start();
              }}
            />
          )}
          {busy === "transcribing" ? (
            <Button title="Cancel transcription" subtle onPress={cancel} />
          ) : (
            <Button
              title="Transcribe recording"
              icon="sparkles-outline"
              subtle
              disabled={!uri || !!busy || recording}
              onPress={() => setConsent(true)}
            />
          )}
        </Row>
        <Label muted size={12}>
          The microphone is used only after you start recording. Ollama mode
          uses a separately configured local Whisper speech model. Browser
          recording requires localhost or HTTPS.
        </Label>
        {busy === "transcribing" && (
          <Label color={t.accent}>Transcribing… this can take a moment.</Label>
        )}
        {error && <Label color={t.danger}>{error}</Label>}
        {notice && (
          <Label muted size={13}>
            {notice}
          </Label>
        )}
      </Card>
      <Card>
        <SectionTitle
          title="Review your words"
          caption="You can also enter text here without recording or contacting a provider."
        />
        <Field
          label="Voice transcript"
          value={text}
          onChangeText={setText}
          multiline
          style={{ minHeight: 145 }}
          placeholder="For example: Paid 120 rupees for lunch today"
          editable={busy !== "transcribing"}
        />
        <Choice
          label="Create a draft as"
          options={["note", "task", "expense", "income"]}
          value={intent}
          onChange={(value) => setIntent(value as VoiceIntent)}
        />
        <Label muted size={12}>
          Amounts and dates are suggestions. Review all fields in the editor
          before saving; unsupported or ambiguous amounts stay blank.
        </Label>
        <Button
          title="Review draft"
          icon="create-outline"
          disabled={!text.trim() || !!busy || recording}
          onPress={draft}
        />
      </Card>
      {consent && (
        <Dialog
          title="Transcribe this recording?"
          onClose={() => setConsent(false)}
        >
          <Label>
            The audio will be sent to your configured AI service at{" "}
            {config.baseUrl}.
          </Label>
          <Label>
            {config.provider === "openai"
              ? "That service will forward the recording to OpenAI for transcription. It may contain private speech."
              : "The service will transcribe it with its local Whisper model. Audio is not forwarded to OpenAI by this option."}
          </Label>
          <Label muted size={12}>
            Only this recording is sent. No saved notes, tasks, or transactions
            are included.
          </Label>
          <Row style={{ flexWrap: "wrap" }}>
            <Button title="Cancel" subtle onPress={() => setConsent(false)} />
            <Button
              title="Send audio & transcribe"
              onPress={() => {
                void transcribe();
              }}
            />
          </Row>
        </Dialog>
      )}
    </>
  );
}
