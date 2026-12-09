import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  MailCheck,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldX,
  UserCheck,
  UserRound
} from 'lucide-react';

type SignupEmailRow = {
  email: string;
  full_name: string | null;
  department: string | null;
  job_position: string | null;
  access_source: string;
  roster_allowed: boolean;
  invite_allowed: boolean;
  added_at: string | null;
  invite_expires_at: string | null;
  is_registered: boolean;
  account_active: boolean | null;
  registered_at: string | null;
  email_confirmed_at: string | null;
};

type SignupEmailsViewProps = {
  sb: any;
  log?: (action: string, details?: Record<string, unknown>) => Promise<unknown> | unknown;
};

type StatusFilter = 'all' | 'registered' | 'not_registered' | 'roster' | 'invite';

function csvCell(value: unknown): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
}

export const SignupEmailsView: React.FC<SignupEmailsViewProps> = ({ sb, log }) => {
  const [rows, setRows] = useState<SignupEmailRow[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastLoaded, setLastLoaded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const { data, error: rpcError } = await sb.rpc('admin_signup_authorized_emails');
      if (rpcError) throw new Error(rpcError.message || 'Could not load the Supabase signup allowlist.');

      const normalized = (Array.isArray(data) ? data : []).map((row: any) => ({
        email: String(row.email || '').trim().toLowerCase(),
        full_name: row.full_name ?? null,
        department: row.department ?? null,
        job_position: row.job_position ?? null,
        access_source: String(row.access_source || ''),
        roster_allowed: row.roster_allowed === true,
        invite_allowed: row.invite_allowed === true,
        added_at: row.added_at ?? null,
        invite_expires_at: row.invite_expires_at ?? null,
        is_registered: row.is_registered === true,
        account_active: typeof row.account_active === 'boolean' ? row.account_active : null,
        registered_at: row.registered_at ?? null,
        email_confirmed_at: row.email_confirmed_at ?? null
      })) as SignupEmailRow[];

      setRows(normalized);
      setLastLoaded(new Date().toISOString());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the Supabase signup allowlist.');
    } finally {
      setLoading(false);
    }
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();

    return rows.filter(row => {
      if (statusFilter === 'registered' && !row.is_registered) return false;
      if (statusFilter === 'not_registered' && row.is_registered) return false;
      if (statusFilter === 'roster' && !row.roster_allowed) return false;
      if (statusFilter === 'invite' && !row.invite_allowed) return false;
      if (!q) return true;

      return [
        row.full_name || '',
        row.email,
        row.department || '',
        row.job_position || '',
        row.access_source
      ].join(' ').toLowerCase().includes(q);
    });
  }, [rows, query, statusFilter]);

  const counts = useMemo(() => ({
    eligible: rows.length,
    registered: rows.filter(row => row.is_registered).length,
    notRegistered: rows.filter(row => !row.is_registered).length,
    roster: rows.filter(row => row.roster_allowed).length,
    inviteOnly: rows.filter(row => row.invite_allowed && !row.roster_allowed).length
  }), [rows]);

  const exportCsv = async () => {
    const header = [
      'email',
      'full_name',
      'department',
      'position',
      'allowed_via',
      'supabase_auth_registration',
      'portal_access',
      'email_verification',
      'added_to_roster',
      'invite_expires_at',
      'registered_at'
    ];
    const lines = [
      header.map(csvCell).join(','),
      ...shown.map(row => [
        row.email,
        row.full_name || '',
        row.department || '',
        row.job_position || '',
        row.access_source,
        row.is_registered ? 'Registered' : 'Not registered',
        row.is_registered
          ? row.account_active === true ? 'Active' : row.account_active === false ? 'Inactive' : 'Profile unavailable'
          : '',
        row.is_registered ? row.email_confirmed_at ? 'Verified' : 'Awaiting verification' : '',
        row.added_at ? new Date(row.added_at).toISOString() : '',
        row.invite_expires_at ? new Date(row.invite_expires_at).toISOString() : '',
        row.registered_at ? new Date(row.registered_at).toISOString() : ''
      ].map(csvCell).join(','))
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `veritas-supabase-signup-allowlist-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    await log?.('signup_emails.export', { exported_count: shown.length });
  };

  return (
    <div className="admin-page v-animate-in">
      <div className="admin-page-heading">
        <div>
          <p className="admin-kicker">SUPABASE AUTH / SIGNUP ALLOWLIST</p>
          <h1>Emails Allowed to Register</h1>
          <p>
            This is the actual allowlist used by Veritas sign-up: emails on the Team Roster can use
            /signup, and valid email-locked invitations can register through their invitation link.
            Account registration is checked separately against Supabase Auth.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn ghost" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Refreshing…' : 'Refresh allowlist'}
          </button>
          <button type="button" className="btn" onClick={() => void exportCsv()} disabled={shown.length === 0 || loading}>
            <Download size={14} />
            Export CSV
          </button>
        </div>
      </div>

      <div className="admin-stat-grid">
        <div className="admin-stat-card">
          <div className="admin-stat-top">
            <span className="admin-stat-label">Emails allowed to register</span>
            <MailCheck className="admin-stat-icon" size={17} />
          </div>
          <strong className="admin-stat-value">{counts.eligible}</strong>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-top">
            <span className="admin-stat-label">Not registered in Supabase</span>
            <UserRound className="admin-stat-icon" size={17} />
          </div>
          <strong className="admin-stat-value">{counts.notRegistered}</strong>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-top">
            <span className="admin-stat-label">Already registered</span>
            <UserCheck className="admin-stat-icon" size={17} />
          </div>
          <strong className="admin-stat-value">{counts.registered}</strong>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-top">
            <span className="admin-stat-label">Active invite-only emails</span>
            <ShieldCheck className="admin-stat-icon" size={17} />
          </div>
          <strong className="admin-stat-value">{counts.inviteOnly}</strong>
        </div>
      </div>

      <div className="admin-filter-panel">
        <div className="admin-filter-heading">
          <span className="admin-kicker">CURRENT SUPABASE SIGNUP PERMISSIONS</span>
          <span className="admin-filter-count">{shown.length} of {rows.length} allowed emails</span>
        </div>
        <div className="admin-filter-grid" style={{ gridTemplateColumns: 'minmax(220px, 1fr) minmax(190px, 250px)' }}>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#80766F]" />
            <input
              type="search"
              aria-label="Search allowed signup emails"
              placeholder="Search name, email or department…"
              value={query}
              onChange={event => setQuery(event.target.value)}
              style={{ width: '100%', paddingLeft: 36 }}
            />
          </div>
          <select
            aria-label="Filter signup allowlist"
            value={statusFilter}
            onChange={event => setStatusFilter(event.target.value as StatusFilter)}
            style={{ width: '100%' }}
          >
            <option value="all">All allowed emails</option>
            <option value="not_registered">Not registered in Supabase</option>
            <option value="registered">Already registered</option>
            <option value="roster">Team Roster allowlist</option>
            <option value="invite">Active invitation emails</option>
          </select>
        </div>
        <p className="mt-3 text-xs text-[#756B64]">
          Add direct-signup emails under Team Roster. Email-locked invitations are included only while the invitation is valid and has uses remaining.
        </p>
      </div>

      {error && <div className="err" role="alert">{error}</div>}

      <div className="admin-panel">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold">Supabase signup allowlist</h2>
            {lastLoaded && (
              <p className="mt-1 text-xs text-[#756B64]">
                Last refreshed {new Date(lastLoaded).toLocaleString()}
              </p>
            )}
          </div>
          <span className="admin-filter-count">Administrator-only</span>
        </div>

        {loading && rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#756B64]" role="status">Loading authorized email addresses…</div>
        ) : shown.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#756B64]">
            {rows.length === 0
              ? 'No email addresses are currently authorized to register. Add emails to Team Roster or issue email-locked invitations.'
              : 'No emails match your search or filter.'}
          </div>
        ) : (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>Email allowed to register</th>
                  <th>Name</th>
                  <th>Allowed via</th>
                  <th>Supabase Auth</th>
                  <th>Portal access</th>
                  <th>Email verification</th>
                  <th>Invite expires</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(row => (
                  <tr key={row.email}>
                    <td>
                      <span className="font-semibold" style={{ overflowWrap: 'anywhere' }}>{row.email}</span>
                    </td>
                    <td>{row.full_name || '—'}</td>
                    <td>{row.access_source}</td>
                    <td>
                      <span className={row.is_registered ? 'badge g' : 'badge r'}>
                        {row.is_registered ? 'Registered' : 'Not registered'}
                      </span>
                    </td>
                    <td>
                      {row.is_registered
                        ? row.account_active === true
                          ? <span className="badge g">Active</span>
                          : row.account_active === false
                            ? <span className="badge r">Inactive</span>
                            : <span className="badge">Profile unavailable</span>
                        : '—'}
                    </td>
                    <td>
                      {row.is_registered
                        ? row.email_confirmed_at
                          ? <span className="inline-flex items-center gap-1"><ShieldCheck size={13} /> Verified</span>
                          : <span className="inline-flex items-center gap-1"><ShieldX size={13} /> Awaiting verification</span>
                        : '—'}
                    </td>
                    <td>{formatDate(row.invite_expires_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
