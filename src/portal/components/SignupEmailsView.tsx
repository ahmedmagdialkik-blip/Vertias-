import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, MailCheck, RefreshCw, ShieldCheck, ShieldX } from 'lucide-react';
import {
  EmptyState,
  LoadingSkeleton,
  MetricStrip,
  PageHeader,
  SearchInput,
  SegmentedControl,
  StatusBadge
} from './ui/UiPrimitives';
import { AnimatedNotice, StaggerGroup, StaggerItem } from './ui/motion';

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

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: rpcError } = await sb.rpc('admin_signup_authorized_emails');
      if (rpcError) {
        throw new Error(rpcError.message || 'Could not load the Supabase signup allowlist.');
      }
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
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the Supabase signup allowlist.');
    } finally {
      setLoading(false);
    }
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(
    () => ({
      eligible: rows.length,
      registered: rows.filter((row) => row.is_registered).length,
      notRegistered: rows.filter((row) => !row.is_registered).length,
      roster: rows.filter((row) => row.roster_allowed).length,
      inviteOnly: rows.filter((row) => row.invite_allowed && !row.roster_allowed).length
    }),
    [rows]
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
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
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [rows, query, statusFilter]);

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
      ...shown.map((row) =>
        [
          row.email,
          row.full_name || '',
          row.department || '',
          row.job_position || '',
          row.access_source,
          row.is_registered ? 'Registered' : 'Not registered',
          row.is_registered
            ? row.account_active === true
              ? 'Active'
              : row.account_active === false
                ? 'Inactive'
                : 'Profile unavailable'
            : '',
          row.is_registered ? (row.email_confirmed_at ? 'Verified' : 'Awaiting verification') : '',
          row.added_at ? new Date(row.added_at).toISOString() : '',
          row.invite_expires_at ? new Date(row.invite_expires_at).toISOString() : '',
          row.registered_at ? new Date(row.registered_at).toISOString() : ''
        ]
          .map(csvCell)
          .join(',')
      )
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `veritas-signup-allowlist-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    await log?.('signup_emails.export', { exported_count: shown.length });
  };

  return (
    <StaggerGroup className="vmp-page">
      <StaggerItem>
      <PageHeader
        kicker="Team & Governance"
        title="Signup Emails"
        subtitle="Authorized emails eligible to register via the Team Roster or an active email-locked invitation, verified against Supabase Auth."
        actions={
          <>
            <button
              type="button"
              className="vmp-btn is-secondary"
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              className="vmp-btn"
              onClick={() => void exportCsv()}
              disabled={shown.length === 0 || loading}
            >
              <Download size={14} />
              Export CSV
            </button>
          </>
        }
      />
      </StaggerItem>

      <StaggerItem>
      <MetricStrip
        items={[
          { label: 'Eligible Emails', value: counts.eligible },
          { label: 'Not Yet Registered', value: counts.notRegistered },
          { label: 'Registered', value: counts.registered },
          { label: 'Invite-Only', value: counts.inviteOnly }
        ]}
      />
      </StaggerItem>

      <StaggerItem>
      <div className="vmp-card vmp-card-pad flex flex-wrap items-center gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search name, email, or department..."
          ariaLabel="Search signup allowlist"
        />
        <SegmentedControl
          ariaLabel="Filter signup emails"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All', count: counts.eligible },
            { value: 'not_registered', label: 'Pending', count: counts.notRegistered },
            { value: 'registered', label: 'Registered', count: counts.registered },
            { value: 'roster', label: 'Roster', count: counts.roster },
            { value: 'invite', label: 'Invite' }
          ]}
        />
      </div>
      </StaggerItem>

      <AnimatedNotice notice={error ? { kind: 'danger', text: error } : null} />

      <StaggerItem>
      {loading && rows.length === 0 ? (
        <LoadingSkeleton rows={6} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={<MailCheck size={20} />}
          title="No emails found"
          description={
            rows.length === 0
              ? 'Add emails in Team Roster or issue email-locked invitations.'
              : 'Try clearing your search or changing the filter.'
          }
        />
      ) : (
        <div className="vmp-table-wrap">
          <table className="vmp-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Name</th>
                <th>Source</th>
                <th>Auth Status</th>
                <th>Portal Access</th>
                <th>Verification</th>
                <th>Invite Expires</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.email}>
                  <td className="font-medium text-[#1D1D1F]">{row.email}</td>
                  <td className="text-[#6E6E73]">{row.full_name || '—'}</td>
                  <td>
                    <StatusBadge label={row.access_source} />
                  </td>
                  <td>
                    <StatusBadge
                      label={row.is_registered ? 'Registered' : 'Not registered'}
                      tone={row.is_registered ? 'success' : 'warning'}
                      dot
                    />
                  </td>
                  <td>
                    {row.is_registered ? (
                      row.account_active === true ? (
                        <StatusBadge label="Active" tone="success" />
                      ) : row.account_active === false ? (
                        <StatusBadge label="Inactive" tone="danger" />
                      ) : (
                        <StatusBadge label="Unavailable" />
                      )
                    ) : (
                      <span className="text-[#86868B]">—</span>
                    )}
                  </td>
                  <td className="text-[12.5px]">
                    {row.is_registered ? (
                      row.email_confirmed_at ? (
                        <span className="inline-flex items-center gap-1 text-[#1A7F37]">
                          <ShieldCheck size={14} /> Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#9A6700]">
                          <ShieldX size={14} /> Pending
                        </span>
                      )
                    ) : (
                      <span className="text-[#86868B]">—</span>
                    )}
                  </td>
                  <td className="tabular-nums text-[12.5px] text-[#6E6E73]">
                    {formatDate(row.invite_expires_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </StaggerItem>
    </StaggerGroup>
  );
};
