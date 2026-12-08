import { http as mswHttp, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { search } from "@/api/search";
import { workflowsApi } from "@/api/workflows";
import { usersApi } from "@/api/users";
import { historyText } from "@/features/users/rules";
import { entryFor } from "@/features/reports/register";
import { routeForNotification, routeForPush } from "@/utils/links";

// The app's use of the backend gap endpoints (G-05, G-06, G-08, G-10, G-11), API mocked with MSW.
const BASE = "http://api.test/api";
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("B-09 search uses the server", () => {
  it("sends q to /api/search and returns its groups", async () => {
    let q: string | null = null;
    server.use(
      mswHttp.get(`${BASE}/search`, ({ request }) => {
        q = new URL(request.url).searchParams.get("q");
        return HttpResponse.json({
          data: {
            q: "procure",
            documents: [
              {
                id: "d1",
                title: "Procurement SOP v3",
                status: "IN_REVIEW",
                confidentiality: "L2",
                departmentId: "x",
                currentVersion: 3,
                updatedAt: "2026-11-27T00:00:00Z",
                department: { id: "x", name: "Procurement" },
              },
            ],
            users: [{ id: "u1", name: "Sasmita Rout", email: "s@x.in", status: "ACTIVE", role: "OFFICER" }],
            workflows: [
              {
                id: "w1",
                title: "Feed stock",
                status: "IN_PROGRESS",
                amount: "620000",
                createdAt: "2026-11-25T00:00:00Z",
                definition: { key: "purchase_requisition", name: "Purchase requisition" },
                requester: { id: "u1", name: "Sasmita Rout" },
              },
            ],
            departments: [],
            counts: { documents: 1, users: 1, workflows: 1, departments: 0 },
          },
        });
      }),
    );
    const r = await search("  procure ");
    expect(q).toBe("procure");
    expect(r.documents[0].title).toBe("Procurement SOP v3");
    expect(r.workflows[0].amount).toBe(620000); // Decimal string → number
  });
});

describe("F-02 one request, E-15 history", () => {
  it("GET /api/workflows/:id with atMyTier", async () => {
    server.use(mswHttp.get(`${BASE}/workflows/w1`, () => HttpResponse.json({ code: "NOT_FOUND", detail: "Workflow not found" }, { status: 404 })));
    await expect(workflowsApi.one("w1")).rejects.toMatchObject({ status: 404 });
  });

  it("history counts read as a sentence, zero counts left out", async () => {
    server.use(
      mswHttp.get(`${BASE}/users/u1`, () =>
        HttpResponse.json({
          data: {
            id: "u1",
            name: "Tapas Biswal",
            email: "t@x.in",
            status: "ACTIVE",
            invitePending: false,
            role: "OFFICER",
            history: { documents: 3, tasks: 14, approvals: 0, grants: 0, auditEntries: 212 },
          },
        }),
      ),
    );
    const u = await usersApi.detail("u1");
    expect(historyText(u.history)).toBe("14 tasks, 3 documents, 212 audit entries");
    expect(historyText({ documents: 1, tasks: 0, approvals: 0, grants: 1, auditEntries: 1 })).toBe("1 document, 1 grant, 1 audit entry");
  });
});

describe("E-01 users list filtered and paged on the server (G-12)", () => {
  const directory = (extra: object) => ({
    data: { isSuperAdmin: true, currentUserId: "me", roles: ["OFFICER"], departments: [], users: [], grants: [], ...extra },
  });

  it("sends only the filters that are set, with the page; reads the totals", async () => {
    let params: Record<string, string> = {};
    server.use(
      mswHttp.get(`${BASE}/users`, ({ request }) => {
        params = Object.fromEntries(new URL(request.url).searchParams);
        return HttpResponse.json(directory({ total: 41, page: 2, pageSize: 30, roleCounts: { OFFICER: 40 } }));
      }),
    );
    const r = await usersApi.page({ q: "priya", status: "INVITE_PENDING", departmentId: undefined }, 2);
    expect(params).toEqual({ q: "priya", status: "INVITE_PENDING", page: "2", pageSize: "30" });
    expect(r).toMatchObject({ total: 41, page: 2, pageSize: 30, roleCounts: { OFFICER: 40 } });
  });

  it("the header asks for one user and the whole-directory counts", async () => {
    let params: Record<string, string> = {};
    server.use(
      mswHttp.get(`${BASE}/users`, ({ request }) => {
        params = Object.fromEntries(new URL(request.url).searchParams);
        return HttpResponse.json(directory({ total: 41, statusCounts: { ACTIVE: 35, DISABLED: 2, INVITE_PENDING: 4 } }));
      }),
    );
    const s = await usersApi.summary();
    expect(params).toEqual({ page: "1", pageSize: "1" });
    expect(s.statusCounts).toEqual({ ACTIVE: 35, DISABLED: 2, INVITE_PENDING: 4 });
  });

  it("an older server without counts still parses (the screen then filters on the phone)", async () => {
    server.use(mswHttp.get(`${BASE}/users`, () => HttpResponse.json(directory({}))));
    const s = await usersApi.summary();
    expect(s.statusCounts).toBeUndefined();
    expect(s.total).toBeUndefined();
  });
});

describe("B-10 / B-11 open the exact record (G-06)", () => {
  it("notifications with a target open it; without, their section", () => {
    expect(routeForNotification({ link: "/workflows", targetType: "WorkflowInstance", targetId: "w1" })).toBe("/workflows/w1");
    expect(routeForNotification({ link: "/exceptions", targetType: "Alert", targetId: "a1" })).toBe("/alerts/a1");
    expect(routeForNotification({ link: "/exceptions" })).toBe("/alerts");
    expect(routeForNotification({ link: "/somewhere" })).toBeNull();
  });
  it("escalation pushes with an id open the request", () => {
    expect(routeForPush({ kind: "escalation", id: "w9", link: "/workflows" })).toBe("/workflows/w9");
    expect(routeForPush({ kind: "escalation", id: "t1", link: "/my" })).toBe("/notifications");
  });
});

describe("C-01/C-02 register from the server (G-10)", () => {
  it("prefers the server's entry and falls back to the local copy", () => {
    const server = [
      {
        id: "headcount",
        area: "people",
        label: "Headcount",
        definition: "Active staff",
        owner: "HR Head",
        refresh: "monthly" as const,
        live: true,
        pendingWave: null,
        pendingNote: null,
      },
    ];
    expect(entryFor(server, "headcount").owner).toBe("HR Head");
    expect(entryFor(server, "overdue_tasks").owner).toBe("Dept heads");
    expect(entryFor([{ ...server[0], id: "active_projects", live: false, pendingWave: 2, pendingNote: "Wave 2" }], "active_projects").pending).toEqual({
      wave: 2,
      note: "Wave 2",
    });
  });
});
