import React, { createContext, useContext } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  useColorScheme,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useWorkspace } from "./store";

const light = {
  brand: "#440844",
  bg: "#F6F7F9",
  surface: "#FFFFFF",
  text: "#202936",
  muted: "#748091",
  line: "#E7EBF0",
  accent: "#427968",
  tint: "#EAF3EE",
  danger: "#B9404A",
  blue: "#4A6EAD",
  amber: "#A56B2E",
};
const dark: typeof light = {
  brand: "#E2BEF7",
  bg: "#121B22",
  surface: "#1B2731",
  text: "#EDF3F5",
  muted: "#A1B0BD",
  line: "#30404D",
  accent: "#8BC6AE",
  tint: "#233D35",
  danger: "#FF9299",
  blue: "#9EBFF5",
  amber: "#E2B37C",
};
export const ThemeContext = createContext(light);
export function useTheme() {
  return useContext(ThemeContext);
}
export function Theme({ children }: React.PropsWithChildren) {
  const setting = useWorkspace((s) => s.snapshot.settings.theme),
    system = useColorScheme();
  return (
    <ThemeContext.Provider
      value={
        setting === "dark" || (setting === "system" && system === "dark")
          ? dark
          : light
      }
    >
      {children}
    </ThemeContext.Provider>
  );
}
export type IconName = React.ComponentProps<typeof Ionicons>["name"];
export function Icon({
  name,
  color,
  size = 20,
}: {
  name: IconName;
  color?: string;
  size?: number;
}) {
  const t = useTheme();
  return <Ionicons name={name} size={size} color={color ?? t.muted} />;
}
export function Label({
  children,
  muted,
  size = 14,
  weight = "400",
  color,
  style,
}: React.PropsWithChildren<{
  muted?: boolean;
  size?: number;
  weight?: "400" | "500" | "600" | "700" | "800";
  color?: string;
  style?: object;
}>) {
  const t = useTheme();
  return (
    <Text
      style={[
        {
          color: color ?? (muted ? t.muted : t.text),
          fontSize: size,
          fontWeight: weight,
          lineHeight: size * 1.5,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Button({
  title,
  onPress,
  icon,
  subtle,
  danger,
  disabled,
}: {
  title: string;
  onPress(): void;
  icon?: IconName;
  subtle?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  const t = useTheme(),
    color = danger ? t.danger : subtle ? t.accent : "#FFFFFF";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        paddingHorizontal: 16,
        paddingVertical: 11,
        minHeight: 44,
        borderRadius: 10,
        backgroundColor: subtle || danger ? t.tint : t.accent,
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}
    >
      {icon && <Icon name={icon} color={color} size={17} />}
      <Label size={13} weight="600" color={color}>
        {title}
      </Label>
    </Pressable>
  );
}
export function IconButton({
  name,
  label,
  onPress,
  color,
}: {
  name: IconName;
  label: string;
  onPress(): void;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        padding: 10,
        minWidth: 44,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.5 : 1,
      })}
    >
      <Icon name={name} color={color} size={19} />
    </Pressable>
  );
}
export function Card({
  children,
  style,
}: React.PropsWithChildren<{ style?: object }>) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: t.surface,
          borderWidth: 1,
          borderColor: t.line,
          borderRadius: 16,
          padding: 22,
          gap: 16,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function Row({
  children,
  style,
}: React.PropsWithChildren<{ style?: object }>) {
  return (
    <View
      style={[{ flexDirection: "row", alignItems: "center", gap: 12 }, style]}
    >
      {children}
    </View>
  );
}
export function Pill({
  children,
  color,
}: React.PropsWithChildren<{ color?: string }>) {
  const t = useTheme();
  return (
    <View
      style={{
        alignSelf: "flex-start",
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 6,
        backgroundColor: t.tint,
      }}
    >
      <Label size={11} weight="600" color={color ?? t.accent}>
        {children}
      </Label>
    </View>
  );
}
export function SectionTitle({
  title,
  caption,
  action,
}: {
  title: string;
  caption?: string;
  action?: React.ReactNode;
}) {
  return (
    <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
      <View style={{ flex: 1 }}>
        <Label size={18} weight="600">
          {title}
        </Label>
        {caption && (
          <Label muted size={12}>
            {caption}
          </Label>
        )}
      </View>
      {action}
    </Row>
  );
}
export function Empty({
  icon,
  title,
  description,
  action,
}: {
  icon: IconName;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <View style={{ paddingVertical: 30, alignItems: "center", gap: 9 }}>
      <View style={{ backgroundColor: t.tint, padding: 16, borderRadius: 18 }}>
        <Icon name={icon} color={t.accent} size={25} />
      </View>
      <Label weight="600">{title}</Label>
      <Label muted size={13} style={{ textAlign: "center", maxWidth: 350 }}>
        {description}
      </Label>
      {action}
    </View>
  );
}
export function Field({
  label,
  error,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Label size={12} weight="600">
        {label}
      </Label>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={t.muted}
        {...props}
        style={[
          {
            borderWidth: 1,
            borderColor: error ? t.danger : t.line,
            color: t.text,
            backgroundColor: t.bg,
            borderRadius: 9,
            padding: 12,
            fontSize: 14,
            minHeight: 46,
            textAlignVertical: props.multiline ? "top" : "center",
          },
          props.style,
        ]}
      />
      {error && (
        <Label size={12} color={t.danger}>
          {error}
        </Label>
      )}
    </View>
  );
}
export function Choice({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange(value: string): void;
}) {
  const t = useTheme();
  return (
    <View style={{ gap: 7 }}>
      <Label size={12} weight="600">
        {label}
      </Label>
      <Row style={{ flexWrap: "wrap", gap: 7 }}>
        {options.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: option === value }}
            aria-pressed={option === value}
            onPress={() => onChange(option)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 10,
              minHeight: 40,
              borderRadius: 8,
              backgroundColor: option === value ? t.tint : t.bg,
              borderWidth: 1,
              borderColor: option === value ? t.accent : t.line,
            }}
          >
            <Label size={12} color={option === value ? t.accent : t.muted}>
              {option}
            </Label>
          </Pressable>
        ))}
      </Row>
    </View>
  );
}
export function Dialog({
  title,
  children,
  onClose,
  wide,
}: React.PropsWithChildren<{
  title: string;
  onClose(): void;
  wide?: boolean;
}>) {
  const t = useTheme();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          padding: 18,
          backgroundColor: "#10221E66",
        }}
      >
        <View
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: wide ? 800 : 560,
            maxHeight: "92%",
            backgroundColor: t.surface,
            borderRadius: 20,
            overflow: "hidden",
          }}
        >
          <Row
            style={{
              justifyContent: "space-between",
              paddingLeft: 24,
              paddingRight: 10,
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: t.line,
            }}
          >
            <Label size={18} weight="600">
              {title}
            </Label>
            <IconButton name="close" label="Close dialog" onPress={onClose} />
          </Row>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 24, gap: 18 }}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
export function Loading() {
  const t = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: t.bg,
        justifyContent: "center",
        alignItems: "center",
        gap: 14,
      }}
    >
      <ActivityIndicator color={t.accent} />
      <Label muted>Opening your workspace…</Label>
    </View>
  );
}
export const layout = StyleSheet.create({
  stack: { gap: 22 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 20 },
  grow: { flex: 1, minWidth: 260 },
});
