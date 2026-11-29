"use client";

import { io, type Socket } from "socket.io-client";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";

type User = {
  id: string;
  email: string;
  name: string;
};

type OrgMembership = {
  id: string;
  role: string;
  organization: { id: string; name: string; slug: string };
};

type Project = {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  status: string;
};

type Issue = {
  id: string;
  number: number;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  version: number;
};

type Comment = {
  id: string;
  body: string;
  createdAt: string;
  author: User;
};

type Mentorship = {
  id: string;
  status: string;
  focusAreas: string[];
  mentor: User;
  mentee: User;
  _count: { reviews: number };
};

type Review = {
  id: string;
  title: string;
  status: string;
  summary?: string | null;
  issue?: { number: number; title: string; project: { key: string } } | null;
  mentorship?: { mentor: { name: string }; mentee: { name: string } } | null;
  assignments: Array<{ reviewer: User }>;
  feedback: Array<{ id: string; body: string; verdict: string; createdAt: string }>;
};

type Adr = {
  id: string;
  number: number;
  title: string;
  status: string;
  decision: string;
  project?: { key: string; name: string } | null;
};

type Member = {
  id: string;
  role: string;
  user: User;
};

type SessionState = {
  token: string;
  user: User;
};

async function parseResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!res.ok) {
    const message =
      typeof data === "object" && data && "message" in data
        ? String((data as { message: unknown }).message)
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

async function apiFetch<T>(
  path: string,
  init?: RequestInit & { token?: string | null },
): Promise<T> {
  const { token, ...rest } = init ?? {};
  const headers = new Headers(rest.headers);
  if (!headers.has("Content-Type") && rest.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...rest,
    headers,
    credentials: "include",
  });

  return parseResponse<T>(res);
}

export function CascadePortal() {
  const realtimeBase = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";
  const [session, setSession] = useState<SessionState | null>(null);
  const [orgs, setOrgs] = useState<OrgMembership[]>([]);
  const [currentOrgId, setCurrentOrgId] = useState<string>("");
  const [members, setMembers] = useState<Member[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [mentorships, setMentorships] = useState<Mentorship[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [adrs, setAdrs] = useState<Adr[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [currentIssueId, setCurrentIssueId] = useState<string>("");
  const [booting, setBooting] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>("");
  const [health, setHealth] = useState<{ database: string; redis: string } | null>(null);
  const [loginForm, setLoginForm] = useState({
    email: "lead@cascade.dev",
    password: "Password123!",
  });
  const [projectForm, setProjectForm] = useState({
    name: "",
    key: "",
    description: "",
    ownerId: "",
  });
  const [issueForm, setIssueForm] = useState({
    title: "",
    description: "",
    priority: "MEDIUM",
  });
  const [commentBody, setCommentBody] = useState("");
  const [adrForm, setAdrForm] = useState({
    title: "",
    context: "",
    decision: "",
    consequences: "",
  });

  const currentOrg = useMemo(
    () => orgs.find((entry) => entry.organization.id === currentOrgId)?.organization ?? null,
    [orgs, currentOrgId],
  );
  const currentProject = useMemo(
    () => projects.find((project) => project.id === currentProjectId) ?? null,
    [projects, currentProjectId],
  );
  const currentIssue = useMemo(
    () => issues.find((issue) => issue.id === currentIssueId) ?? null,
    [issues, currentIssueId],
  );

  const token = session?.token ?? null;

  const loadHealth = useCallback(async () => {
    try {
      setHealth(await apiFetch<{ database: string; redis: string }>("/api/health", { cache: "no-store" }));
    } catch {
      setHealth(null);
    }
  }, []);

  const loadOrgShell = useCallback(async (orgId: string, accessToken: string) => {
    const [nextMembers, nextProjects, nextMentorships, nextReviews, nextAdrs] = await Promise.all([
      apiFetch<Member[]>(`/api/orgs/${orgId}/members`, { token: accessToken }),
      apiFetch<Project[]>(`/api/orgs/${orgId}/projects`, { token: accessToken }),
      apiFetch<Mentorship[]>(`/api/orgs/${orgId}/mentorships`, { token: accessToken }),
      apiFetch<Review[]>(`/api/orgs/${orgId}/reviews`, { token: accessToken }),
      apiFetch<Adr[]>(`/api/orgs/${orgId}/adrs`, { token: accessToken }),
    ]);

    setMembers(nextMembers);
    setProjects(nextProjects);
    setMentorships(nextMentorships);
    setReviews(nextReviews);
    setAdrs(nextAdrs);
    setCurrentProjectId(nextProjects[0]?.id || "");
    setCurrentIssueId("");
    setProjectForm((prev) => ({
      ...prev,
      ownerId: prev.ownerId || nextMembers[0]?.user.id || "",
    }));
  }, []);

  const loadIssues = useCallback(async (orgId: string, projectId: string, accessToken: string) => {
    if (!projectId) {
      setIssues([]);
      setCurrentIssueId("");
      return;
    }
    const nextIssues = await apiFetch<Issue[]>(`/api/orgs/${orgId}/projects/${projectId}/issues`, {
      token: accessToken,
    });
    setIssues(nextIssues);
    setCurrentIssueId((prev) => prev || nextIssues[0]?.id || "");
  }, []);

  const loadComments = useCallback(async (orgId: string, issueId: string, accessToken: string) => {
    if (!issueId) {
      setComments([]);
      return;
    }
    const nextComments = await apiFetch<Comment[]>(`/api/orgs/${orgId}/issues/${issueId}/comments`, {
      token: accessToken,
    });
    setComments(nextComments);
  }, []);

  const hydrateSession = useCallback(async () => {
    setBooting(true);
    setError("");
    try {
      const refreshed = await apiFetch<{
        accessToken: string;
        user: User;
      }>("/api/auth/refresh", {
        method: "POST",
      });

      setSession({ token: refreshed.accessToken, user: refreshed.user });
      const nextOrgs = await apiFetch<OrgMembership[]>("/api/orgs", {
        token: refreshed.accessToken,
      });
      setOrgs(nextOrgs);
      const orgId = nextOrgs[0]?.organization.id ?? "";
      setCurrentOrgId(orgId);
      if (orgId) {
        await loadOrgShell(orgId, refreshed.accessToken);
      }
    } catch {
      setSession(null);
    } finally {
      setBooting(false);
    }
  }, [loadOrgShell]);

  useEffect(() => {
    void loadHealth();
    void hydrateSession();
  }, [hydrateSession, loadHealth]);

  useEffect(() => {
    if (!token || !currentOrgId) return;
    void loadIssues(currentOrgId, currentProjectId, token).catch((err) => {
      if (String(err.message).includes("Unauthorized") || String(err.message).includes("401")) {
        setSession(null);
        setError("Session expired. Log in again.");
      }
    });
  }, [token, currentOrgId, currentProjectId, loadIssues]);

  useEffect(() => {
    if (!token || !currentOrgId || !currentIssueId) return;
    void loadComments(currentOrgId, currentIssueId, token).catch(() => undefined);
  }, [token, currentOrgId, currentIssueId, loadComments]);

  useEffect(() => {
    if (!token || !currentOrgId) return;

    const socket: Socket = io(`${realtimeBase}/events`, { transports: ["websocket"] });
    socket.on("connect", () => {
      socket.emit("join-org", { orgId: currentOrgId });
    });
    socket.on("issue.changed", () => {
      void loadIssues(currentOrgId, currentProjectId, token);
    });
    socket.on("comment.created", () => {
      if (currentIssueId) void loadComments(currentOrgId, currentIssueId, token);
    });
    socket.on("review.changed", () => {
      void apiFetch<Review[]>(`/api/orgs/${currentOrgId}/reviews`, { token })
        .then(setReviews)
        .catch(() => undefined);
      void apiFetch<Mentorship[]>(`/api/orgs/${currentOrgId}/mentorships`, { token })
        .then(setMentorships)
        .catch(() => undefined);
    });
    socket.on("adr.changed", () => {
      void apiFetch<Adr[]>(`/api/orgs/${currentOrgId}/adrs`, { token })
        .then(setAdrs)
        .catch(() => undefined);
    });

    return () => {
      socket.close();
    };
  }, [token, currentOrgId, currentProjectId, currentIssueId, loadComments, loadIssues, realtimeBase]);

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const result = await apiFetch<{ accessToken: string; user: User }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(loginForm),
      });
      setSession({ token: result.accessToken, user: result.user });
      const nextOrgs = await apiFetch<OrgMembership[]>("/api/orgs", {
        token: result.accessToken,
      });
      setOrgs(nextOrgs);
      const orgId = nextOrgs[0]?.organization.id ?? "";
      setCurrentOrgId(orgId);
      if (orgId) {
        await loadOrgShell(orgId, result.accessToken);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateProject(event: FormEvent) {
    event.preventDefault();
    if (!currentOrgId || !token) return;
    setSubmitting(true);
    setError("");
    try {
      await apiFetch("/api/orgs/" + currentOrgId + "/projects", {
        method: "POST",
        token,
        body: JSON.stringify(projectForm),
      });
      setProjectForm({ name: "", key: "", description: "", ownerId: projectForm.ownerId });
      await loadOrgShell(currentOrgId, token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create project");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateIssue(event: FormEvent) {
    event.preventDefault();
    if (!currentOrgId || !currentProjectId || !token) return;
    setSubmitting(true);
    setError("");
    try {
      await apiFetch(`/api/orgs/${currentOrgId}/projects/${currentProjectId}/issues`, {
        method: "POST",
        token,
        body: JSON.stringify({
          title: issueForm.title,
          description: issueForm.description,
          priority: issueForm.priority,
        }),
      });
      setIssueForm({ title: "", description: "", priority: "MEDIUM" });
      await loadIssues(currentOrgId, currentProjectId, token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create issue");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateComment(event: FormEvent) {
    event.preventDefault();
    if (!currentOrgId || !currentIssueId || !token) return;
    setSubmitting(true);
    setError("");
    try {
      await apiFetch(`/api/orgs/${currentOrgId}/issues/${currentIssueId}/comments`, {
        method: "POST",
        token,
        body: JSON.stringify({ body: commentBody }),
      });
      setCommentBody("");
      await loadComments(currentOrgId, currentIssueId, token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add comment");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateAdr(event: FormEvent) {
    event.preventDefault();
    if (!currentOrgId || !currentProjectId || !token) return;
    setSubmitting(true);
    setError("");
    try {
      await apiFetch(`/api/orgs/${currentOrgId}/adrs`, {
        method: "POST",
        token,
        body: JSON.stringify({
          ...adrForm,
          projectId: currentProjectId,
          status: "PROPOSED",
        }),
      });
      setAdrForm({ title: "", context: "", decision: "", consequences: "" });
      await loadOrgShell(currentOrgId, token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create ADR");
    } finally {
      setSubmitting(false);
    }
  }

  if (booting) {
    return <Shell title="Cascade Portal">Booting portal...</Shell>;
  }

  if (!session) {
    return (
      <Shell title="Cascade Portal">
        <section style={cardStyle}>
          <h2 style={h2Style}>Login</h2>
          <p style={mutedStyle}>
            Uses the Phase 1 auth flow: access token in memory, refresh cookie on the same origin.
          </p>
          <form onSubmit={handleLogin} style={stackStyle}>
            <label style={labelStyle}>
              Email
              <input
                style={inputStyle}
                value={loginForm.email}
                onChange={(e) => setLoginForm((prev) => ({ ...prev, email: e.target.value }))}
              />
            </label>
            <label style={labelStyle}>
              Password
              <input
                style={inputStyle}
                type="password"
                value={loginForm.password}
                onChange={(e) => setLoginForm((prev) => ({ ...prev, password: e.target.value }))}
              />
            </label>
            <button style={buttonStyle} disabled={submitting}>
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
          <p style={{ ...mutedStyle, marginTop: 16 }}>
            Seed login: <code>lead@cascade.dev / Password123!</code>
          </p>
          {error ? <p style={errorStyle}>{error}</p> : null}
          <HealthBlock health={health} />
        </section>
      </Shell>
    );
  }

  return (
    <Shell title="Cascade Portal">
      <div style={topGridStyle}>
        <section style={cardStyle}>
          <h2 style={h2Style}>Session</h2>
          <p style={mutedStyle}>
            Signed in as <strong>{session.user.name}</strong> ({session.user.email})
          </p>
          <label style={labelStyle}>
            Organization
            <select
              style={inputStyle}
              value={currentOrgId}
              onChange={(e) => {
                const next = e.target.value;
                setCurrentOrgId(next);
                setCurrentProjectId("");
                setCurrentIssueId("");
                if (token) void loadOrgShell(next, token);
              }}
            >
              {orgs.map((entry) => (
                <option key={entry.id} value={entry.organization.id}>
                  {entry.organization.name} ({entry.role})
                </option>
              ))}
            </select>
          </label>
          <HealthBlock health={health} />
        </section>

        <section style={cardStyle}>
          <h2 style={h2Style}>Create Project</h2>
          <form onSubmit={handleCreateProject} style={stackStyle}>
            <input
              style={inputStyle}
              placeholder="Project name"
              value={projectForm.name}
              onChange={(e) => setProjectForm((prev) => ({ ...prev, name: e.target.value }))}
            />
            <input
              style={inputStyle}
              placeholder="KEY"
              value={projectForm.key}
              onChange={(e) =>
                setProjectForm((prev) => ({ ...prev, key: e.target.value.toUpperCase() }))
              }
            />
            <input
              style={inputStyle}
              placeholder="Description"
              value={projectForm.description}
              onChange={(e) => setProjectForm((prev) => ({ ...prev, description: e.target.value }))}
            />
            <select
              style={inputStyle}
              value={projectForm.ownerId}
              onChange={(e) => setProjectForm((prev) => ({ ...prev, ownerId: e.target.value }))}
            >
              <option value="">Select owner</option>
              {members.map((member) => (
                <option key={member.id} value={member.user.id}>
                  {member.user.name} ({member.role})
                </option>
              ))}
            </select>
            <button style={buttonStyle} disabled={submitting}>
              Create project
            </button>
          </form>
        </section>
      </div>

      {error ? <p style={errorStyle}>{error}</p> : null}

      <section style={gridStyle}>
        <Panel title="Projects" subtitle={currentOrg?.name ?? "No org selected"}>
          <select
            style={inputStyle}
            value={currentProjectId}
            onChange={(e) => setCurrentProjectId(e.target.value)}
          >
            <option value="">Select project</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.key} - {project.name}
              </option>
            ))}
          </select>
          <List
            items={projects.map((project) => ({
              key: project.id,
              title: `${project.key} · ${project.name}`,
              meta: project.status,
              body: project.description ?? "No description",
            }))}
          />
        </Panel>

        <Panel title="Issues" subtitle={currentProject?.name ?? "Pick a project"}>
          <form onSubmit={handleCreateIssue} style={stackStyle}>
            <input
              style={inputStyle}
              placeholder="Issue title"
              value={issueForm.title}
              onChange={(e) => setIssueForm((prev) => ({ ...prev, title: e.target.value }))}
            />
            <input
              style={inputStyle}
              placeholder="Issue description"
              value={issueForm.description}
              onChange={(e) => setIssueForm((prev) => ({ ...prev, description: e.target.value }))}
            />
            <select
              style={inputStyle}
              value={issueForm.priority}
              onChange={(e) => setIssueForm((prev) => ({ ...prev, priority: e.target.value }))}
            >
              {["LOW", "MEDIUM", "HIGH", "URGENT"].map((priority) => (
                <option key={priority} value={priority}>
                  {priority}
                </option>
              ))}
            </select>
            <button style={buttonStyle} disabled={submitting || !currentProjectId}>
              Create issue
            </button>
          </form>
          <select
            style={inputStyle}
            value={currentIssueId}
            onChange={(e) => setCurrentIssueId(e.target.value)}
          >
            <option value="">Select issue</option>
            {issues.map((issue) => (
              <option key={issue.id} value={issue.id}>
                #{issue.number} {issue.title}
              </option>
            ))}
          </select>
          <List
            items={issues.map((issue) => ({
              key: issue.id,
              title: `#${issue.number} · ${issue.title}`,
              meta: `${issue.status} · ${issue.priority} · v${issue.version}`,
              body: issue.description ?? "No description",
            }))}
          />
        </Panel>

        <Panel title="Comments" subtitle={currentIssue ? `Issue #${currentIssue.number}` : "Pick an issue"}>
          <form onSubmit={handleCreateComment} style={stackStyle}>
            <textarea
              style={{ ...inputStyle, minHeight: 88 }}
              placeholder="Add a comment"
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
            />
            <button style={buttonStyle} disabled={submitting || !currentIssueId}>
              Add comment
            </button>
          </form>
          <List
            items={comments.map((comment) => ({
              key: comment.id,
              title: comment.author.name,
              meta: new Date(comment.createdAt).toLocaleString(),
              body: comment.body,
            }))}
          />
        </Panel>

        <Panel title="Mentorships" subtitle="Lead & mentoring surface">
          <List
            items={mentorships.map((mentorship) => ({
              key: mentorship.id,
              title: `${mentorship.mentor.name} -> ${mentorship.mentee.name}`,
              meta: `${mentorship.status} · ${mentorship._count.reviews} reviews`,
              body: mentorship.focusAreas.join(", ") || "No focus areas",
            }))}
          />
        </Panel>

        <Panel title="Reviews" subtitle="Review workflow">
          <List
            items={reviews.map((review) => ({
              key: review.id,
              title: review.title,
              meta: `${review.status} · reviewers: ${review.assignments.map((entry) => entry.reviewer.name).join(", ")}`,
              body:
                review.summary ??
                review.issue?.title ??
                `${review.mentorship?.mentor.name} mentoring ${review.mentorship?.mentee.name}`,
            }))}
          />
        </Panel>

        <Panel title="ADRs" subtitle="Architecture history">
          <form onSubmit={handleCreateAdr} style={stackStyle}>
            <input
              style={inputStyle}
              placeholder="ADR title"
              value={adrForm.title}
              onChange={(e) => setAdrForm((prev) => ({ ...prev, title: e.target.value }))}
            />
            <textarea
              style={{ ...inputStyle, minHeight: 72 }}
              placeholder="Context"
              value={adrForm.context}
              onChange={(e) => setAdrForm((prev) => ({ ...prev, context: e.target.value }))}
            />
            <textarea
              style={{ ...inputStyle, minHeight: 72 }}
              placeholder="Decision"
              value={adrForm.decision}
              onChange={(e) => setAdrForm((prev) => ({ ...prev, decision: e.target.value }))}
            />
            <textarea
              style={{ ...inputStyle, minHeight: 72 }}
              placeholder="Consequences"
              value={adrForm.consequences}
              onChange={(e) =>
                setAdrForm((prev) => ({ ...prev, consequences: e.target.value }))
              }
            />
            <button style={buttonStyle} disabled={submitting || !currentProjectId}>
              Create ADR
            </button>
          </form>
          <List
            items={adrs.map((adr) => ({
              key: adr.id,
              title: `ADR ${adr.number} · ${adr.title}`,
              meta: `${adr.status}${adr.project ? ` · ${adr.project.key}` : ""}`,
              body: adr.decision,
            }))}
          />
        </Panel>
      </section>
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main style={{ maxWidth: 1440, margin: "0 auto", padding: "32px 24px 80px" }}>
      <div style={{ marginBottom: 24 }}>
        <p style={{ ...mutedStyle, textTransform: "uppercase", letterSpacing: "0.12em" }}>Phase 5</p>
        <h1 style={{ fontSize: 44, margin: "10px 0 8px" }}>{title}</h1>
        <p style={{ ...mutedStyle, maxWidth: 860 }}>
          Live engineering delivery dashboard for projects, issues, mentorships, reviews, and ADRs.
        </p>
      </div>
      {children}
    </main>
  );
}

function HealthBlock({ health }: { health: { database: string; redis: string } | null }) {
  return (
    <div style={{ marginTop: 16, padding: 14, borderRadius: 12, background: "#162035" }}>
      <strong>Health</strong>
      <div style={{ marginTop: 8, display: "flex", gap: 12, flexWrap: "wrap" }}>
        <span>DB: {health?.database ?? "down"}</span>
        <span>Redis: {health?.redis ?? "down"}</span>
      </div>
    </div>
  );
}

function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section style={cardStyle}>
      <h2 style={h2Style}>{title}</h2>
      {subtitle ? <p style={mutedStyle}>{subtitle}</p> : null}
      {children}
    </section>
  );
}

function List({
  items,
}: {
  items: Array<{ key: string; title: string; meta: string; body: string }>;
}) {
  if (!items.length) {
    return <p style={mutedStyle}>Nothing here yet.</p>;
  }

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {items.map((item) => (
        <article key={item.key} style={itemCardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <strong>{item.title}</strong>
            <span style={mutedStyle}>{item.meta}</span>
          </div>
          <p style={{ margin: "8px 0 0", color: "#d9e3f7", lineHeight: 1.5 }}>{item.body}</p>
        </article>
      ))}
    </div>
  );
}

const cardStyle: CSSProperties = {
  padding: 20,
  borderRadius: 18,
  border: "1px solid #22314f",
  background: "#111a2c",
  boxShadow: "0 8px 28px rgba(0,0,0,0.22)",
};

const itemCardStyle: CSSProperties = {
  padding: 14,
  borderRadius: 14,
  background: "#162035",
  border: "1px solid #22314f",
};

const h2Style: CSSProperties = {
  margin: "0 0 8px",
  fontSize: 18,
};

const mutedStyle: CSSProperties = {
  margin: 0,
  color: "#97a8c6",
  lineHeight: 1.5,
};

const labelStyle: CSSProperties = {
  display: "grid",
  gap: 8,
  fontSize: 14,
};

const inputStyle: CSSProperties = {
  width: "100%",
  borderRadius: 12,
  border: "1px solid #304362",
  background: "#0d1525",
  color: "#ecf2ff",
  padding: "12px 14px",
  boxSizing: "border-box",
};

const buttonStyle: CSSProperties = {
  borderRadius: 12,
  border: "1px solid #3c78ff",
  background: "#1d5fff",
  color: "white",
  padding: "12px 16px",
  cursor: "pointer",
};

const stackStyle: CSSProperties = {
  display: "grid",
  gap: 12,
};

const topGridStyle: CSSProperties = {
  display: "grid",
  gap: 20,
  gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
  marginBottom: 20,
};

const gridStyle: CSSProperties = {
  display: "grid",
  gap: 20,
  gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
};

const errorStyle: CSSProperties = {
  color: "#ff9fa4",
  marginTop: 12,
};
