import { devicesSchema, anyOk } from "@/types/api";
import { get, send } from "./client";

export const devicesApi = {
  list: () => get("/devices", devicesSchema),
  register: (fcmToken: string, platform: "android" | "ios") => send("post", "/devices", anyOk, { fcmToken, platform }),
  setTopics: (fcmToken: string, topics: string[]) => send("patch", "/devices", anyOk, { fcmToken, topics }),
  /** Sign-out path: a 401 here (session already gone) is not a new session event. */
  remove: (fcmToken: string) => send("delete", "/devices", anyOk, { fcmToken }, { skipAuthHandling: true }),
};
