import { forwardRef, useRef, useState, type ComponentRef, type ComponentType } from "react";
import { Platform, Pressable, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { AlertCircle, ChevronDown, Eye, EyeOff, Search, X } from "lucide-react-native";
import { colors, fonts, radius, touch } from "@/theme";
import { Text } from "./Text";

type IconType = ComponentType<{ size?: number; color?: string }>;
export type TextInputRef = ComponentRef<typeof TextInput>;

export type TextFieldProps = TextInputProps & {
  label?: string;
  required?: boolean;
  helper?: string;
  error?: string | null;
  icon?: IconType;
  right?: React.ReactNode;
  prefix?: string;
};

/** Default / Focused / Error with helper text (p.04). */
export const TextField = forwardRef<TextInputRef, TextFieldProps>(function TextField(
  { label, required, helper, error, icon: Icon, right, prefix, style, onFocus, onBlur, multiline, editable = true, ...rest },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const border = error ? colors.dangerBorder : focused ? colors.primary500 : colors.borderStrong;
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="captionStrong" style={styles.label}>
          {label}
          {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
        </Text>
      ) : null}
      <View
        style={[
          styles.box,
          multiline && styles.multi,
          { borderColor: border, backgroundColor: error ? "#FFF7F7" : editable ? colors.surface : colors.greyBg },
          focused && !error && styles.focusRing,
        ]}
      >
        {Icon ? <Icon size={18} color={colors.muted} /> : null}
        {prefix ? (
          <Text variant="bodyStrong" color={colors.ink2}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          ref={ref}
          placeholderTextColor={colors.subtle}
          editable={editable}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, multiline && { textAlignVertical: "top", minHeight: 72 }, style]}
          accessibilityLabel={label}
          {...rest}
        />
        {right}
      </View>
      {error ? (
        <View style={styles.helperRow}>
          <AlertCircle size={13} color={colors.danger} />
          <Text variant="caption" color={colors.danger} style={{ flex: 1 }}>
            {error}
          </Text>
        </View>
      ) : helper ? (
        <Text variant="caption" style={styles.helper}>
          {helper}
        </Text>
      ) : null}
    </View>
  );
});

/** Password with show/hide. Autofill suggestions and saving are off (p.05 security). */
export const PasswordField = forwardRef<TextInputRef, Omit<TextFieldProps, "secureTextEntry" | "right">>(function PasswordField(props, ref) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      ref={ref}
      {...props}
      secureTextEntry={!shown}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="off"
      importantForAutofill="no"
      textContentType="none"
      spellCheck={false}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={shown ? "Hide password" : "Show password"}
          onPress={() => setShown((s) => !s)}
          hitSlop={12}
          style={styles.eye}
        >
          {shown ? <EyeOff size={18} color={colors.muted} /> : <Eye size={18} color={colors.muted} />}
        </Pressable>
      }
    />
  );
});

/** 6-box one-time code. One hidden input drives the boxes so Android SMS auto-fill (one-time-code) works. */
export function OtpInput({
  value,
  onChange,
  length = 6,
  error,
  testID,
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  error?: boolean;
  testID?: string;
}) {
  const input = useRef<TextInputRef>(null);
  const [focused, setFocused] = useState(false);
  return (
    <Pressable onPress={() => input.current?.focus()} style={styles.otpRow} accessibilityLabel="One-time password">
      {Array.from({ length }).map((_, i) => {
        const active = focused && i === Math.min(value.length, length - 1);
        return (
          <View
            key={i}
            style={[styles.otpBox, { borderColor: error ? colors.dangerBorder : active ? colors.primary500 : colors.borderStrong }, active && styles.focusRing]}
          >
            <Text style={styles.otpDigit}>{value[i] ?? ""}</Text>
          </View>
        );
      })}
      <TextInput
        testID={testID}
        ref={input}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, "").slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={length}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.otpHidden}
        caretHidden
      />
    </Pressable>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
  right,
  autoFocus,
  testID,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  right?: React.ReactNode;
  autoFocus?: boolean;
  testID?: string;
}) {
  return (
    <View style={[styles.box, styles.search]}>
      <Search size={18} color={colors.muted} />
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.subtle}
        style={styles.input}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        accessibilityLabel={placeholder}
      />
      {value ? (
        <Pressable accessibilityLabel="Clear search" onPress={() => onChangeText("")} hitSlop={12}>
          <X size={18} color={colors.muted} />
        </Pressable>
      ) : null}
      {right}
    </View>
  );
}

/** A field that looks like a dropdown and opens a picker (sheet) on tap. */
export function SelectField({
  label,
  value,
  placeholder = "Choose",
  onPress,
  required,
  error,
}: {
  label?: string;
  value?: string | null;
  placeholder?: string;
  onPress: () => void;
  required?: boolean;
  error?: string | null;
}) {
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="captionStrong" style={styles.label}>
          {label}
          {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={[styles.box, { borderColor: error ? colors.dangerBorder : colors.borderStrong }]}
      >
        <Text style={{ flex: 1 }} color={value ? colors.ink : colors.subtle} numberOfLines={1}>
          {value || placeholder}
        </Text>
        <ChevronDown size={18} color={colors.muted} />
      </Pressable>
      {error ? (
        <Text variant="caption" color={colors.danger} style={styles.helper}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { color: colors.ink2 },
  box: {
    minHeight: touch,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
  },
  multi: { alignItems: "flex-start", paddingVertical: 10 },
  // iOS only: toggling a shadow or elevation on a focused input's box makes Android move focus to
  // the next input, so the keyboard closes as soon as it opens. The green border marks focus there.
  focusRing: Platform.select({
    ios: { shadowColor: colors.primary500, shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
    default: {},
  }),
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.ink, paddingVertical: 10 },
  helperRow: { flexDirection: "row", gap: 4, alignItems: "center" },
  helper: { marginTop: 0 },
  eye: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  search: { borderColor: colors.border },
  otpRow: { flexDirection: "row", gap: 8 },
  otpBox: {
    flex: 1,
    aspectRatio: 0.9,
    maxWidth: 52,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  otpDigit: { fontFamily: fonts.bold, fontSize: 20, color: colors.ink },
  otpHidden: { position: "absolute", opacity: 0, width: 1, height: 1 },
});
