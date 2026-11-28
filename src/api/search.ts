import type { DocumentRow, User, WfInstance } from "@/types/api";
import { documentsApi } from "./documents";
import { usersApi } from "./users";
import { workflowsApi } from "./workflows";

// B-09 search. The backend has no search endpoint yet (API_CONTRACT G-05), so this fans out to the
// endpoints that already apply the server's visibility rules:
// - documents: server title search (L1–L4 filtered on the server)
// - users / workflows: lists the server already returned to this Super Admin, matched here
// Nothing is shown that the server didn't send to this viewer. Swap for GET /api/search when it exists.

export type SearchResults = {
  documents: DocumentRow[];
  users: User[];
  workflows: WfInstance[];
  departments: { id: string; name: string; slug: string }[];
};

const has = (hay: string | null | undefined, q: string) => !!hay && hay.toLowerCase().includes(q);

export async function search(q: string, departments: { id: string; name: string; slug: string }[]): Promise<SearchResults> {
  const term = q.trim().toLowerCase();
  if (term.length < 2) return { documents: [], users: [], workflows: [], departments: [] };
  const [docs, dir, desk] = await Promise.allSettled([documentsApi.list({ q: q.trim() }), usersApi.directory(), workflowsApi.desk()]);
  const workflows = desk.status === "fulfilled" ? [...desk.value.awaitingMine, ...desk.value.startedByMe].map((r) => r.instance) : [];
  const seen = new Set<string>();
  return {
    documents: docs.status === "fulfilled" ? docs.value.documents.slice(0, 20) : [],
    users: dir.status === "fulfilled" ? dir.value.users.filter((u) => has(u.name, term) || has(u.email, term)).slice(0, 20) : [],
    workflows: workflows
      .filter((w) => (seen.has(w.id) ? false : (seen.add(w.id), true)))
      .filter((w) => has(w.title, term) || has(w.definition.name, term) || has(w.requester.name, term))
      .slice(0, 20),
    departments: departments.filter((d) => has(d.name, term)),
  };
}
