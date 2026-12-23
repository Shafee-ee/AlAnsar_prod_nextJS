"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useRouter, useSearchParams } from "next/navigation";
import { ROLE } from "@/lib/roles";
import { canEditAssignedAnswer, isRejectedAnswer, isRejectedQuestion } from "@/lib/qnaWorkflow";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { clientUuid } from "@/lib/clientUuid";
import { mobileReturnTo } from "@/app/app/features/auth/mobileAuthNavigation";
import { ConfirmationDialog } from "@/components/hijri-admin/controls";

const adminSections = ["Overview", "Pending questions", "Approved / unassigned", "Assigned questions", "Answers awaiting review", "Revision requests", "Rejected questions", "Ustaad workload", "Published Q&A", "Notifications"];

const statusLabel = { pending_review: "Pending review", rejected: "Rejected", approved: "Approved", assigned: "Assigned", answer_submitted: "Awaiting admin review", revision_requested: "Revision requested", published: "Published" };

export default function WorkflowDashboard({ audience = "user" }) {
  const session = useAuth();
  return <WorkflowDashboardSession key={`${session.user?.uid ?? ""}:${session.role ?? ""}`} audience={audience} session={session} />;
}

function WorkflowDashboardSession({ audience, session }) {
  const { user, role, loading, authReady, sendVerificationEmail, refreshSession } = session;
  const router = useRouter();
  const searchParams = useSearchParams();
  const [data, setData] = useState({ questions: [], notifications: [], accounts: [], unreadCount: 0, summary: { questions: 0, awaitingReview: 0 } });
  const [audit, setAudit] = useState([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditPagination, setAuditPagination] = useState({ page: 1, totalPages: 0, totalCount: 0 });
  const [section, setSection] = useState("Overview");
  const [page, setPage] = useState(1);
  const [queueStatus, setQueueStatus] = useState("");
  const [queueAnswerStatus, setQueueAnswerStatus] = useState("");
  const [pagination, setPagination] = useState({ page: 1, pageSize: 25, totalCount: 0, totalPages: 0 });
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const operationIds = useRef({});
  const elevated = role === ROLE.ADMIN || role === ROLE.SUPERADMIN;
  const rootRole = audience === "admin" ? elevated : audience === "ustaad" ? role === ROLE.USTAAD || role === ROLE.SUPERADMIN : audience === "user" ? !!role : false;

  useEffect(() => {
    const requestedSection = searchParams.get("section");
    if (requestedSection === "My questions" || requestedSection === "Saved content") {
      setSection(requestedSection);
    }
  }, [searchParams]);

  const request = useCallback(async (url, method = "GET", body) => {
    const response = await authenticatedFetch(url, {
      method,
      ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    }, user);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Request failed");
    return result;
  }, [user]);
  const refresh = useCallback(async (requestedPage = page) => {
    if (!user) return;
    const params = new URLSearchParams({ page: String(requestedPage), pageSize: "25" });
    if (queueStatus) params.set("status", queueStatus);
    if (queueAnswerStatus) params.set("answerStatus", queueAnswerStatus);
    const [workflow, notices] = await Promise.all([request(`/api/workflow?${params}`), request("/api/workflow?notifications=true")]);
    setData({ ...workflow, notifications: notices.notifications || [], unreadCount: notices.unreadCount || 0 });
    setPagination(workflow.pagination || { page: requestedPage, pageSize: 25, totalCount: 0, totalPages: 0 });
  }, [page, queueAnswerStatus, queueStatus, request, user]);
  useEffect(() => { if (authReady && user && rootRole && (!elevated || user.emailVerified === true)) refresh().catch((e) => setMessage(e.message)); }, [authReady, user, rootRole, refresh, elevated]);
  useEffect(() => { if (section === "Audit history" && role === ROLE.SUPERADMIN) request(`/api/workflow?audit=true&page=${auditPage}&pageSize=25`).then((result) => { setAudit(result.audit || []); setAuditPagination(result.pagination || { page: auditPage, totalPages: 0, totalCount: 0 }); }).catch((e) => setMessage(e.message)); }, [section, role, request, auditPage]);
  useEffect(() => { if (authReady && (!user || !rootRole)) router.replace("/login"); }, [authReady, user, rootRole, router]);

  const visible = useMemo(() => {
    const allQuestions = data.questions || [];
    if (audience === "admin" && section === "Rejected questions") return allQuestions.filter(isRejectedQuestion);
    const questions = allQuestions.filter((q) => audience !== "admin" || !isRejectedQuestion(q));
    if (section === "Pending questions") return questions.filter((q) => q.status === "pending_review");
    if (section === "Approved / unassigned") return questions.filter((q) => q.status === "approved");
    if (section === "Assigned questions") return questions.filter((q) => (audience === "admin" ? ["assigned", "revision_requested", "answer_submitted"].includes(q.status) || (q.status === "rejected" && q.answer_status === "rejected") : q.assigneeUid === user?.uid && ["assigned", "revision_requested", "answer_submitted", "rejected"].includes(q.status)));
    if (section === "Draft answers") return questions.filter((q) => q.assigneeUid === user?.uid && q.answer_status === "draft");
    if (section === "Awaiting answer") return questions.filter((q) => q.assigneeUid === user?.uid && q.status === "assigned" && q.answer_status !== "draft");
    if (section === "Submitted answers") return questions.filter((q) => q.assigneeUid === user?.uid && ["answer_submitted", "published", "rejected"].includes(q.status));
    if (section === "Answer history") return questions.filter((q) => q.assigneeUid === user?.uid && q.answer_status);
    if (section === "Answers awaiting review") return questions.filter((q) => q.status === "answer_submitted");
    if (section === "Revision requests") return questions.filter((q) => q.status === "revision_requested");
    if (section === "Published Q&A") return questions.filter((q) => q.status === "published");
    if (audience === "user") return questions;
    return questions;
  }, [data.questions, section, audience, user]);
  const navSections = audience === "admin" ? adminSections : audience === "ustaad" ? ["Overview", "Assigned questions", "Awaiting answer", "Draft answers", "Submitted answers", "Revision requests", "Answer history", "Notifications"] : ["Overview", "My questions", "Notifications", "Saved content"];

  function selectSection(nextSection) {
    setSection(nextSection);
    setSelected(null);
    setPage(1);
    if (nextSection === "Audit history") setAuditPage(1);
    const filters = {
      "Pending questions": ["pending_review", ""],
      "Approved / unassigned": ["approved", ""],
      "Assigned questions": ["assigned,revision_requested,answer_submitted,rejected", ""],
      "Answers awaiting review": ["answer_submitted", ""],
      "Revision requests": ["revision_requested", ""],
      "Rejected questions": ["rejected", ""],
      "Published Q&A": ["published", ""],
      "Draft answers": ["assigned", "draft"],
      "Awaiting answer": ["assigned", ""],
      "Submitted answers": ["answer_submitted,published,rejected", ""],
      "Answer history": ["assigned,answer_submitted,revision_requested,published,approved,rejected", ""],
    };
    const [status, answerStatus] = filters[nextSection] || ["", ""];
    setQueueStatus(status);
    setQueueAnswerStatus(answerStatus);
  }

  async function act(action, fields = {}, options = {}) {
    if (!selected) return;
    setBusy(true); setMessage("");
    const operationKey = `${selected.id}:${action}`;
    operationIds.current[operationKey] ||= clientUuid();
    try {
      const result = await request("/api/workflow", "POST", { action, questionId: selected.id, expectedVersion: selected.workflowRevision, operationId: operationIds.current[operationKey], ...fields });
      if (action === "reject-question") {
        setData((current) => ({ ...current, questions: current.questions.filter((question) => question.id !== selected.id) }));
      }
      await refresh();
      delete operationIds.current[operationKey];
      if (options.keepOpen) {
        if (result.question) setSelected(result.question);
      } else setSelected(null);
      setMessage("Saved successfully.");
    }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  async function notifyRead(item) { try { await request("/api/workflow", "POST", { action: "mark-read", notificationId: item.id }); await refresh(); } catch (e) { setMessage(e.message); } }
  async function markAllRead() { try { await request("/api/workflow", "POST", { action: "mark-all-read" }); await refresh(); } catch (e) { setMessage(e.message); } }
  async function openNotification(item) {
    try {
      if (!item.questionId) {
        const { destination } = await request("/api/notifications", "POST", { action: "open", id: item.id });
        if (destination?.split("?")[0] === "/app/staff/moon-sighting") router.push("/admin/calendar");
        else if (destination === "/app/calendar") router.push("/calendar");
        else if (destination && mobileReturnTo(destination) === destination) router.push(destination);
        else { await refresh(); setMessage("The linked item is unavailable."); }
        return;
      }
      const result = await request(`/api/workflow?questionId=${encodeURIComponent(item.questionId)}`);
      setSelected(result.question);
      if (!item.read) await request("/api/workflow", "POST", { action: "mark-read", notificationId: item.id });
      await refresh();
    } catch (error) { setMessage(error.message); }
  }

  if (loading || !authReady || !rootRole) return <main className="p-10 text-center">Loading dashboard…</main>;
  if (elevated && user.emailVerified !== true) {
    return <EmailVerificationPanel sendVerificationEmail={sendVerificationEmail} refreshSession={refreshSession} />;
  }
  return <main className="min-h-screen bg-slate-50 px-4 py-8 md:px-8">
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-semibold uppercase tracking-wide text-blue-700">Al Ansar Weekly</p><h1 className="mt-1 text-3xl font-bold text-slate-900">{audience === "admin" ? (role === ROLE.SUPERADMIN ? "Superadmin dashboard" : "Admin dashboard") : audience === "ustaad" ? "Ustaad dashboard" : "My questions"}</h1><p className="mt-2 text-slate-600">Manage questions, answers, and workflow updates.</p></div><button className="rounded-lg border bg-white px-4 py-2" onClick={() => refresh()}>Refresh</button></div>
      {message && <p role="status" className="mb-4 rounded-lg bg-blue-50 p-3 text-blue-900">{message}</p>}
      <div className="grid gap-5 lg:grid-cols-[230px_1fr]"><nav className="flex gap-2 overflow-x-auto rounded-xl bg-white p-3 shadow-sm lg:flex-col">{navSections.map((s) => <button key={s} onClick={() => selectSection(s)} className={`shrink-0 rounded-lg px-3 py-2 text-left text-sm ${section === s ? "bg-blue-700 text-white" : "text-slate-700 hover:bg-slate-100"}`}>{s}</button>)}{elevated && <button onClick={() => selectSection("Accounts")} className="rounded-lg px-3 py-2 text-left text-sm">{role === ROLE.SUPERADMIN ? "Manage accounts" : "Manage Ustaads"}</button>}{role === ROLE.SUPERADMIN && <button onClick={() => selectSection("Audit history")} className="rounded-lg px-3 py-2 text-left text-sm">Audit history</button>}</nav>
        <section className="min-w-0">
          {section === "Notifications" && <div className="space-y-3">{!!data.unreadCount && <div className="flex justify-end"><button onClick={markAllRead} className="rounded-lg border bg-white px-3 py-2 text-sm hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700">Mark all as read</button></div>}{data.notifications.map((n) => <article key={n.id} className={`rounded-xl border p-4 ${n.read ? "bg-white" : "bg-blue-50"}`}><button onClick={() => openNotification(n)} className="block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"><b>{n.title}</b><p className="mt-1 text-sm text-slate-600">{n.body}</p><span className="mt-2 inline-block text-xs font-medium text-blue-800">{n.questionId ? "Open question" : "Open notification"}</span></button>{!n.read && <button onClick={() => notifyRead(n)} className="mt-2 text-xs text-slate-600 underline">Mark as read</button>}</article>)}{!data.notifications.length && <Empty text="No notifications yet."/>}</div>}
          {section === "Saved content" && <div className="rounded-xl bg-white p-6"><h2 className="text-xl font-semibold">Saved content</h2><p className="mt-2 text-slate-600">Your saved Q&A and bookmarks will appear here.</p></div>}
          {section === "Accounts" && elevated && <AccountsPanel accounts={data.accounts} role={role} currentUid={user.uid} request={request} refresh={refresh} setMessage={setMessage}/>}
          {section === "Audit history" && role === ROLE.SUPERADMIN && <div className="space-y-3">{audit.map((item) => <article key={item.id} className="rounded-xl bg-white p-4"><strong>{item.event}</strong><p className="text-sm text-slate-600">By {item.actorUid} · Target {item.targetUid}{item.details?.email ? ` · ${item.details.email}` : ""}{item.details?.role ? ` · role: ${item.details.role}` : ""}{item.details?.status ? ` · status: ${item.details.status}` : ""}</p></article>)}{auditPagination.totalPages > 1 && <div className="flex items-center justify-between rounded-xl bg-white p-3"><button disabled={auditPage <= 1} onClick={() => setAuditPage((value) => value - 1)} className="rounded border px-3 py-2 disabled:opacity-40">Previous</button><span className="text-sm">Page {auditPage} of {auditPagination.totalPages} · {auditPagination.totalCount} events</span><button disabled={auditPage >= auditPagination.totalPages} onClick={() => setAuditPage((value) => value + 1)} className="rounded border px-3 py-2 disabled:opacity-40">Next</button></div>}{!audit.length && <Empty text="No audit events recorded yet."/>}</div>}
          {section === "Ustaad workload" && audience === "admin" && <div className="space-y-3">{data.accounts.filter((a) => a.role === "ustaad").map((a) => <div key={a.uid} className="flex justify-between rounded-xl bg-white p-4"><span>{a.displayName || a.email}</span><strong>{data.workloads?.[a.uid] || 0} active assignments</strong></div>)}</div>}
          {section !== "Notifications" && section !== "Saved content" && section !== "Accounts" && section !== "Audit history" && section !== "Ustaad workload" && <>
            {section === "Overview" && <div className="mb-4 grid gap-3 sm:grid-cols-3"><button type="button" onClick={() => selectSection("Overview")} className="rounded-xl bg-white p-4 text-left shadow-sm transition hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"><p className="text-sm text-slate-500">Questions</p><p className="mt-1 text-2xl font-bold">{data.summary?.questions ?? pagination.totalCount}</p></button><button type="button" onClick={() => selectSection("Notifications")} className="rounded-xl bg-white p-4 text-left shadow-sm transition hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"><p className="text-sm text-slate-500">Unread notifications</p><p className="mt-1 text-2xl font-bold">{data.unreadCount}</p></button><button type="button" onClick={() => selectSection(audience === "admin" ? "Answers awaiting review" : audience === "ustaad" ? "Submitted answers" : "My questions")} className="rounded-xl bg-white p-4 text-left shadow-sm transition hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"><p className="text-sm text-slate-500">Awaiting review</p><p className="mt-1 text-2xl font-bold">{data.summary?.awaitingReview ?? 0}</p></button></div>}
            <div className="space-y-3">{visible.map((q) => <article key={q.id} className="rounded-xl border bg-white p-4 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase text-blue-700">{q.status === "rejected" && q.answer_status === "rejected" ? "Answer rejected" : statusLabel[q.status] || q.status}</p><h3 className="mt-1 whitespace-pre-wrap font-semibold text-slate-900">{q.question_original_exact || q.question_original}</h3>{section === "Rejected questions" && q.rejectionReason && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-red-50 p-3 text-sm text-red-900">Rejection reason: {q.rejectionReason}</p>}{q.question_corrected_en && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">Corrected (EN): {q.question_corrected_en}</p>}{q.question_corrected_kn && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">Corrected (KN): {q.question_corrected_kn}</p>}{q.answer_en && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{q.answer_en}</p>}{q.answer_kn && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{q.answer_kn}</p>}<p className="mt-2 text-xs text-slate-500">{q.name || "Anonymous"}{q.email ? ` · ${q.email}` : ""}{q.phone ? ` · ${q.phone}` : ""}</p></div><button onClick={() => setSelected(q)} className="rounded-lg border px-3 py-2 text-sm">Open</button></div></article>)}{(section !== "Overview" && !visible.length) && <Empty text="Nothing in this section right now."/>}</div>
            {pagination.totalPages > 1 && <div className="mt-5 flex items-center justify-between rounded-xl bg-white p-3"><button disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded border px-3 py-2 disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {page} of {pagination.totalPages} · {pagination.totalCount} questions</span><button disabled={page >= pagination.totalPages} onClick={() => setPage((value) => Math.min(pagination.totalPages, value + 1))} className="rounded border px-3 py-2 disabled:opacity-40">Next</button></div>}
          </>}
        </section></div>
      {selected && <QuestionModal key={selected.id} q={selected} role={role} currentUserUid={user?.uid} accounts={data.accounts} busy={busy} close={() => setSelected(null)} act={act} request={request} setMessage={setMessage} />}
    </div>
  </main>;
}

function EmailVerificationPanel({ sendVerificationEmail, refreshSession }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action, success) {
    setBusy(true);
    try { await action(); setMessage(success); }
    catch { setMessage("Unable to complete email verification. Try again."); }
    finally { setBusy(false); }
  }
  return <main className="min-h-screen bg-slate-50 px-4 py-8 md:px-8"><div className="mx-auto max-w-xl rounded-xl bg-white p-6 shadow-sm">
    <h1 className="text-2xl font-bold text-slate-900">Verify your email for staff access</h1>
    <p className="mt-3 text-slate-600">Admin and Superadmin tools require a verified email address. Verify the email, then refresh this page.</p>
    {message && <p role="status" className="mt-4 rounded-lg bg-blue-50 p-3 text-blue-900">{message}</p>}
    <div className="mt-5 flex flex-wrap gap-3"><button type="button" disabled={busy} onClick={() => void run(sendVerificationEmail, "Verification email sent.")} className="rounded-lg border border-blue-700 px-4 py-2 font-semibold text-blue-800 disabled:opacity-50">Send verification email</button><button type="button" disabled={busy} onClick={() => void run(refreshSession, "Verification status refreshed.")} className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-50">Refresh verification status</button></div>
  </div></main>;
}

function Empty({ text }) { return <div className="rounded-xl bg-white p-8 text-center text-slate-500">{text}</div>; }

function AccountsPanel({ accounts, role, currentUid, request, refresh, setMessage }) {
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [working, setWorking] = useState(false);
  const [search, setSearch] = useState("");
  const [pendingRoleChange, setPendingRoleChange] = useState(null);
  const [accountPage, setAccountPage] = useState(1);
  const [accountData, setAccountData] = useState(null);
  const [accountRevision, setAccountRevision] = useState(0);
  const isSuperadmin = role === ROLE.SUPERADMIN;
  useEffect(() => {
    if (!isSuperadmin) return undefined;
    let active = true;
    const query = new URLSearchParams({ accounts: "true", page: String(accountPage), pageSize: "10" });
    if (search.trim()) query.set("search", search.trim());
    request(`/api/workflow?${query}`).then((result) => {
      if (active) setAccountData(result);
    }).catch((error) => {
      if (active) setMessage(error.message);
    });
    return () => { active = false; };
  }, [accountPage, accountRevision, isSuperadmin, request, search, setMessage]);
  async function create(event) { event.preventDefault(); setWorking(true); try { await request("/api/workflow", "POST", { action: "create-ustaad", displayName: name, email }); setName(""); setEmail(""); await refresh(); setAccountRevision((value) => value + 1); setMessage("Ustaad account created; invitation email sent if email delivery is available."); } catch(e) { setMessage(e.message); } finally { setWorking(false); } }
  const filteredAccounts = accounts.filter((account) => account.role === ROLE.USTAAD && `${account.displayName || ""} ${account.email || ""} ${account.role || ""}`.toLowerCase().includes(search.toLowerCase()));
  const visibleAccounts = isSuperadmin ? accountData?.accounts || [] : filteredAccounts;
  async function change(action, uid, fields = {}) {
    setWorking(true);
    setMessage("");
    try {
      await request("/api/workflow", "POST", { action, uid, ...fields });
      setAccountRevision((value) => value + 1);
      setMessage("Account access updated.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      await refresh().catch((error) => setMessage(error.message));
      setWorking(false);
    }
  }
  async function confirmRoleChange() {
    if (!pendingRoleChange) return;
    const next = pendingRoleChange;
    setPendingRoleChange(null);
    await change("account-role", next.uid, { role: next.role });
  }
  return <>
  <div className="space-y-4">
    <form onSubmit={create} className="grid gap-2 rounded-xl bg-white p-4 sm:grid-cols-[1fr_1fr_auto]">
      <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ustaad name" className="rounded border p-2"/>
      <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className="rounded border p-2"/>
      <button disabled={working} className="rounded bg-blue-700 px-4 py-2 text-white">Create Ustaad</button>
    </form>
    <input value={search} onChange={(e) => { setSearch(e.target.value); if (isSuperadmin) setAccountPage(1); }} placeholder={isSuperadmin ? "Find user, Ustaad, or admin by name/email" : "Find Ustaad by name/email"} className="w-full rounded-lg border bg-white p-3"/>
    {isSuperadmin && !accountData ? <p className="rounded-xl bg-white p-4 text-slate-600">Loading accounts…</p> : visibleAccounts.map((account) => {
      const manageable = account.uid !== currentUid && account.role !== ROLE.SUPERADMIN;
      return <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4" key={account.uid}>
        <span>{account.displayName || account.email || account.uid}
          <small className="ml-2 text-slate-500">{account.role} · {account.status}</small>
        </span>
        {manageable && (account.sessionRevocationPending
          ? <button disabled={working} className="rounded border px-3 py-2" onClick={() => change("account-retry-session", account.uid)}>Retry session revocation</button>
          : <div className="flex gap-2">
            {isSuperadmin && <form key={account.role} className="flex gap-2" onSubmit={(event) => {
              event.preventDefault();
              setPendingRoleChange({
                uid: account.uid,
                email: account.email,
                role: new FormData(event.currentTarget).get("role"),
              });
            }}>
              <select aria-label="Account role" name="role" defaultValue={account.role} className="rounded border p-2">
                <option value="user">User</option><option value="ustaad">Ustaad</option><option value="admin">Admin</option>
              </select>
              <button disabled={working} className="rounded bg-blue-700 px-3 py-2 text-white">Save role</button>
            </form>}
            <button disabled={working} className="rounded border px-3 py-2" onClick={() => change("account-status", account.uid, {
              status: account.status === "active" ? "inactive" : "active",
            })}>{account.status === "active" ? "Deactivate" : "Activate"}</button>
          </div>)}
      </div>;
    })}
    {isSuperadmin && accountData?.pagination?.totalPages > 1 && <div className="flex items-center justify-between rounded-xl bg-white p-3">
      <button disabled={accountPage <= 1 || working} onClick={() => setAccountPage((value) => value - 1)} className="rounded border px-3 py-2 disabled:opacity-40">Previous</button>
      <span className="text-sm text-slate-600">Page {accountPage} of {accountData.pagination.totalPages} · {accountData.pagination.totalCount} accounts</span>
      <button disabled={accountPage >= accountData.pagination.totalPages || working} onClick={() => setAccountPage((value) => value + 1)} className="rounded border px-3 py-2 disabled:opacity-40">Next</button>
    </div>}
  </div>
  {pendingRoleChange && <ConfirmationDialog
    question={{
      title: "Confirm role change",
      message: `Change ${pendingRoleChange.email || "this account"} to ${pendingRoleChange.role}? Existing sessions will be revoked.`,
      confirmLabel: "Change role",
    }}
    onCancel={() => setPendingRoleChange(null)}
    onConfirm={confirmRoleChange}
    confirmDisabled={working}
  />}
  </>;
}

function QuestionModal({ q, role, currentUserUid, accounts, busy, close, act, request, setMessage }) {
  const [correctedEn, setCorrectedEn] = useState(q.question_corrected_en || q.question_en || q.question_corrected || q.question_original || "");
  const [correctedKn, setCorrectedKn] = useState(q.question_corrected_kn || q.question_kn || q.question_corrected || q.question_original || "");
  const [en, setEn] = useState(q.answer_en || ""); const [kn, setKn] = useState(q.answer_kn || ""); const [note, setNote] = useState(""); const [target, setTarget] = useState(q.assigneeUid || "");
  const [answerLanguage, setAnswerLanguage] = useState(q.answer_language || "");
  const [translationSource, setTranslationSource] = useState(q.answer_language || "");
  const [recoveryConfirmation, setRecoveryConfirmation] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPagination, setHistoryPagination] = useState({ page: 1, totalPages: 0, totalCount: 0 });
  const isAdmin = role === ROLE.ADMIN || role === ROLE.SUPERADMIN;
  const assignedEditor = (role === ROLE.USTAAD || role === ROLE.SUPERADMIN) && q.assigneeUid === currentUserUid;
  const pendingQuestion = q.status === "pending_review";
  const approvedUnassigned = q.accountWorkflow === true && q.status === "approved" && !q.assigneeUid;
  const rejectedAnswer = isRejectedAnswer(q);
  const answerEditable = assignedEditor && canEditAssignedAnswer(q);
  useEffect(() => { if (role === ROLE.USER) return; request(`/api/workflow?history=${encodeURIComponent(q.id)}&page=${historyPage}&pageSize=20`).then((d) => { setHistory(d.history || []); setHistoryPagination(d.pagination || { page: historyPage, totalPages: 0, totalCount: 0 }); }).catch(() => {}); }, [q.id, historyPage, request, role]);
  async function translate() {
    if (!["en", "kn"].includes(translationSource)) return setMessage("Select the source language before translating.");
    const input = translationSource === "en" ? en : kn;
    const targetHasText = translationSource === "en" ? kn.trim() : en.trim();
    if (!input.trim()) return setMessage("Write an answer in the selected source language first.");
    if (targetHasText) return setMessage("The other language field already has content. Clear it before translating so existing text is preserved.");
    try { const result = await request("/api/translate", "POST", { text: input, sourceLang: translationSource }); if (!result.translated) throw new Error("Translation unavailable"); setAnswerLanguage(translationSource); if (translationSource === "en") setKn(result.translated); else setEn(result.translated); }
    catch (e) { setMessage(e.message); }
  }
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-3 md:p-8"><div className="mx-auto my-4 max-w-3xl rounded-2xl bg-white p-5 shadow-xl md:p-7"><div className="flex justify-between"><h2 className="text-xl font-bold">Question workflow</h2><button onClick={close} className="text-2xl">×</button></div><label className="mt-5 block text-sm font-semibold">Original question (preserved)</label><div className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-100 p-3">{q.question_original_exact || q.question_original}</div>
    {(pendingQuestion || answerEditable || (isAdmin && q.status === "answer_submitted")) && <><label className="mt-4 block text-sm font-semibold">Corrected question — English</label><textarea value={correctedEn} onChange={(e) => setCorrectedEn(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border p-3"/><label className="mt-4 block text-sm font-semibold">Corrected question — Kannada</label><textarea value={correctedKn} onChange={(e) => setCorrectedKn(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border p-3"/><p className="mt-1 text-xs text-slate-600">The original question remains unchanged.</p></>}
    {pendingQuestion && isAdmin && <div className="mt-5 flex flex-wrap gap-2"><button disabled={busy} onClick={() => act("save-question", { questionCorrectedEn: correctedEn, questionCorrectedKn: correctedKn }, { keepOpen: true })} className="rounded border px-3 py-2">Save Changes</button><button disabled={busy} onClick={() => act("approve-question", { questionCorrectedEn: correctedEn, questionCorrectedKn: correctedKn })} className="rounded bg-emerald-700 px-3 py-2 text-white">Approve question</button><button disabled={busy} onClick={() => act("reject-question", { reason: note })} className="rounded bg-red-700 px-3 py-2 text-white">Reject question</button><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Rejection reason" className="rounded border p-2"/></div>}
    {answerEditable && <><label className="mt-4 block text-sm font-semibold">Answer — English</label><textarea value={en} onChange={(e) => setEn(e.target.value)} rows={6} className="mt-1 w-full rounded-lg border p-3"/><label className="mt-4 block text-sm font-semibold">Answer — Kannada</label><textarea value={kn} onChange={(e) => setKn(e.target.value)} rows={6} className="mt-1 w-full rounded-lg border p-3"/><label className="mt-3 block text-sm font-semibold">Preferred answer language</label><select value={translationSource} onChange={(e) => { setTranslationSource(e.target.value); setAnswerLanguage(e.target.value); }} className="mt-1 rounded-lg border p-2"><option value="">Select answer language</option><option value="en">English</option><option value="kn">Kannada</option></select><button onClick={translate} className="ml-2 mt-2 rounded-lg border px-3 py-2">Translate selected answer</button><p className="mt-2 text-xs text-amber-800">Machine translation must be reviewed by a human before submission or publication.</p><div className="mt-5 flex flex-wrap gap-2"><button disabled={busy} onClick={() => act("save-answer", { questionCorrectedEn: correctedEn, questionCorrectedKn: correctedKn, answerEn: en, answerKn: kn, answerLanguage })} className="rounded border px-3 py-2">Save draft</button><button disabled={busy} onClick={() => act("submit-answer", { questionCorrectedEn: correctedEn, questionCorrectedKn: correctedKn, answerEn: en, answerKn: kn, answerLanguage })} className="rounded bg-blue-700 px-3 py-2 text-white">{role === ROLE.SUPERADMIN ? "Publish answer" : "Submit for review"}</button></div></>}
    {(isAdmin && (["approved", "assigned", "revision_requested"].includes(q.status) || rejectedAnswer)) && <div className="mt-5 flex gap-2"><select value={target} onChange={(e) => setTarget(e.target.value)} className="min-w-0 flex-1 rounded border p-2"><option value="">{role === ROLE.SUPERADMIN ? "Assign to Ustaad or yourself" : "Assign to Ustaad"}</option>{accounts.filter((a) => (a.role === "ustaad" || (role === ROLE.SUPERADMIN && a.uid === currentUserUid)) && a.status === "active" && !a.sessionRevocationPending).map((a) => <option key={a.uid} value={a.uid}>{a.displayName || a.email}{a.uid === currentUserUid ? " (you)" : ""}</option>)}</select><button disabled={busy || !target || (["assigned", "revision_requested"].includes(q.status) && target === q.assigneeUid)} onClick={() => act("assign", { assigneeUid: target })} className="rounded bg-blue-700 px-3 py-2 text-white">{q.assigneeUid ? "Reassign" : "Assign"}</button></div>}
    {isAdmin && approvedUnassigned && <div className="mt-5 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <h3 className="text-sm font-semibold">Approval recovery</h3>
      <button disabled={busy} onClick={() => act("return-to-review")} className="rounded border bg-white px-3 py-2 text-sm font-medium">Return to review</button>
      <label className="block text-sm font-semibold" htmlFor="approved-question-rejection-reason">Rejection reason</label>
      <textarea id="approved-question-rejection-reason" value={note} onChange={(event) => setNote(event.target.value)} rows={3} className="w-full rounded-lg border p-3" />
      <button disabled={busy || !note.trim()} onClick={() => setRecoveryConfirmation(true)} className="rounded bg-red-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Reject question</button>
    </div>}
    {isAdmin && q.status === "answer_submitted" && <><label className="mt-4 block text-sm font-semibold">Review comments</label><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border p-3" placeholder="Required for revision or rejection"/><div className="mt-4 flex flex-wrap gap-2"><button disabled={busy} onClick={() => act("edit-submission", { questionCorrectedEn: correctedEn, questionCorrectedKn: correctedKn, answerEn: en, answerKn: kn })} className="rounded border px-3 py-2">Save edits</button><button disabled={busy} onClick={() => act("request-revision", { reason: note })} className="rounded bg-amber-600 px-3 py-2 text-white">Request revision</button><button disabled={busy} onClick={() => act("reject-answer", { reason: note })} className="rounded bg-red-700 px-3 py-2 text-white">Reject answer</button><button disabled={busy} onClick={() => act("publish", { questionCorrectedEn: correctedEn, questionCorrectedKn: correctedKn, answerEn: en, answerKn: kn })} className="rounded bg-emerald-700 px-3 py-2 text-white">Approve &amp; publish</button></div></>}
    {q.answer_status === "revision_requested" && <p className="mt-4 rounded bg-amber-50 p-3">Admin comment: {q.revisionComment}</p>}{q.answer_status === "rejected" && <p className="mt-4 rounded bg-red-50 p-3">Answer rejected: {q.revisionComment}</p>}{q.status === "rejected" && q.answer_status !== "rejected" && q.rejectionReason && <p className="mt-4 rounded bg-red-50 p-3">Question rejected: {q.rejectionReason}</p>}
    {recoveryConfirmation && <ConfirmationDialog question={{ title: "Reject question", message: "This question will be rejected. The reason may be shared with the submitter.", confirmLabel: "Reject question" }} cancelLabel="Cancel" confirmDisabled={busy} onCancel={() => setRecoveryConfirmation(false)} onConfirm={() => { setRecoveryConfirmation(false); act("reject-question", { reason: note.trim() }); }} />}
    {role !== ROLE.USER && <div className="mt-6 border-t pt-4"><h3 className="font-semibold">Workflow history</h3>{history.map((item) => <p key={item.id} className="mt-2 text-sm text-slate-600">{item.event === "returned_to_review" ? "Returned to review" : item.event}{item.details?.reason ? ` — ${item.details.reason}` : ""}</p>)}{historyPagination.totalPages > 1 && <div className="mt-3 flex items-center justify-between"><button disabled={historyPage <= 1} onClick={() => setHistoryPage((value) => value - 1)} className="rounded border px-3 py-1 disabled:opacity-40">Previous</button><span className="text-xs">Page {historyPage} of {historyPagination.totalPages} · {historyPagination.totalCount} events</span><button disabled={historyPage >= historyPagination.totalPages} onClick={() => setHistoryPage((value) => value + 1)} className="rounded border px-3 py-1 disabled:opacity-40">Next</button></div>}</div>}
  </div></div>;
}
