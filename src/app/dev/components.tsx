import { Redirect } from "expo-router";
import ComponentsScreen from "@/features/dev/ComponentsScreen";

/** Hidden developer screen: mdeskadmin://dev/components. Development builds only. */
export default function DevComponents() {
  if (!__DEV__) return <Redirect href="/" />;
  return <ComponentsScreen />;
}
