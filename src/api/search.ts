import { searchSchema, type SearchResults } from "@/types/api";
import { get } from "./client";

export type { SearchResults };

/**
 * B-09 search: GET /api/search?q= (backend G-05). The server filters every group by the same rule as
 * its own list (documents by L1–L4, users only with directory access, visible workflows), so nothing
 * is filtered on the phone.
 */
export async function search(q: string): Promise<SearchResults> {
  return get("/search", searchSchema, { q: q.trim() });
}
