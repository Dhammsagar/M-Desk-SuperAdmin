import { z } from "zod";
import { documentDetailSchema, documentListSchema, anyOk, type DocStatus, type Level } from "@/types/api";
import { get, http, send, unwrap } from "./client";

export type DocFilters = {
  q?: string;
  status?: DocStatus;
  departmentId?: string;
  /** One or more levels, comma-separated (L3,L4). */
  confidentiality?: string;
};

/** Documents per page in the register (G-01). The server allows up to 100. */
export const DOCUMENT_PAGE_SIZE = 30;

export type UploadFile = { uri: string; name: string; mimeType: string; size: number };

/** Server limit (API_CONTRACT §6.9): 10 MB, type decided by extension. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_EXTENSIONS = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "csv", "txt", "png", "jpg", "jpeg", "webp"];

/** Client pre-check so nobody waits for an upload the server will refuse. The server still checks. */
export function checkUpload(file: Pick<UploadFile, "name" | "size">): string | null {
  if (!(file.size > 0)) return "This file is empty.";
  if (file.size > MAX_UPLOAD_BYTES) return "This file is over the 10 MB upload limit.";
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.includes(ext)) return "This file type is not allowed. Use PDF, Office, CSV, TXT or an image.";
  return null;
}

function form(fields: Record<string, string>, file: UploadFile) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  // React Native's FormData takes { uri, name, type } for a file part.
  fd.append("file", { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
  return fd;
}

const multipart = { headers: { "Content-Type": "multipart/form-data" }, timeout: 120_000 };

export const documentsApi = {
  list: (f: DocFilters) => get("/documents", documentListSchema, f),
  /** One page of the register, newest first, with the total and per-status counts. */
  page: (f: DocFilters, page = 1) => get("/documents", documentListSchema, { ...f, page, pageSize: DOCUMENT_PAGE_SIZE }),
  detail: (id: string) => get(`/documents/${encodeURIComponent(id)}/detail`, documentDetailSchema),
  setStatus: (id: string, status: DocStatus) => send("patch", `/documents/${encodeURIComponent(id)}/status`, anyOk, { status }),
  upload: async (meta: { title: string; departmentId: string; confidentiality: Level }, file: UploadFile) => {
    const res = await http.post("/documents", form(meta, file), multipart);
    return unwrap(z.looseObject({ id: z.string() }), res.data, "/documents");
  },
  newVersion: async (id: string, changeNote: string, file: UploadFile) => {
    const res = await http.post(`/documents/${encodeURIComponent(id)}/versions`, form({ changeNote }, file), multipart);
    return unwrap(z.looseObject({ version: z.number() }), res.data, "/documents/versions");
  },
};
