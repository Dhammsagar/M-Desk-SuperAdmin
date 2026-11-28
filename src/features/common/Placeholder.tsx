import { Construction } from "lucide-react-native";
import { AppBar, EmptyState, Screen } from "@/components";

/** Route placeholder used while a screen group is being built, so every link already works. */
export function Placeholder({ title, ids }: { title: string; ids: string }) {
  return (
    <Screen>
      <AppBar title={title} back />
      <EmptyState icon={Construction} tone="grey" title={title} message={`Screens ${ids} arrive in a later build step.`} />
    </Screen>
  );
}
