import { DocumentLibrary } from "./documents/Library";
import { UI, useData } from "./workspace";
import { SettingsDialog } from "./features/settings";
import { SearchDialog } from "./features/search";
import { MorePage } from "./features/more";
import { AIPage } from "./features/ai";
import { FinancePage } from "./features/finance";
import { CalendarPage } from "./features/calendar";
import { TasksPage } from "./features/tasks";
import { NotesPage } from "./features/notes";
import { Dashboard } from "./features/dashboard";
import React, { createContext, useContext, useEffect, useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  NavigationContainer,
  useNavigation,
  useRoute,
} from "@react-navigation/native";
import {
  BottomTabBarProps,
  createBottomTabNavigator,
} from "@react-navigation/bottom-tabs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
  visible,
} from "./domain/models";
import { money, totals } from "./domain/money";
import { useWorkspace } from "./store";
import { Editor, EditorRequest } from "./editors";
import { registerOfflineShell } from "./offline";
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
  Loading,
  Pill,
  Row,
  SectionTitle,
  Theme,
  useTheme,
} from "./ui";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1 } },
});
const Tabs = createBottomTabNavigator();
const destinations: { name: string; label: string; icon: IconName }[] = [
  { name: "Home", label: "My overview", icon: "grid-outline" },
  { name: "Notes", label: "Notes", icon: "document-text-outline" },
  { name: "Tasks", label: "Tasks", icon: "checkbox-outline" },
  { name: "Calendar", label: "Calendar", icon: "calendar-outline" },
  { name: "Finance", label: "Finance", icon: "wallet-outline" },
  { name: "AI", label: "AI assistant", icon: "sparkles-outline" },
  { name: "Documents", label: "Documents", icon: "library-outline" },
  {
    name: "More",
    label: "Workspace",
    icon: "ellipsis-horizontal-circle-outline",
  },
];

function useOnline() {
  const [online, setOnline] = useState(
    Platform.OS === "web"
      ? typeof navigator !== "undefined" && navigator.onLine
      : true,
  );
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
function Logo() {
  const t = useTheme();
  return (
    <Row>
      <Image
        source={require("../assets/brand/logo.png")}
        accessible={false}
        style={{
          width: 42,
          height: 42,
        }}
      />
      <Label size={23} weight="700" color={t.brand}>
        MyPad
      </Label>
    </Row>
  );
}
function Nav({ state, navigation }: BottomTabBarProps) {
  const t = useTheme(),
    wide = useWindowDimensions().width >= 1000,
    ui = useContext(UI);
  const isActive = (name: string) =>
    state.routes[state.index]?.name === name ||
    (!wide &&
      name === "More" &&
      ["AI", "Documents"].includes(state.routes[state.index]?.name ?? ""));
  return (
    <View
      style={
        wide
          ? {
              width: 226,
              backgroundColor: t.surface,
              borderRightWidth: 1,
              borderRightColor: t.line,
              padding: 24,
              gap: 30,
            }
          : {
              backgroundColor: t.surface,
              borderTopWidth: 1,
              borderTopColor: t.line,
              flexDirection: "row",
              paddingVertical: 7,
            }
      }
    >
      {wide && (
        <>
          <Logo />
          <View style={{ gap: 6 }}>
            <Label muted size={10} weight="700" style={{ letterSpacing: 1.5 }}>
              YOUR WORKSPACE
            </Label>
          </View>
        </>
      )}
      <View
        style={wide ? { gap: 7, flex: 1 } : { flexDirection: "row", flex: 1 }}
      >
        {destinations
          .filter((d) => wide || !["AI", "Documents"].includes(d.name))
          .map((d) => (
            <Pressable
              key={d.name}
              accessibilityRole="tab"
              accessibilityLabel={d.label}
              accessibilityState={{ selected: isActive(d.name) }}
              aria-selected={isActive(d.name)}
              onPress={() => navigation.navigate(d.name)}
              style={({ pressed }) =>
                wide
                  ? {
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 13,
                      padding: 12,
                      borderRadius: 9,
                      backgroundColor: isActive(d.name)
                        ? t.tint
                        : "transparent",
                      opacity: pressed ? 0.6 : 1,
                    }
                  : {
                      flex: 1,
                      gap: 3,
                      alignItems: "center",
                      paddingVertical: 7,
                      backgroundColor: isActive(d.name)
                        ? t.tint
                        : "transparent",
                      borderRadius: 9,
                    }
              }
            >
              <Icon
                name={d.icon}
                color={isActive(d.name) ? t.accent : t.muted}
                size={wide ? 20 : 22}
              />
              <Label
                size={wide ? 13 : 10}
                weight={isActive(d.name) ? "600" : "400"}
                color={isActive(d.name) ? t.accent : t.muted}
              >
                {wide ? d.label : d.name}
              </Label>
            </Pressable>
          ))}
      </View>
      {wide && (
        <>
          <Card style={{ padding: 16, backgroundColor: t.bg, gap: 9 }}>
            <Icon name="shield-checkmark-outline" color={t.accent} />
            <Label size={12} weight="600">
              Your space. Your data.
            </Label>
            <Label muted size={11}>
              Everything saves on this device. Make yourself at home.
            </Label>
            <Pill>Local workspace</Pill>
          </Card>
          <Pressable accessibilityRole="button" onPress={ui.settings}>
            <Row>
              <Icon name="settings-outline" />
              <Label muted size={13}>
                Settings & preferences
              </Label>
            </Row>
          </Pressable>
        </>
      )}
    </View>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <Theme>
          <Workspace />
        </Theme>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
function Workspace() {
  const wide = useWindowDimensions().width >= 1000;
  const t = useTheme(),
    ready = useWorkspace((s) => s.ready),
    load = useWorkspace((s) => s.load),
    error = useWorkspace((s) => s.error),
    clearError = useWorkspace((s) => s.clearError),
    saving = useWorkspace((s) => s.saving);
  const [editor, setEditor] = useState<EditorRequest | null>(null),
    [search, setSearch] = useState(false),
    [settings, setSettings] = useState(false),
    [deleting, setDeleting] = useState<Entity | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  useEffect(() => {
    void load();
    registerOfflineShell();
    if (Platform.OS !== "web") return;
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);
  if (!ready && !error) return <Loading />;
  if (!ready)
    return (
      <SafeAreaView
        style={{
          flex: 1,
          justifyContent: "center",
          padding: 30,
          backgroundColor: t.bg,
        }}
      >
        <Label>{error}</Label>
        <Button
          title="Retry opening storage"
          onPress={() => {
            void load();
          }}
        />
      </SafeAreaView>
    );
  return (
    <UI.Provider
      value={{
        edit: setEditor,
        search: () => setSearch(true),
        settings: () => setSettings(true),
        remove: setDeleting,
      }}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
        <StatusBar
          barStyle={t.bg === "#F6F7F9" ? "dark-content" : "light-content"}
        />
        <NavigationContainer>
          <Tabs.Navigator
            tabBar={(props: BottomTabBarProps) => <Nav {...props} />}
            screenOptions={{
              headerShown: false,
              sceneStyle: { backgroundColor: t.bg },
              tabBarPosition: wide ? "left" : "bottom",
              animation: "none",
            }}
          >
            {destinations.map((d) => (
              <Tabs.Screen key={d.name} name={d.name} component={Page} />
            ))}
          </Tabs.Navigator>
        </NavigationContainer>
        {error && (
          <View
            accessibilityRole="alert"
            style={{
              position: "absolute",
              bottom: 90,
              left: 24,
              right: 24,
              backgroundColor: t.surface,
              padding: 15,
              borderWidth: 1,
              borderColor: t.danger,
              borderRadius: 12,
            }}
          >
            <Row>
              <View style={{ flex: 1 }}>
                <Label color={t.danger} size={13}>
                  {error}
                </Label>
              </View>
              <IconButton
                name="close"
                label="Dismiss error"
                onPress={clearError}
              />
            </Row>
          </View>
        )}
        {editor && (
          <Editor
            key={editor.record?.id ?? `${editor.kind}-${editor.date ?? ""}`}
            request={editor}
            onClose={() => setEditor(null)}
          />
        )}
        {search && (
          <SearchDialog
            onClose={() => setSearch(false)}
            onOpen={(record) => {
              setSearch(false);
              setEditor({ kind: record.kind, record });
            }}
          />
        )}
        {settings && <SettingsDialog onClose={() => setSettings(false)} />}
        {deleting && (
          <Dialog
            title="Delete this item?"
            onClose={() => {
              if (!deletingBusy) setDeleting(null);
            }}
          >
            <Label>
              “{deleting.title}” will be removed from your workspace. This
              action cannot be undone in the app.
            </Label>
            <Row>
              <Button
                title="Keep item"
                subtle
                disabled={deletingBusy}
                onPress={() => setDeleting(null)}
              />
              <Button
                title={deletingBusy ? "Deleting…" : "Delete item"}
                danger
                disabled={deletingBusy}
                onPress={() => {
                  setDeletingBusy(true);
                  void useWorkspace
                    .getState()
                    .remove(deleting)
                    .then(() => setDeleting(null))
                    .catch(() => undefined)
                    .finally(() => setDeletingBusy(false));
                }}
              />
            </Row>
          </Dialog>
        )}
      </SafeAreaView>
    </UI.Provider>
  );
}
function Page() {
  const route = useRoute(),
    t = useTheme(),
    wide = useWindowDimensions().width >= 1000,
    ui = useContext(UI),
    online = useOnline();
  const saving = useWorkspace((s) => s.saving),
    { settings } = useData();
  return (
    <View style={{ flex: 1 }}>
      <Row
        style={{
          paddingHorizontal: wide ? 36 : 20,
          paddingVertical: 16,
          backgroundColor: t.surface,
          borderBottomWidth: 1,
          borderBottomColor: t.line,
          justifyContent: "space-between",
        }}
      >
        {wide ? (
          <Row>
            <Label muted size={12}>
              Workspace
            </Label>
            <Icon name="chevron-forward" size={12} />
            <Label size={12}>
              {route.name === "Home" ? "Overview" : route.name}
            </Label>
          </Row>
        ) : (
          <Logo />
        )}
        <Row style={{ gap: wide ? 18 : 4 }}>
          <Row style={{ gap: 6 }}>
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 9,
                backgroundColor: t.accent,
              }}
            />
            <Label muted size={11}>
              {saving
                ? "Saving…"
                : online
                  ? "Saved locally"
                  : "Offline · saved locally"}
            </Label>
          </Row>
          <IconButton
            name="search-outline"
            label="Search workspace"
            onPress={ui.search}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            onPress={ui.settings}
            style={{
              backgroundColor: t.tint,
              borderRadius: 30,
              width: 34,
              height: 34,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Label color={t.accent} weight="600">
              {(settings.name || "M").slice(0, 1).toUpperCase()}
            </Label>
          </Pressable>
        </Row>
      </Row>
      <ScrollView
        contentContainerStyle={{
          padding: wide ? 36 : 20,
          paddingBottom: 50,
          alignSelf: "center",
          width: "100%",
          maxWidth: 1440,
          gap: settings.compact ? 16 : 26,
        }}
      >
        {route.name === "Home" ? (
          <Dashboard />
        ) : route.name === "Notes" ? (
          <NotesPage />
        ) : route.name === "Tasks" ? (
          <TasksPage />
        ) : route.name === "Calendar" ? (
          <CalendarPage />
        ) : route.name === "Finance" ? (
          <FinancePage />
        ) : route.name === "Documents" ? (
          <DocumentLibrary />
        ) : route.name === "AI" ? (
          <AIPage />
        ) : (
          <MorePage />
        )}
      </ScrollView>
    </View>
  );
}
