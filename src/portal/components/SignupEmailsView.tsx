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
  roster_id: string;
  full_name: string;
  email: string;
  department: string | null;
  job_position: string | null;
  added_at: string | null;
  is_registered: boolean;
  account_active: boolean | null;
  registered_at: string | null;
  email_confirmed_at: string | null;
};

type SignupEmailsViewProps = {
  sb: any;
  log?: (action: string, details?: Record<string, unknown>) => Promise<unknown> | unknown;
};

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
  const [statusFilter, setStatusFilter] = useState<'all' | 'registered' | 'not_registered'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastLoaded, setLastLoaded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const { data, error: rpcError } = await sb.rpc('admin_signup_email_directory');
      if (rpcError) throw new Error(rpcError.message || 'Could not load signup-eligible emails.');

      const normalized = (Array.isArray(data) ? data : []).map((row: any) => ({
        roster_id: String(row.roster_id),
        full_name: String(row.full_name || ''),
        email: String(row.email || '').trim().toLowerCase(),
        department: row.department ?? null,
        job_position: row.job_position ?? null,
        added_at: row.added_at ?? null,
        is_registered: row.is_registered === true,
        account_active: typeof row.account_active === 'boolean' ? row.account_active : null,
        registered_at: row.registered_at ?? null,
        email_confirmed_at: row.email_confirmed_at ?? null
      })) as SignupEmailRow[];

      setRows(normalized);
      setLastLoaded(new Date().toISOString());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load signup-eligible emails.');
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
      if (!q) return true;

      return [
        row.full_name,
        row.email,
        row.department || '',
        row.job_position || ''
      ].join(' ').toLowerCase().includes(q);
    });
  }, [rows, query, statusFilter]);

  const counts = useMemo(() => ({
    eligible: rows.length,
    registered: rows.filter(row => row.is_registered).length,
    notRegistered: rows.filter(row => !row.is_registered).length,
    awaitingVerification: rows.filter(row => row.is_registered && !row.email_confirmed_at).length
  }), [rows]);

  const exportCsv = async () => {
    const header = [
      'full_name',
      'email',
      'department',
      'position',
      'registration_status',
      'portal_access',
      'email_verification',
      'added_to_roster',
      'registered_at'
    ];
    const lines = [
      header.map(csvCell).join(','),
      ...shown.map(row => [
        row.full_name,
        row.email,
        row.department || '',
        row.job_position || '',
        row.is_registered ? 'Registered' : 'Not registered',
        row.is_registered
          ? row.account_active === true ? 'Active' : row.account_active === false ? 'Inactive' : 'Profile unavailable'
          : '',
        row.is_registered ? row.email_confirmed_at ? 'Verified' : 'Awaiting verification' : '',
        row.added_at ? new Date(row.added_at).toISOString() : '',
        row.registered_at ? new Date(row.registered_at).toISOString() : ''
      ].map(csvCell).join(','))
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `veritas-signup-emails-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    await log?.('signup_emails.export', { exported_count: shown.length });
  };

  return (
    <div className="admin-page v-animate-in">
      <div className="admin-page-heading">
        <div>
          <p className="admin-kicker">TEAM MANAGEMENT / SIGNUP ACCESS</p>
          <h1>Signup Emails</h1>
          <p>
            Every email on the Team Roster is allowed to register. Registration is checked against
            Supabase Auth, while portal access and email verification are shown separately.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn ghost" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Refreshing…' : 'Refresh'}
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
            <span className="admin-stat-label">Signup-eligible emails</span>
            <MailCheck className="admin-stat-icon" size={17} />
          </div>
          <strong className="admin-stat-value">{counts.eligible}</strong>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-top">
            <span className="admin-stat-label">Registered</span>
            <UserCheck className="admin-stat-icon" size={17} />
          </div>
          <strong className="admin-stat-value">{counts.registered}</strong>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-top">
            <span className="admin-stat-label">Not registered</span>
            <UserRound className="admin-stat-icon" size={17} />
          </div>
          <strong className="admin-stat-value">{counts.notRegistered}</strong>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-top">
            <span className="admin-stat-label">Awaiting verification</span>
            <ShieldX className="admin-stat-icon" size={17} />
          </div>
          <strong className="admin-stat-value">{counts.awaitingVerification}</strong>
        </div>
      </div>

      <div className="admin-filter-panel">
        <div className="admin-filter-heading">
          <span className="admin-kicker">ELIGIBLE EMAIL DIRECTORY</span>
          <span className="admin-filter-count">{shown.length} of {rows.length} emails</span>
        </div>
        <div className="admin-filter-grid" style={{ gridTemplateColumns: 'minmax(220px, 1fr) minmax(190px, 250px)' }}>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#80766F]" />
            <input
              type="search"
              aria-label="Search signup emails"
              placeholder="Search name, email or department…"
              value={query}
              onChange={event => setQuery(event.target.value)}
              style={{ width: '100%', paddingLeft: 36 }}
            />
          </div>
          <select
            aria-label="Filter signup email registration status"
            value={statusFilter}
            onChange={event => setStatusFilter(event.target.value as typeof statusFilter)}
            style={{ width: '100%' }}
          >
            <option value="all">All signup-eligible emails</option>
            <option value="registered">Registered</option>
            <option value="not_registered">Not registered</option>
          </select>
        </div>
        <p className="mt-3 text-xs text-[#756B64]">
          The signup gate reads the Team Roster. Add or remove registration access there, then refresh this directory.
        </p>
      </div>

      {error && <div className="err" role="alert">{error}</div>}

      <div className="admin-panel">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold">Emails allowed to create an account</h2>
            {lastLoaded && (
              <p className="mt-1 text-xs text-[#756B64]">
                Last refreshed {new Date(lastLoaded).toLocaleString()}
              </p>
            )}
          </div>
          <span className="admin-filter-count">Administrator-only</span>
        </div>

        {loading && rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#756B64]" role="status">Loading eligible email addresses…</div>
        ) : shown.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#756B64]">
            {rows.length === 0 ? 'No email addresses are currently on the Team Roster.' : 'No emails match your search or filter.'}
          </div>
        ) : (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email address</th>
                  <th>Department</th>
                  <th>Position</th>
                  <th>Registration</th>
                  <th>Portal access</th>
                  <th>Email verification</th>
                  <th>Added to roster</th>
                  <th>Registered on</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(row => (
                  <tr key={row.roster_id}>
                    <td style={{ fontWeight: 650 }}>{row.full_name}</td>
                    <td>
                      <span className="font-medium" style={{ overflowWrap: 'anywhere' }}>{row.email}</span>
                    </td>
                    <td>{row.department || '—'}</td>
                    <td>{row.job_position || '—'}</td>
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
                          : 'Awaiting verification'
                        : '—'}
                    </td>
                    <td>{formatDate(row.added_at)}</td>
                    <td>{formatDate(row.registered_at)}</td>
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
