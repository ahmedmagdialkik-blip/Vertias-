import React, { useCallback, useEffect, useRef, useState } from 'react';
import { History, KeyRound, LogIn, Mail, RefreshCw, Shield, UserCheck } from 'lucide-react';
import { invokeEdgeFunction } from './invokeEdgeFunction';
import {
  Modal,
  PageHeader,
  SearchInput,
  StatusBadge
} from './ui/UiPrimitives';
import { AnimatedNotice, AnimatedSwitch, StaggerGroup, StaggerItem } from './ui/motion';
import {
  buildImpersonationHandoffUrl,
  evaluateImpersonationEligibility,
  IMPERSONATION_HANDOFF_EVENT,
  IMPERSONATION_READY_EVENT,
  isTrustedHandoffMessage,
  isUsablePopupWindow,
  resolveImpersonationRedirectPath,
  type ImpersonationSessionRecord
} from '../../utils/impersonationLogic';

interface AccountsGovernanceViewProps {
  sb: any;
  me: any;
  log: (action: string, details?: Record<string, unknown>) => Promise<unknown> | unknown;
}

const PERM_KEYS = [
  { key: 'qr_scanner', label: 'QR Scanner' },
  { key: 'hr_invites', label: 'HR Invites' },
  { key: 'email_manage', label: 'Email Center' },
  { key: 'cms_manage', label: 'CMS Manage' }
] as const;

export const AccountsGovernanceView: React.FC<AccountsGovernanceViewProps> = ({ sb, me, log }) => {
  const isPlatformSuperAdmin =
    me?.role === 'admin' &&
    me?.active !== false &&
    me?.permissions?.['platform.super_admin'] === true;
  const [rows, setRows] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Super Admin "Sign in as" state
  const [impersonateTarget, setImpersonateTarget] = useState<any | null>(null);
  const [impersonateBusy, setImpersonateBusy] = useState(false);
  const [impersonateErr, setImpersonateErr] = useState('');
  const handoffCleanupRef = useRef<(() => void) | null>(null);
  const impersonateInFlightRef = useRef(false);

  // Private Super Admin impersonation audit viewer
  const [logOpen, setLogOpen] = useState(false);
  const [logLoading, setLogLoading] = useState(false);
  const [logErr, setLogErr] = useState('');
  const [logRows, setLogRows] = useState<ImpersonationSessionRecord[]>([]);

  useEffect(() => {
    return () => {
      handoffCleanupRef.current?.();
      handoffCleanupRef.current = null;
    };
  }, []);

  const load = useCallback(async () => {
    setErr('');
    const { data, error } = await sb
      .from('profiles')
      .select(
        'id, roster_id, email, full_name, department, position, role, eb_rank, section, permissions, active, suspended_reason, created_at'
      )
      .order('active')
      .order('full_name');
    if (error) setErr(error.message);
    else setRows(data || []);
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      const previousRow = rows.find((r) => r.id === editing.id);
      const prevSuperAdmin = previousRow?.permissions?.['platform.super_admin'] === true;
      const nextSuperAdmin = editing.permissions?.['platform.super_admin'] === true;
      const nextPermissions = { ...(editing.permissions || {}) };
      if (!isPlatformSuperAdmin) {
        if (prevSuperAdmin) nextPermissions['platform.super_admin'] = true;
        else delete nextPermissions['platform.super_admin'];
      }
      const nextRole = nextSuperAdmin && isPlatformSuperAdmin ? 'admin' : editing.role;
      const nextActive = nextSuperAdmin && isPlatformSuperAdmin ? true : Boolean(editing.active);

      const payload = {
        action: 'update_account',
        target_user_id: editing.id,
        role: nextRole,
        department: editing.department,
        position: editing.position,
        section: editing.section || '',
        eb_rank: editing.eb_rank || 'member',
        permissions: nextPermissions,
        active: nextActive,
        suspended_reason: editing.suspended_reason || ''
      };

      const res = await invokeEdgeFunction<{ ok?: boolean }>(sb, 'veritas-admin-ops', payload);
      if (res.isEdgeUnavailable) {
        const { error: dbErr } = await sb
          .from('profiles')
          .update({
            role: payload.role,
            department: payload.department,
            position: payload.position,
            section: payload.section,
            eb_rank: payload.eb_rank,
            permissions: payload.permissions,
            active: payload.active,
            suspended_reason: payload.suspended_reason
          })
          .eq('id', editing.id);
        if (dbErr) {
          setErr(dbErr.message);
          return;
        }
        await log('update_account', {
          target_id: editing.id,
          role: payload.role,
          active: payload.active,
          platform_super_admin: Boolean(nextPermissions['platform.super_admin'])
        });
        setMsg(
          `Updated ${editing.full_name} in Postgres (deploy veritas-admin-ops to also sync Auth session bans).`
        );
      } else if (res.error) {
        setErr(res.error);
        return;
      } else {
        setMsg(`Updated ${editing.full_name}. Original password remains unchanged.`);
      }

      if (isPlatformSuperAdmin && editing.roster_id && prevSuperAdmin !== nextSuperAdmin) {
        const { error: rosterErr } = await sb
          .from('roster')
          .update({ make_admin: nextSuperAdmin })
          .eq('id', editing.roster_id);
        if (rosterErr) {
          setMsg(
            (prev) => `${prev} (Note: roster make_admin flag was not synced: ${rosterErr.message})`
          );
        }
      }

      setEditing(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleSendRecovery = async (targetEmail: string) => {
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      const res = await invokeEdgeFunction<{ message?: string }>(sb, 'veritas-admin-ops', {
        action: 'send_password_recovery',
        email: targetEmail,
        redirect_to: `${location.origin}/login`
      });
      if (res.isEdgeUnavailable) {
        const { error } = await sb.auth.resetPasswordForEmail(targetEmail, {
          redirectTo: `${location.origin}/login`
        });
        if (error) {
          setErr(error.message);
          return;
        }
        await log('admin_triggered_password_recovery', { target_email: targetEmail });
        setMsg(`Standard password recovery email requested for ${targetEmail}.`);
      } else if (res.error) {
        setErr(res.error);
        return;
      } else {
        setMsg(res.data?.message || `Recovery email requested for ${targetEmail}.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const openImpersonationLog = async () => {
    setLogOpen(true);
    setLogLoading(true);
    setLogErr('');
    const res = await invokeEdgeFunction<{ sessions?: ImpersonationSessionRecord[] }>(
      sb,
      'veritas-admin-ops',
      { action: 'list_impersonation_sessions' }
    );
    if (res.error) {
      setLogErr(res.error);
      setLogRows([]);
    } else {
      setLogRows(Array.isArray(res.data?.sessions) ? res.data!.sessions : []);
    }
    setLogLoading(false);
  };

  const closeChildTabSafely = (tab: Window | null | undefined) => {
    if (!tab) return;
    try {
      if (!tab.closed) tab.close();
    } catch {
      // ignore browser close restrictions
    }
  };

  const renderBlankTabPlaceholder = (tab: Window, targetName: string) => {
    try {
      const doc = tab.document;
      if (!doc || !doc.body) return;
      doc.title = 'Veritas MUN — Preparing session';
      doc.body.style.margin = '0';
      doc.body.style.minHeight = '100vh';
      doc.body.style.display = 'flex';
      doc.body.style.alignItems = 'center';
      doc.body.style.justifyContent = 'center';
      doc.body.style.background = '#F5F5F7';
      doc.body.style.color = '#1D1D1F';
      doc.body.style.fontFamily =
        '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif';

      const wrap = doc.createElement('div');
      wrap.style.textAlign = 'center';
      wrap.style.padding = '24px';

      const heading = doc.createElement('div');
      heading.textContent = 'Preparing secure session…';
      heading.style.fontSize = '15px';
      heading.style.fontWeight = '600';

      const sub = doc.createElement('div');
      sub.textContent = `Signing in as ${targetName}. Please keep this tab open.`;
      sub.style.marginTop = '6px';
      sub.style.fontSize = '13px';
      sub.style.color = '#6E6E73';

      wrap.appendChild(heading);
      wrap.appendChild(sub);
      doc.body.replaceChildren(wrap);
    } catch {
      // Placeholder is optional; continue with the real handoff even if document access is denied.
    }
  };

  const handleConfirmImpersonation = async () => {
    if (!impersonateTarget || impersonateBusy || impersonateInFlightRef.current) return;
    const target = impersonateTarget;
    const eligibility = evaluateImpersonationEligibility(me, target);
    if (!eligibility.eligible) {
      setImpersonateErr(eligibility.reason || 'This account is not eligible for Sign in as.');
      return;
    }

    // Synchronous duplicate-click guard before opening any tab or starting any request.
    impersonateInFlightRef.current = true;

    // 1. Open a blank tab synchronously inside the direct user click handler (no async beforehand).
    const childTab = window.open('about:blank', '_blank');

    // 2. Immediately verify the browser returned an open window reference.
    if (!isUsablePopupWindow(childTab)) {
      impersonateInFlightRef.current = false;
      setImpersonateBusy(false);
      setImpersonateErr(
        'Your browser prevented opening a new tab, so no Sign in as session was started. If you are viewing an embedded preview, open the portal directly in a browser tab and try again.'
      );
      return;
    }

    setImpersonateErr('');
    setMsg('');
    setErr('');
    setImpersonateBusy(true);

    // Cancel any previous pending handoff listener cleanly.
    handoffCleanupRef.current?.();
    handoffCleanupRef.current = null;

    renderBlankTabPlaceholder(childTab, target.full_name || target.email || 'selected account');

    let childReady = false;
    let handoffCode: string | null = null;
    let delivered = false;
    let timeoutId: number | null = null;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      handoffCode = null;
      if (handoffCleanupRef.current === cleanup) {
        handoffCleanupRef.current = null;
      }
    };

    const tryDeliver = () => {
      if (delivered || !childReady || !handoffCode) return;
      if (childTab.closed) {
        cleanup();
        return;
      }
      delivered = true;
      const codeToSend = handoffCode;
      handoffCode = null; // drop from parent closure immediately after sending
      try {
        childTab.postMessage(
          { type: IMPERSONATION_HANDOFF_EVENT, handoff_code: codeToSend },
          window.location.origin
        );
      } catch (postErr: any) {
        closeChildTabSafely(childTab);
        setMsg('');
        setErr(
          postErr?.message ||
            'Could not deliver the single-use handoff to the new tab. Please try again.'
        );
      } finally {
        cleanup();
      }
    };

    const onMessage = (event: MessageEvent) => {
      if (!isTrustedHandoffMessage(event.origin, window.location.origin, event.source, childTab)) {
        return;
      }
      if (event.data?.type === IMPERSONATION_READY_EVENT) {
        childReady = true;
        tryDeliver();
      }
    };

    // Register message listener BEFORE invoking the server or navigating the blank tab.
    window.addEventListener('message', onMessage);
    handoffCleanupRef.current = cleanup;

    try {
      // 3. Perform secure server-side impersonation to obtain a single-use, short-lived handoff code.
      const res = await invokeEdgeFunction<{
        ok?: boolean;
        handoff_code?: string;
        redirect_path?: string;
        target?: { full_name?: string; email?: string };
      }>(sb, 'veritas-admin-ops', {
        action: 'create_impersonation_handoff',
        target_user_id: target.id
      });

      if (res.error || !res.data?.handoff_code) {
        const message =
          res.error ||
          'The server did not return a single-use session handoff. Make sure the latest veritas-admin-ops Edge Function and impersonation migration are deployed.';
        closeChildTabSafely(childTab);
        cleanup();
        setImpersonateErr(message);
        return;
      }

      if (childTab.closed) {
        cleanup();
        setImpersonateErr(
          'The new tab was closed before the session could open. No session was activated.'
        );
        return;
      }

      handoffCode = res.data.handoff_code;

      // 4. Navigate the already-opened blank tab to the clean handoff URL (no tokens/codes in URL).
      const handoffUrl = buildImpersonationHandoffUrl(window.location.origin);
      try {
        childTab.location.replace(handoffUrl);
      } catch {
        childTab.location.href = handoffUrl;
      }

      // Start the handoff delivery timeout after navigation begins so cold starts never race it.
      timeoutId = window.setTimeout(() => {
        if (!delivered) {
          closeChildTabSafely(childTab);
          cleanup();
          setMsg('');
          setErr(
            'The new tab did not finish connecting in time, so the session handoff was cancelled. Please try again.'
          );
        }
      }, 20000);

      setMsg(
        `Starting a separate authenticated session for ${target.full_name} in the new tab. Your Super Admin session remains active here.`
      );
      setImpersonateTarget(null);
    } catch (caught: any) {
      const message = caught?.message || 'Could not initiate Sign in as. Please try again.';
      closeChildTabSafely(childTab);
      cleanup();
      setImpersonateErr(message);
    } finally {
      impersonateInFlightRef.current = false;
      setImpersonateBusy(false);
    }
  };

  const shown = rows.filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${r.full_name} ${r.email} ${r.department} ${r.position} ${r.role}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <StaggerGroup className="vmp-page">
      <StaggerItem>
        <PageHeader
          kicker="Team & Governance"
          title="Accounts & Roles"
          subtitle="Approve or suspend accounts, assign department heads and granular capabilities, and send standard password recovery emails."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {isPlatformSuperAdmin ? (
                <button
                  type="button"
                  className="vmp-btn is-secondary"
                  onClick={() => void openImpersonationLog()}
                >
                  <History size={14} />
                  Impersonation Log
                </button>
              ) : null}
              <button type="button" className="vmp-btn is-secondary" onClick={() => void load()}>
                <RefreshCw size={14} />
                Refresh
              </button>
            </div>
          }
        />
      </StaggerItem>

      <AnimatedNotice notice={msg ? { kind: 'success', text: msg } : null} onDismiss={() => setMsg('')} />
      <AnimatedNotice notice={err ? { kind: 'danger', text: err } : null} onDismiss={() => setErr('')} />

      <StaggerItem>
      <div className="vmp-card vmp-card-pad flex flex-wrap items-center justify-between gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search name, email, department, or role..."
          ariaLabel="Search accounts"
        />
        <div className="flex items-center gap-3 text-[12px] text-[#6E6E73]">
          <span className="inline-flex items-center gap-1.5">
            <KeyRound size={13} className="text-[#6B1D2A]" />
            Passwords managed by Supabase Auth
          </span>
          <span className="tabular-nums font-medium">{shown.length} account{shown.length === 1 ? '' : 's'}</span>
        </div>
      </div>
      </StaggerItem>

      <StaggerItem>
      <div className="vmp-table-wrap">
        <table className="vmp-table">
          <thead>
            <tr>
              <th>Account</th>
              <th>Department &amp; Position</th>
              <th>Role / Rank</th>
              <th>Permissions</th>
              <th>Status</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td>
                  <div className="font-medium text-[#1D1D1F]">{r.full_name}</div>
                  <div className="text-[12px] text-[#6E6E73]">{r.email}</div>
                </td>
                <td className="text-[#3A3A3C]">
                  {r.department || '—'} · {r.position || 'Member'}
                  {r.section ? ` (${r.section})` : ''}
                </td>
                <td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge
                      label={r.role}
                      tone={r.role === 'admin' ? 'accent' : r.role === 'head' ? 'info' : 'neutral'}
                    />
                    {r.eb_rank && r.eb_rank !== 'member' ? (
                      <span className="text-[12px] text-[#6E6E73]">{r.eb_rank}</span>
                    ) : null}
                  </div>
                </td>
                <td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {r.permissions?.['platform.super_admin'] === true && (
                      <StatusBadge label="Super Admin" tone="success" />
                    )}
                    {PERM_KEYS.filter((pk) => r.permissions?.[pk.key]).map((pk) => (
                      <StatusBadge key={pk.key} label={pk.label} />
                    ))}
                    {!r.permissions?.['platform.super_admin'] &&
                      !PERM_KEYS.some((pk) => r.permissions?.[pk.key]) && (
                        <span className="text-[12.5px] text-[#86868B]">
                          {r.role === 'admin' ? 'All (Admin)' : 'Standard'}
                        </span>
                      )}
                  </div>
                </td>
                <td>
                  <StatusBadge
                    label={r.active ? 'Active' : 'Suspended'}
                    tone={r.active ? 'success' : 'danger'}
                    dot
                  />
                </td>
                <td className="text-right">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    {isPlatformSuperAdmin && evaluateImpersonationEligibility(me, r).eligible ? (
                      <button
                        type="button"
                        className="vmp-btn is-secondary is-sm"
                        disabled={impersonateBusy}
                        onClick={() => {
                          setImpersonateErr('');
                          setImpersonateTarget(r);
                        }}
                        title={`Open a separate authenticated session as ${r.full_name}`}
                      >
                        <LogIn size={13} />
                        Sign in as
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="vmp-btn is-secondary is-sm"
                      onClick={() => setEditing({ ...r, permissions: r.permissions || {} })}
                    >
                      <Shield size={13} />
                      Manage
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </StaggerItem>

      <Modal
        open={Boolean(editing)}
        title={editing ? `Manage ${editing.full_name}` : 'Manage Account'}
        subtitle={editing?.email}
        size="lg"
        onClose={() => {
          if (!busy) setEditing(null);
        }}
        footer={
          editing ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                className="vmp-btn is-secondary is-sm"
                disabled={busy}
                onClick={() => void handleSendRecovery(editing.email)}
              >
                <Mail size={13} />
                Send recovery email
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="vmp-btn is-secondary"
                  disabled={busy}
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="vmp-account-form"
                  className="vmp-btn"
                  disabled={busy}
                  aria-busy={busy}
                >
                  <UserCheck size={14} />
                  {busy ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </div>
          ) : undefined
        }
      >
        {editing ? (
          <form id="vmp-account-form" onSubmit={handleSave} className="space-y-5">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="vmp-field">
                <label className="vmp-label" htmlFor="acc-role">Role</label>
                <select
                  id="acc-role"
                  className="vmp-select w-full"
                  value={editing.role}
                  onChange={(e) => setEditing({ ...editing, role: e.target.value })}
                >
                  <option value="member">Member</option>
                  <option value="head">Department Head</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="vmp-field">
                <label className="vmp-label" htmlFor="acc-rank">EB Rank</label>
                <select
                  id="acc-rank"
                  className="vmp-select w-full"
                  value={editing.eb_rank || 'member'}
                  onChange={(e) => setEditing({ ...editing, eb_rank: e.target.value })}
                >
                  <option value="member">Member</option>
                  <option value="co_head">Co-Head</option>
                  <option value="head">Head</option>
                  <option value="executive">Executive</option>
                </select>
              </div>
              <div className="vmp-field">
                <label className="vmp-label" htmlFor="acc-dept">Department</label>
                <input
                  id="acc-dept"
                  className="vmp-input w-full"
                  value={editing.department || ''}
                  onChange={(e) => setEditing({ ...editing, department: e.target.value })}
                />
              </div>
              <div className="vmp-field">
                <label className="vmp-label" htmlFor="acc-pos">Position</label>
                <input
                  id="acc-pos"
                  className="vmp-input w-full"
                  value={editing.position || ''}
                  onChange={(e) => setEditing({ ...editing, position: e.target.value })}
                />
              </div>
              <div className="vmp-field">
                <label className="vmp-label" htmlFor="acc-sec">Security Section</label>
                <select
                  id="acc-sec"
                  className="vmp-select w-full"
                  value={editing.section || ''}
                  onChange={(e) => setEditing({ ...editing, section: e.target.value })}
                >
                  <option value="">Not assigned</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div className="vmp-field">
                <label className="vmp-label" htmlFor="acc-susp">Suspension Note</label>
                <input
                  id="acc-susp"
                  className="vmp-input w-full"
                  value={editing.suspended_reason || ''}
                  onChange={(e) => setEditing({ ...editing, suspended_reason: e.target.value })}
                  placeholder="Optional note if inactive"
                />
              </div>
            </div>

            <div className="rounded-xl border border-black/8 bg-[#FBFBFD] p-4 space-y-3">
              <div className="text-[12px] font-semibold text-[#6E6E73]">Access &amp; Capabilities</div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-3 rounded-lg border border-black/6 bg-white px-3 py-2">
                  <span className="text-[13px] font-medium text-[#1D1D1F]">Account Active</span>
                  <AnimatedSwitch
                    checked={Boolean(editing.active)}
                    disabled={editing.id === me.id}
                    label="Account Active"
                    onChange={(next) => setEditing({ ...editing, active: next })}
                  />
                </div>
                {PERM_KEYS.map((pk) => (
                  <div
                    key={pk.key}
                    className="flex items-center justify-between gap-3 rounded-lg border border-black/6 bg-white px-3 py-2"
                  >
                    <span className="text-[13px] text-[#1D1D1F]">{pk.label}</span>
                    <AnimatedSwitch
                      checked={Boolean(editing.permissions?.[pk.key])}
                      label={pk.label}
                      onChange={(next) =>
                        setEditing({
                          ...editing,
                          permissions: {
                            ...(editing.permissions || {}),
                            [pk.key]: next
                          }
                        })
                      }
                    />
                  </div>
                ))}
              </div>
              {isPlatformSuperAdmin ? (
                <div className="border-t border-black/8 pt-3">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-[#1A7F37]/20 bg-[#F2FBF4] px-3 py-2.5">
                    <div>
                      <div className="text-[13px] font-semibold text-[#1A7F37]">
                        Platform Super Admin
                      </div>
                      <p className="mt-0.5 mb-0 text-[11.5px] text-[#4A6B52]">
                        Super Admins can manage governance permissions and cannot deactivate themselves.
                      </p>
                    </div>
                    <AnimatedSwitch
                      checked={Boolean(editing.permissions?.['platform.super_admin'])}
                      disabled={editing.id === me.id}
                      label="Platform Super Admin"
                      onChange={(checked) => {
                        setEditing({
                          ...editing,
                          role: checked ? 'admin' : editing.role,
                          active: checked ? true : editing.active,
                          permissions: {
                            ...(editing.permissions || {}),
                            'platform.super_admin': checked
                          }
                        });
                      }}
                    />
                  </div>
                </div>
              ) : (
                <p className="m-0 border-t border-black/8 pt-3 text-[12px] text-[#6E6E73]">
                  Only an active Platform Super Admin can change roles, permissions, or grant Super Admin access.
                </p>
              )}
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(impersonateTarget)}
        title="Confirm Sign in as"
        subtitle="Opens a separate, genuine authenticated session in a new browser tab."
        onClose={() => {
          if (!impersonateBusy) {
            setImpersonateTarget(null);
            setImpersonateErr('');
          }
        }}
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <button
              type="button"
              className="vmp-btn is-secondary"
              disabled={impersonateBusy}
              onClick={() => {
                setImpersonateTarget(null);
                setImpersonateErr('');
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="vmp-btn"
              disabled={impersonateBusy}
              aria-busy={impersonateBusy}
              onClick={() => void handleConfirmImpersonation()}
            >
              <LogIn size={14} />
              {impersonateBusy ? 'Opening session...' : 'Open new tab & sign in'}
            </button>
          </div>
        }
      >
        {impersonateTarget ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-black/8 bg-[#FBFBFD] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[15px] font-semibold text-[#1D1D1F]">
                    {impersonateTarget.full_name}
                  </div>
                  <div className="text-[13px] text-[#6E6E73]">{impersonateTarget.email}</div>
                </div>
                <StatusBadge
                  label={impersonateTarget.role}
                  tone={
                    impersonateTarget.role === 'admin'
                      ? 'accent'
                      : impersonateTarget.role === 'head'
                        ? 'info'
                        : 'neutral'
                  }
                />
              </div>
              <div className="border-t border-black/6 pt-2 text-[12.5px] text-[#3A3A3C] flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  <strong className="font-medium text-[#6E6E73]">Department:</strong>{' '}
                  {impersonateTarget.department || 'Unassigned'}
                </span>
                <span>
                  <strong className="font-medium text-[#6E6E73]">Position:</strong>{' '}
                  {impersonateTarget.position || 'Member'}
                </span>
                <span>
                  <strong className="font-medium text-[#6E6E73]">Destination:</strong>{' '}
                  <code className="font-mono text-[12px] text-[#6B1D2A]">
                    {resolveImpersonationRedirectPath(impersonateTarget.role)}
                  </code>
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-black/8 bg-[#F5F5F7] p-3.5 text-[12.5px] leading-relaxed text-[#3A3A3C] space-y-1.5">
              <p className="m-0">
                The new tab receives its own independent in-memory session with{' '}
                <strong>{impersonateTarget.full_name}&apos;s</strong> exact permissions, role, and
                database access policies.
              </p>
              <p className="m-0">
                Your current Super Admin session in this tab remains active and unaffected. Logging
                out or closing the new tab will not log you out here.
              </p>
              <p className="m-0 text-[#6E6E73]">
                Start and end timestamps are recorded in the private Super Admin impersonation audit
                log. Ordinary actions performed in the new tab are attributed to the signed-in
                account.
              </p>
            </div>

            <AnimatedNotice
              notice={impersonateErr ? { kind: 'danger', text: impersonateErr } : null}
              onDismiss={() => setImpersonateErr('')}
            />
          </div>
        ) : null}
      </Modal>

      <Modal
        open={logOpen}
        title="Private Impersonation Audit Log"
        subtitle="Visible exclusively to active Platform Super Admins."
        size="lg"
        onClose={() => setLogOpen(false)}
        footer={
          <button type="button" className="vmp-btn is-secondary" onClick={() => setLogOpen(false)}>
            Close
          </button>
        }
      >
        <div className="space-y-3">
          <AnimatedNotice notice={logErr ? { kind: 'danger', text: logErr } : null} />
          {logLoading ? (
            <p className="m-0 text-[13px] text-[#6E6E73]">Loading private audit records...</p>
          ) : !logErr && logRows.length === 0 ? (
            <p className="m-0 text-[13px] text-[#6E6E73]">
              No impersonation sessions have been recorded yet.
            </p>
          ) : logRows.length > 0 ? (
            <div className="vmp-table-wrap">
              <table className="vmp-table">
                <thead>
                  <tr>
                    <th>Started</th>
                    <th>Initiator</th>
                    <th>Target Account</th>
                    <th>Status</th>
                    <th>Ended</th>
                  </tr>
                </thead>
                <tbody>
                  {logRows.map((entry) => (
                    <tr key={entry.id}>
                      <td className="whitespace-nowrap text-[12px] text-[#6E6E73] tabular-nums">
                        {new Date(entry.started_at).toLocaleString()}
                      </td>
                      <td className="text-[12.5px] text-[#3A3A3C]">{entry.initiator_email}</td>
                      <td>
                        <div className="text-[13px] font-medium text-[#1D1D1F]">
                          {entry.target_full_name}
                        </div>
                        <div className="text-[11.5px] text-[#6E6E73]">
                          {entry.target_email} · {entry.target_role}
                        </div>
                      </td>
                      <td>
                        <StatusBadge
                          label={entry.status === 'active' ? 'Active' : 'Ended'}
                          tone={entry.status === 'active' ? 'warning' : 'neutral'}
                          dot
                        />
                      </td>
                      <td className="whitespace-nowrap text-[12px] text-[#6E6E73] tabular-nums">
                        {entry.ended_at
                          ? `${new Date(entry.ended_at).toLocaleString()}${entry.end_reason ? ` (${entry.end_reason})` : ''}`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </Modal>
    </StaggerGroup>
  );
};
