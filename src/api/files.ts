import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { API_BASE_URL, clean } from "./client";
import { ApiError } from "./errors";
import { tokenStore } from "./token";

// Downloads and exports. Files are written only to the app's private cache, handed to the share sheet,
// and deleted afterwards (OD-09). Nothing goes to shared storage / Downloads. Confidential (L4)
// documents never come through here: they are shown in-app only (OD-08, see DocumentViewer).

function url(path: string, params?: Record<string, unknown>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(clean(params) ?? {})) qs.append(k, String(v));
  const s = qs.toString();
  return `${API_BASE_URL}/api${path}${s ? `?${s}` : ""}`;
}

export function authHeaders(): Record<string, string> {
  const t = tokenStore.get();
  return t ? { Authorization: `Bearer ${t}`, "X-MDesk-Client": "mobile" } : { "X-MDesk-Client": "mobile" };
}

/** A safe cache file name (no path characters). */
export const safeName = (name: string) => name.replace(/[^\w.\- ()]+/g, "_").slice(0, 100) || "file";

/** Downloads an authenticated URL into the private cache. Server errors come back as ApiError. */
export async function downloadToCache(path: string, params: Record<string, unknown> | undefined, fileName: string): Promise<File> {
  const dest = new File(Paths.cache, `${Date.now()}-${safeName(fileName)}`);
  if (dest.exists) dest.delete();
  let file: File;
  try {
    file = await File.downloadFileAsync(url(path, params), dest, { headers: authHeaders(), idempotent: true });
  } catch (e) {
    throw new ApiError(
      0,
      "DOWNLOAD_FAILED",
      (e as Error)?.message?.includes("401") ? "Your session has ended. Sign in again." : "The file could not be downloaded. Try again.",
    );
  }
  // A problem+json body means the server refused: surface its message, don't share an error page.
  if (file.size < 4096) {
    const text = await file.text().catch(() => "");
    if (text.startsWith("{") && text.includes('"code"')) {
      file.delete();
      try {
        const body = JSON.parse(text) as { status?: number; code?: string; detail?: string };
        throw new ApiError(body.status ?? 400, body.code ?? "DOWNLOAD_FAILED", body.detail ?? "The server refused this download.");
      } catch (e) {
        if (e instanceof ApiError) throw e;
      }
    }
  }
  return file;
}

/** Download → share sheet → delete. Used for exports (D-01, G-08, H-04) and non-confidential files. */
export async function downloadAndShare(path: string, params: Record<string, unknown> | undefined, fileName: string, mimeType: string) {
  const file = await downloadToCache(path, params, fileName);
  try {
    if (!(await Sharing.isAvailableAsync())) throw new ApiError(0, "NO_SHARE", "Sharing isn't available on this phone.");
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName });
  } finally {
    try {
      file.delete();
    } catch {
      /* already removed */
    }
  }
}

/** Removes any leftover export/download files from the cache (sign-out, start-up). */
export function clearFileCache() {
  try {
    for (const entry of Paths.cache.list()) {
      if (entry instanceof File && /^\d{13}-/.test(entry.name)) entry.delete();
    }
  } catch {
    /* nothing to clear */
  }
}

export const fileUrl = url;
