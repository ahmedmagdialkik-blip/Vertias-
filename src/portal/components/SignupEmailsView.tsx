import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, MailCheck, RefreshCw, Search, UserCheck, UserRound, UserX } from 'lucide-react';

type RosterRow = {
  id: string;
  full_name: string;
  email: string;
  department: string | null;
  position: string | null;
  created_at: string;
};

type ProfileRow = {
  id: string;
  roster_id: string | null;
  email: string | null;
  active: boolean;
};

type SignupEmailRow = RosterRow & {
  accountStatus: 'not_registered' | 'active' | 'inactive';
};

type SignupEmailsViewProps = {
  sb: any;
  log?: (action: string, details?: Record<string, unknown>) => Promise<unknown> | unknown;
};

async function fetchAllPages<T>(
  sb: any,
  table: string,
  columns: string,
  orderColumn: string
): Promise<T[]> {
  const pageSize = 500;
  const rows: T[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await sb
      .from(table)
      .select(columns)
      .order(orderColumn, { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw new Error(error.message || `Could not load ${table}.`);

    const page = (data || []) as T[];
    rows.push(...page);
    if (page.length < pageSize) break;
  }

  return rows;
}

function csvCell(value: unknown): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

const STATUS_LABELS: Record<SignupEmailRow['accountStatus'], string> = {
  not_registered: 'Eligible · not registered',
  active: 'Account active',
  inactive: 'Account inactive'
};

export const SignupEmailsView: React.FC<SignupEmailsViewProps> = ({ sb, log }) => {
  const [rows, setRows] = useState<SignupEmailRow[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SignupEmailRow['accountStatus']>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastLoaded, setLastLoaded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [rosterRows, profileRows] = await Promise.all([
        fetchAllPages<RosterRow>(
          sb,
          'roster',
          'id, full_name, email, department, position, created_at',
          'full_name'
        ),
        fetchAllPages<ProfileRow>(
          sb,
          'profiles',
          'id, roster_id, email, active',
          'email'
        )
      ]);

      const byRosterId = new Map<string, ProfileRow>();
      const byEmail = new Map<string, ProfileRow>();

      for (const profile of profileRows) {
        if (profile.roster_id) byRosterId.set(profile.roster_id, profile);
        const email = (profile.email || '').trim().toLowerCase();
        if (email) byEmail.set(email, profile);
      }

      const eligibleRows = rosterRows
        .filter(row => Boolean((row.email || '').trim()))
        .map(row => {
          const email = row.email.trim().toLowerCase();
          const account = byRosterId.get(row.id) || byEmail.get(email);

          return {
            ...row,
            email,
            accountStatus: !account
              ? 'not_registered' as const
              : account.active
                ? 'active' as const
                : 'inactive' as const
          };
        })
        .sort((a, b) => a.full_name.localeCompare(b.full_name));

      setRows(eligibleRows);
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
      if (statusFilter !== 'all' && row.accountStatus !== statusFilter) return false;
      if (!q) return true;

      return [
        row.full_name,
        row.email,
        row.department || '',
        row.position || ''
      ].join(' ').toLowerCase().includes(q);
    });
  }, [rows, query, statusFilter]);

  const counts = useMemo(() => ({
    eligible: rows.length,
    notRegistered: rows.filter(row => row.accountStatus === 'not_registered').length,
    active: rows.filter(row => row.accountStatus === 'active').length,
    inactive: rows.filter(row => row.accountStatus === 'inactive').length
  }), [rows]);

  const exportCsv = async () => {
    const header = ['full_name', 'email', 'department', 'position', 'account_status', 'added_to_roster'];
    const lines = [
      header.map(csvCell).join(','),
      ...shown.map(row => [
        row.full_name,
        row.email,
        row.department || '',
        row.position || '',
        STATUS_LABELS[row.accountStatus],
        row.created_at ? new Date(row.created_at).toISOString() : ''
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
            Every email on the team roster can pass the staff sign-up check. This live,
            read-only list shows who can register and which addresses already have portal accounts.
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
            <span className="admin-stat-label">Not registered yet</span>
            <UserRound className="admin-stat-icon" size={17} />
          </div>
          <strong className="admin-stat-value">{counts.notRegistered}</strong>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-top">
            <span className="admin-stat-label">Active accounts</span>
            <UserCheck className="admin-stat-icon" size={17} />
          </div>
          <strong className="admin-stat-value">{counts.active}</strong>
        </div>
        <div className="admin-stat-card">
          <div className="admin-stat-top">
            <span className="admin-stat-label">Inactive accounts</span>
            <UserX className="admin-stat-icon" size={17} />
          </div>
          <strong className="admin-stat-value">{counts.inactive}</strong>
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
            aria-label="Filter signup email status"
            value={statusFilter}
            onChange={event => setStatusFilter(event.target.value as typeof statusFilter)}
            style={{ width: '100%' }}
          >
            <option value="all">All signup emails</option>
            <option value="not_registered">Not registered yet</option>
            <option value="active">Active accounts</option>
            <option value="inactive">Inactive accounts</option>
          </select>
        </div>
        <p className="mt-3 text-xs text-[#756B64]">
          Add or remove sign-up access from the Team Roster section. Changes there are reflected here automatically after refresh.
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
            {rows.length === 0 ? 'No roster emails are currently eligible to sign up.' : 'No emails match your search or filter.'}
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
                  <th>Portal account</th>
                  <th>Added to roster</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(row => (
                  <tr key={row.id}>
                    <td style={{ fontWeight: 650 }}>{row.full_name}</td>
                    <td>
                      <span className="font-medium" style={{ overflowWrap: 'anywhere' }}>{row.email}</span>
                    </td>
                    <td>{row.department || '—'}</td>
                    <td>{row.position || '—'}</td>
                    <td>
                      <span className={row.accountStatus === 'active' ? 'badge g' : row.accountStatus === 'inactive' ? 'badge r' : 'badge'}>
                        {STATUS_LABELS[row.accountStatus]}
                      </span>
                    </td>
                    <td>{row.created_at ? new Date(row.created_at).toLocaleDateString() : '—'}</td>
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
