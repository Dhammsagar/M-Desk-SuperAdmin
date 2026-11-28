import { z } from "zod";
import { wfDeskSchema, wfRow, anyOk, type WfAct } from "@/types/api";
import { get, send } from "./client";

export const workflowsApi = {
  desk: () => get("/workflows/desk", wfDeskSchema),
  /** One request with the viewer's actions and atMyTier (backend G-08); 404 when not visible. */
  one: (id: string) => get(`/workflows/${encodeURIComponent(id)}`, wfRow),
  start: (input: { key: string; title: string; amount?: number }) =>
    send("post", "/workflows", z.looseObject({ instance: z.looseObject({ id: z.string() }) }), input),
  act: (id: string, action: WfAct, comment?: string) =>
    send("post", `/workflows/${encodeURIComponent(id)}/act`, anyOk, { action, ...(comment ? { comment } : {}) }),
};
