import { Text as RNText, type TextProps } from "react-native";
import { type, type TypeVariant } from "@/theme";

export type AppTextProps = TextProps & { variant?: TypeVariant; color?: string; center?: boolean };

/** All app text goes through this so fonts and sizes stay on the type scale. */
export function Text({ variant = "body", color, center, style, ...rest }: AppTextProps) {
  return <RNText {...rest} style={[type[variant], color ? { color } : null, center ? { textAlign: "center" } : null, style]} />;
}
