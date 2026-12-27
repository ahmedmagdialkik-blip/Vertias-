import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, History, RefreshCw } from 'lucide-react';
import {
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  SearchInput,
  StatusBadge
} from './ui/UiPrimitives';

interface AuditRow {
  id: string;
  created_at: string;
  user_id?: string | null;
  action: string;
  details?: Record<string, any> | string | null;
}

export function AuditLogView({ sb }: { sb: any }) {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await sb
      .from('audit_log')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (err) setError(err.message);
    else setRows((data || []) as AuditRow[]);
    setLoading(false);
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const actionGroups = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      const prefix = (r.action || '').split(/[ :_]/)[0];
      if (prefix) set.add(prefix);
    });
    return Array.from(set).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (actionFilter !== 'all') {
        const prefix = (r.action || '').split(/[ :_]/)[0];
        if (prefix !== actionFilter) return false;
      }
      if (!q) return true;
      const detailsText = typeof r.details === 'string' ? r.details : JSON.stringify(r.details || {});
      return `${r.action} ${r.user_id || ''} ${detailsText}`.toLowerCase().includes(q);
    });
  }, [rows, query, actionFilter]);

  return (
    <div className="vmp-page">
      <PageHeader
        kicker="Team & Governance"
        title="Audit & Security Log"
        subtitle="Read-only record of administrative actions, roster updates, and governance events (latest 200 entries)."
        actions={
          <button type="button" className="vmp-btn is-secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      />

      {error ? (
        <div role="alert" className="vmp-alert is-danger">{error}</div>
      ) : null}

      <div className="vmp-card vmp-card-pad flex flex-wrap items-center gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search action, user ID, or event details..."
          ariaLabel="Search audit log"
        />
        <select
          className="vmp-select min-w-[160px]"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          aria-label="Filter by action type"
        >
          <option value="all">All events</option>
          {actionGroups.map((prefix) => (
            <option key={prefix} value={prefix}>{prefix}</option>
          ))}
        </select>
        <span className="text-[12.5px] text-[#6E6E73] tabular-nums whitespace-nowrap">
          {filtered.length} event{filtered.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<History size={20} />}
          title="No audit events found"
          description="Try adjusting your search query or event filter."
        />
      ) : (
        <div className="vmp-table-wrap">
          <table className="vmp-table">
            <thead>
              <tr>
                <th className="w-10" />
                <th>Timestamp</th>
                <th>Action</th>
                <th>Actor ID</th>
                <th>Summary</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => {
                const isOpen = expandedId === row.id;
                const hasDetails = Boolean(row.details && Object.keys(row.details as any).length);
                const summary = hasDetails
                  ? typeof row.details === 'string'
                    ? row.details
                    : Object.entries(row.details || {})
                        .slice(0, 3)
                        .map(([k, v]) => `${k}: ${String(v)}`)
                        .join(' · ')
                  : '—';
                const tone = /delete|revoke|reject/i.test(row.action)
                  ? 'danger'
                  : /add|create|approve|accept|grant/i.test(row.action)
                    ? 'success'
                    : 'neutral';
                return (
                  <tr
                    key={row.id}
                    className={hasDetails ? 'is-clickable' : ''}
                    onClick={() => hasDetails && setExpandedId(isOpen ? null : row.id)}
                  >
                    <td className="text-[#86868B]">
                      {hasDetails ? (
                        isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap text-[12.5px] text-[#6E6E73] tabular-nums">
                      {row.created_at ? new Date(row.created_at).toLocaleString() : '—'}
                    </td>
                    <td>
                      <StatusBadge label={row.action} tone={tone} />
                    </td>
                    <td className="font-mono text-[11.5px] text-[#6E6E73]">
                      {row.user_id ? row.user_id.slice(0, 8) + '…' : 'System'}
                    </td>
                    <td className="max-w-[360px]">
                      {isOpen ? (
                        <pre className="m-0 overflow-x-auto rounded-lg border border-black/8 bg-[#F5F5F7] p-3 font-mono text-[11.5px] text-[#1D1D1F]">
                          {typeof row.details === 'string'
                            ? row.details
                            : JSON.stringify(row.details, null, 2)}
                        </pre>
                      ) : (
                        <span className="block truncate text-[12.5px] text-[#6E6E73]">
                          {summary}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
