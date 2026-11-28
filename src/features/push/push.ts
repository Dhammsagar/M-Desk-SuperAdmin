/* eslint-disable import/namespace -- AndroidImportance/AndroidNotificationVisibility are re-exported enums the import plugin cannot see; TypeScript checks them. */
import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { devicesApi } from "@/api";
import { beforeSignOut, onSessionReady } from "@/features/auth/controller";
import { useSession } from "@/store/session";
import { routeForPush, type PushData } from "@/utils/links";

// FCM push (B-11, Step 7). The server sends generic lock-screen text only (OD-07); the app opens the
// exact record from { kind, id, link } after the app lock. The device token is registered against
// the current session (POST /api/devices) and removed on sign-out (DELETE /api/devices).

let fcmToken: string | null = null;
export const currentPushToken = () => fcmToken;

/** Foreground: show it as a banner and in the shade; never play a sound for non-critical. */
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const critical = (n.request.content.data as PushData | undefined)?.kind === "alert" && n.request.content.title === "Critical alert";
    return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: critical, shouldSetBadge: false };
  },
});

async function ensureChannels() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("critical", {
    name: "Critical alerts",
    importance: Notifications.AndroidImportance.MAX,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    vibrationPattern: [0, 250, 150, 250],
  });
  await Notifications.setNotificationChannelAsync("default", {
    name: "Alerts and approvals",
    importance: Notifications.AndroidImportance.DEFAULT,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
}

/** Ask permission, read the native FCM token, register it with the server. Quiet on failure. */
export async function registerForPush(): Promise<string | null> {
  try {
    if (!Device.isDevice) return null;
    await ensureChannels(); // Android 13+: a channel must exist before the permission prompt
    const current = await Notifications.getPermissionsAsync();
    const status = current.granted ? current : await Notifications.requestPermissionsAsync();
    if (!status.granted) return null;
    const token = await Notifications.getDevicePushTokenAsync();
    if (typeof token.data !== "string") return null;
    fcmToken = token.data;
    await devicesApi.register(fcmToken, Platform.OS === "ios" ? "ios" : "android");
    return fcmToken;
  } catch (e) {
    // No google-services.json in this build, no Play services, or the server lacks /api/devices.
    if (__DEV__) console.warn("[push] not registered:", (e as Error).message);
    return null;
  }
}

export async function unregisterPush() {
  if (!fcmToken) return;
  const t = fcmToken;
  fcmToken = null;
  await devicesApi.remove(t).catch(() => {});
}

/** Open the record a push points to: now, or after unlock / sign-in (pendingRoute). */
export function openFromPush(data: PushData | undefined) {
  const route = routeForPush(data);
  const s = useSession.getState();
  s.set({ pendingRoute: route }); // RouteSync opens it once ready and unlocked
}

onSessionReady(() => void registerForPush());
beforeSignOut(unregisterPush);
