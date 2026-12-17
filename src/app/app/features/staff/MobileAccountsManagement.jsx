"use client";

import { useEffect, useState } from "react";
import { ConfirmationDialog } from "@/components/hijri-admin/controls";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { ROLE } from "@/lib/roles";
import { useAppLanguage } from "../../AppLanguageContext";
import StaffDashboardLayout from "./StaffDashboardLayout";
import { staffCopy } from "./staffCopy";
import { staffInput, staffPanel, staffPrimary } from "./StaffWorkflowUI";

const roles = [ROLE.USER, ROLE.USTAAD, ROLE.ADMIN];
const copy = {
  en: {
    title: "Accounts Management",
    search: "Search by name, email or account ID",
    loading: "Loading accounts…",
    error: "Unable to load accounts.",
    empty: "No accounts match this search.",
    role: "Role",
    status: "Status",
    active: "Active",
    inactive: "Inactive",
    save: "Change role",
    confirmTitle: "Confirm role change",
    confirm: (email, role) =>
      `Change ${email || "this account"} to ${role}? Existing sessions will be revoked.`,
    cancel: "Cancel",
    confirmButton: "Change role",
    saved: "Role updated.",
    pending: "Role saved, but session revocation still needs a retry.",
    previous: "Previous",
    next: "Next",
    page: (page, total) => `Page ${page} of ${total}`,
    protected: "Protected account",
  },
  kn: {
    title: "ಖಾತೆ ನಿರ್ವಹಣೆ",
    search: "ಹೆಸರು, ಇಮೇಲ್ ಅಥವಾ ಖಾತೆ ID ಮೂಲಕ ಹುಡುಕಿ",
    loading: "ಖಾತೆಗಳು ಲೋಡ್ ಆಗುತ್ತಿವೆ…",
    error: "ಖಾತೆಗಳನ್ನು ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    empty: "ಈ ಹುಡುಕಾಟಕ್ಕೆ ಖಾತೆಗಳಿಲ್ಲ.",
    role: "ಪಾತ್ರ",
    status: "ಸ್ಥಿತಿ",
    active: "ಸಕ್ರಿಯ",
    inactive: "ನಿಷ್ಕ್ರಿಯ",
    save: "ಪಾತ್ರ ಬದಲಿಸಿ",
    confirmTitle: "ಪಾತ್ರ ಬದಲಾವಣೆಯನ್ನು ದೃಢೀಕರಿಸಿ",
    confirm: (email, role) =>
      `${email || "ಈ ಖಾತೆ"} ಖಾತೆಯ ಪಾತ್ರವನ್ನು ${role} ಗೆ ಬದಲಿಸುವುದೇ? ಈಗಿರುವ ಸೆಷನ್‌ಗಳನ್ನು ರದ್ದು ಮಾಡಲಾಗುತ್ತದೆ.`,
    cancel: "ರದ್ದು",
    confirmButton: "ಪಾತ್ರ ಬದಲಿಸಿ",
    saved: "ಪಾತ್ರ ಬದಲಾಗಿದೆ.",
    pending: "ಪಾತ್ರ ಉಳಿಸಲಾಗಿದೆ, ಆದರೆ ಸೆಷನ್ ರದ್ದತಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಬೇಕು.",
    previous: "ಹಿಂದಿನದು",
    next: "ಮುಂದಿನದು",
    page: (page, total) => `ಪುಟ ${page} / ${total}`,
    protected: "ರಕ್ಷಿತ ಖಾತೆ",
  },
};

function roleLabel(role, language) {
  const labels =
    language === "kn"
      ? {
          user: "ಬಳಕೆದಾರ",
          ustaad: "ಉಸ್ತಾದ್",
          admin: "ನಿರ್ವಾಹಕ",
          superadmin: "ಮುಖ್ಯ ನಿರ್ವಾಹಕ",
        }
      : {
          user: "User",
          ustaad: "Ustaad",
          admin: "Admin",
          superadmin: "Superadmin",
        };
  return labels[role] || role;
}

export default function MobileAccountsManagement() {
  const { language } = useAppLanguage();
  const t = copy[language];
  const staff = staffCopy[language];
  return (
    <StaffDashboardLayout
      title={t.title}
      destination="/app/staff/accounts"
      adminOnly
    >
      {({ user, role }) =>
        role === ROLE.SUPERADMIN ? (
          <AccountsPanel user={user} language={language} t={t} staff={staff} />
        ) : (
          <p role="status">{staff.denied}</p>
        )
      }
    </StaffDashboardLayout>
  );
}

function AccountsPanel({ user, language, t, staff }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    const query = new URLSearchParams({
      accounts: "true",
      page: String(page),
      pageSize: "10",
    });
    if (search.trim()) query.set("search", search.trim());
    authenticatedFetch(
      `/api/workflow?${query}`,
      { signal: controller.signal },
      user,
    )
      .then(async (response) => {
        if (!response.ok)
          throw new Error(response.status === 403 ? staff.denied : t.error);
        return response.json();
      })
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason.message || t.error);
      });
    return () => controller.abort();
  }, [page, search, user, staff.denied, t.error]);

  async function changeRole() {
    if (!pending) return;
    setBusy(true);
    setError("");
    try {
      const response = await authenticatedFetch(
        "/api/workflow",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "account-role",
            uid: pending.uid,
            role: pending.role,
          }),
        },
        user,
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || t.error);
      setPending(null);
      setPage(1);
      setData(
        (current) =>
          current && {
            ...current,
            accounts: current.accounts.map((account) =>
              account.uid === pending.uid
                ? {
                    ...account,
                    role: pending.role,
                    sessionRevocationPending:
                      result.code === "revocation-pending",
                  }
                : account,
            ),
          },
      );
    } catch (reason) {
      setError(reason.message || t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <label className="block text-sm font-semibold text-[#142C54]">
        {t.search}
        <input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          className={staffInput}
          type="search"
        />
      </label>
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {!data && !error && <p role="status">{t.loading}</p>}
      {data && (
        <>
          {!data.accounts.length && <p role="status">{t.empty}</p>}
          <div className="space-y-3">
            {data.accounts.map((account) => (
              <article key={account.uid} className={staffPanel}>
                <div className="min-w-0">
                  <p className="break-words font-semibold text-[#142C54]">
                    {account.displayName || account.email || account.uid}
                  </p>
                  <p className="break-all text-sm text-[#42566E]">
                    {account.email || account.uid}
                  </p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <label className="text-xs font-semibold text-[#42566E]">
                    {t.role}
                    <select
                      value={account.role}
                      disabled={
                        account.role === ROLE.SUPERADMIN ||
                        account.sessionRevocationPending
                      }
                      onChange={(event) =>
                        setPending({
                          uid: account.uid,
                          email: account.email,
                          role: event.target.value,
                        })
                      }
                      className="mt-1 min-h-11 w-full rounded-xl border border-[#B9CADD] bg-white px-2 text-sm text-[#142C54]"
                    >
                      {[
                        ...roles,
                        ...(account.role === ROLE.SUPERADMIN
                          ? [ROLE.SUPERADMIN]
                          : []),
                      ].map((role) => (
                        <option key={role} value={role}>
                          {roleLabel(role, language)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="text-xs font-semibold text-[#42566E]">
                    {t.status}
                    <p className="mt-1 min-h-11 rounded-xl bg-[#F2F6FA] px-3 py-3 text-sm text-[#142C54]">
                      {account.status === "active" ? t.active : t.inactive}
                    </p>
                  </div>
                </div>
                {account.role === ROLE.SUPERADMIN && (
                  <p className="mt-2 text-xs text-[#7A4B00]">{t.protected}</p>
                )}
              </article>
            ))}
          </div>
          {data.pagination.totalPages > 1 && (
            <nav
              className="flex items-center justify-between gap-2"
              aria-label={t.title}
            >
              <button
                type="button"
                disabled={data.pagination.page <= 1}
                onClick={() => setPage((value) => value - 1)}
                className={staffPrimary + " disabled:opacity-50"}
              >
                {t.previous}
              </button>
              <span className="text-sm text-[#42566E]">
                {t.page(data.pagination.page, data.pagination.totalPages)}
              </span>
              <button
                type="button"
                disabled={data.pagination.page >= data.pagination.totalPages}
                onClick={() => setPage((value) => value + 1)}
                className={staffPrimary + " disabled:opacity-50"}
              >
                {t.next}
              </button>
            </nav>
          )}
        </>
      )}
      {pending && (
        <ConfirmationDialog
          mobile
          question={{
            title: t.confirmTitle,
            message: t.confirm(
              pending.email,
              roleLabel(pending.role, language),
            ),
            confirmLabel: t.confirmButton,
          }}
          cancelLabel={t.cancel}
          onCancel={() => setPending(null)}
          onConfirm={changeRole}
          confirmDisabled={busy}
          busyLabel={t.confirmButton}
        />
      )}
    </>
  );
}
