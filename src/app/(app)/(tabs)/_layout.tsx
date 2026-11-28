import { Tabs } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BarChart3, House, LayoutGrid, ShieldAlert, Users } from "lucide-react-native";
import { useAlertBadge } from "@/hooks/useAlertBadge";
import { colors, fonts } from "@/theme";

type IconType = typeof House;

function TabIcon({ Icon, focused }: { Icon: IconType; focused: boolean }) {
  return (
    <View
      style={{
        width: 52,
        height: 30,
        borderRadius: 15,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: focused ? colors.primary50 : "transparent",
      }}
    >
      <Icon size={21} color={focused ? colors.primary900 : colors.muted} strokeWidth={focused ? 2.3 : 1.9} />
    </View>
  );
}

/** Home · Reports (Command Centre) · Alerts · Users · More (p.03, p.10). */
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const badge = useAlertBadge();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary900,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11 },
        tabBarStyle: {
          height: 62 + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarBadgeStyle: { backgroundColor: colors.critical, fontFamily: fonts.bold, fontSize: 10 },
      }}
    >
      <Tabs.Screen name="home" options={{ title: "Home", tabBarIcon: ({ focused }) => <TabIcon Icon={House} focused={focused} /> }} />
      <Tabs.Screen name="reports" options={{ title: "Reports", tabBarIcon: ({ focused }) => <TabIcon Icon={BarChart3} focused={focused} /> }} />
      <Tabs.Screen
        name="alerts"
        options={{
          title: "Alerts",
          tabBarIcon: ({ focused }) => <TabIcon Icon={ShieldAlert} focused={focused} />,
          tabBarBadge: badge > 0 ? (badge > 99 ? "99+" : badge) : undefined,
          tabBarAccessibilityLabel: badge > 0 ? `Alerts, ${badge} open critical or high` : "Alerts",
        }}
      />
      <Tabs.Screen name="users" options={{ title: "Users", tabBarIcon: ({ focused }) => <TabIcon Icon={Users} focused={focused} /> }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: ({ focused }) => <TabIcon Icon={LayoutGrid} focused={focused} /> }} />
    </Tabs>
  );
}
