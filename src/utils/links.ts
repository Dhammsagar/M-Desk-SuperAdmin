// Map the server's web paths (notification links, alert links, push data) to app routes.
// The backend stores web paths such as /exceptions or /workflows (API_CONTRACT G-06); when an id is
// known (push data, alert ids) the exact record opens.

export type PushData = { kind?: string; id?: string; link?: string };

export function routeForWebLink(link: string | null | undefined): string | null {
  if (!link) return null;
  let path = link;
  let query = "";
  try {
    const u = new URL(link, "https://mdesk.local");
    path = u.pathname;
    query = u.search;
  } catch {
    /* keep raw */
  }
  if (path.startsWith("/exceptions")) return `/alerts${query}`;
  if (path.startsWith("/workflows")) return "/workflows";
  if (path.startsWith("/reports")) return `/reports${query}`;
  if (path.startsWith("/users")) return "/users";
  if (path.startsWith("/audit")) return `/audit${query}`;
  if (path.startsWith("/settings")) return "/settings";
  if (path.startsWith("/notifications")) return "/notifications";
  const doc = /^\/documents\/([^/?#]+)/.exec(path);
  if (doc) return `/documents/${doc[1]}`;
  if (path.startsWith("/documents")) return "/documents";
  if (path.startsWith("/dashboard")) return "/home";
  return null;
}

/** Where a tapped push goes (B-11). Unknown → notifications inbox. */
export function routeForPush(data: PushData | null | undefined): string {
  if (!data) return "/notifications";
  if (data.kind === "alert" && data.id) return `/alerts/${data.id}`;
  if ((data.kind === "approval" || data.kind === "escalation") && data.id && (data.link ?? "/workflows").startsWith("/workflows"))
    return `/workflows/${data.id}`;
  return routeForWebLink(data.link) ?? "/notifications";
}

/** Where a tapped notification goes (B-10): the exact record when the server names it (G-06), else its section. */
export function routeForNotification(n: { link?: string | null; targetType?: string | null; targetId?: string | null }): string | null {
  if (n.targetId) {
    if (n.targetType === "WorkflowInstance") return `/workflows/${n.targetId}`;
    if (n.targetType === "Alert") return `/alerts/${n.targetId}`;
    if (n.targetType === "Document") return `/documents/${n.targetId}`;
    if (n.targetType === "User") return `/users/${n.targetId}`;
  }
  return routeForWebLink(n.link);
}

/** Notification category for the B-10 chips (derived from the link until G-07 adds a type). */
export function notificationKind(link: string | null | undefined): "alerts" | "approvals" | "documents" | "other" {
  if (!link) return "other";
  if (link.startsWith("/exceptions")) return "alerts";
  if (link.startsWith("/workflows")) return "approvals";
  if (link.startsWith("/documents")) return "documents";
  return "other";
}
