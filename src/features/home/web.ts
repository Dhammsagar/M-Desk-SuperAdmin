import * as WebBrowser from "expo-web-browser";
import { WEB_BASE_URL } from "@/api";
import { toast } from "@/components";
import { colors } from "@/theme";

/** Opens a web page of M-DESK in the in-app browser (workspaces, My Desk: B-06, B-07). */
export async function openWeb(path: string) {
  if (!WEB_BASE_URL) {
    toast.error("The web address isn't set for this app (EXPO_PUBLIC_WEB_BASE_URL).");
    return;
  }
  await WebBrowser.openBrowserAsync(`${WEB_BASE_URL}${path}`, {
    toolbarColor: colors.primary900,
    controlsColor: "#FFFFFF",
    showTitle: true,
    enableBarCollapsing: true,
  }).catch(() => toast.error("Couldn't open the page."));
}
