import { z } from "zod";
import { wfDeskSchema, anyOk, type WfAct } from "@/types/api";
import { get, send } from "./client";

export const workflowsApi = {
  desk: () => get("/workflows/desk", wfDeskSchema),
  start: (input: { key: string; title: string; amount?: number }) =>
    send("post", "/workflows", z.looseObject({ instance: z.looseObject({ id: z.string() }) }), input),
  act: (id: string, action: WfAct, comment?: string) =>
    send("post", `/workflows/${encodeURIComponent(id)}/act`, anyOk, { action, ...(comment ? { comment } : {}) }),
};
