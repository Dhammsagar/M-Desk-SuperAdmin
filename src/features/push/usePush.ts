import { useEffect, useRef } from "react";
import * as Notifications from "expo-notifications";
import { queryClient, qk } from "@/api";
import { useSession } from "@/store/session";
import type { PushData } from "@/utils/links";
import { openFromPush } from "./push";

/**
 * Handles push in all three app states:
 * - foreground: the inbox and bell refresh;
 * - background: tapping the notification opens the record (after the app lock);
 * - killed: the launching notification is read once at start-up and opened after sign-in/unlock.
 */
export function usePush() {
  const handled = useRef<string | null>(null);
  const last = Notifications.useLastNotificationResponse();

  useEffect(() => {
    const received = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: qk.notifications });
      void queryClient.invalidateQueries({ queryKey: qk.alertsAll });
      useSession.getState().set({ unread: useSession.getState().unread + 1 });
    });
    const tapped = Notifications.addNotificationResponseReceivedListener((r) => {
      handled.current = r.notification.request.identifier;
      openFromPush(r.notification.request.content.data as PushData);
    });
    return () => {
      received.remove();
      tapped.remove();
    };
  }, []);

  // Cold start from a notification tap (killed state).
  useEffect(() => {
    if (!last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = last.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    openFromPush(last.notification.request.content.data as PushData);
  }, [last]);
}
