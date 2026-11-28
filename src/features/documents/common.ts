import type { DocStatus } from "@/types/api";

export const STATUS_LABEL: Record<DocStatus, string> = {
  DRAFT: "Draft",
  IN_REVIEW: "In Review",
  APPROVED: "Approved",
  CHANGES_REQUESTED: "Changes requested",
  PUBLISHED: "Published",
  REVISED: "Revised",
  ARCHIVED: "Archived",
};

/** Button label for moving a document to a status (G-03 NEXT STEPS). */
export const TRANSITION_LABEL: Record<DocStatus, string> = {
  DRAFT: "Back to draft",
  IN_REVIEW: "Send for review",
  APPROVED: "Approve",
  CHANGES_REQUESTED: "Request changes",
  PUBLISHED: "Publish",
  REVISED: "Mark revised",
  ARCHIVED: "Archive",
};

/**
 * Manual review outcomes are hidden while the document is In Review: the review chain decides them
 * (the server refuses them with 409 while a chain is live). G-03 / G-07.
 */
export function visibleTransitions(status: DocStatus, allowed: DocStatus[]): DocStatus[] {
  if (status === "IN_REVIEW") return allowed.filter((t) => t !== "APPROVED" && t !== "CHANGES_REQUESTED");
  return allowed;
}

const KIND: Record<string, string> = {
  "application/pdf": "PDF",
  "application/msword": "Word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
  "application/vnd.ms-excel": "Excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel",
  "application/vnd.ms-powerpoint": "PowerPoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PowerPoint",
  "text/csv": "CSV",
  "text/plain": "Text",
  "image/png": "PNG",
  "image/jpeg": "JPEG",
  "image/webp": "WebP",
};
export const fileKind = (mime: string) => KIND[mime] ?? "File";
const EXT: Record<string, string> = {
  PDF: "pdf",
  Word: "docx",
  Excel: "xlsx",
  PowerPoint: "pptx",
  CSV: "csv",
  Text: "txt",
  PNG: "png",
  JPEG: "jpg",
  WebP: "webp",
};
export const fileName = (title: string, mime: string) =>
  `${
    title
      .replace(/[^\w\- ]+/g, "")
      .trim()
      .slice(0, 60) || "document"
  }.${EXT[fileKind(mime)] ?? "bin"}`;
export const isImage = (mime: string) => mime.startsWith("image/");
export const isText = (mime: string) => mime === "text/plain" || mime === "text/csv";
