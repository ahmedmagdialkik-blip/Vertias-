import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { AuditLogRow } from '../../types/database';

interface AuditLogTabProps {
  logs: AuditLogRow[];
  loading: boolean;
}

export const AuditLogTab: React.FC<AuditLogTabProps> = ({ logs, loading }) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(entry => {
      const detailsStr = JSON.stringify(entry.details || {}).toLowerCase();
      return (
        entry.action.toLowerCase().includes(q) ||
        (entry.user_email || '').toLowerCase().includes(q) ||
        detailsStr.includes(q)
      );
    });
  }, [logs, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1D1D1F]/15 bg-[#FFFFFF] p-4">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1D1D1F]/50" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search audit log"
            placeholder="Search action, actor email, or details..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="w-full min-h-[42px] border border-[#1D1D1F]/20 bg-[#F5F5F7]/50 pl-9 pr-3 py-1.5 font-sans text-base text-[#1D1D1F] focus:border-[#6B1D2A] focus:outline-none"
          />
        </div>
        <span className="font-sans text-base tabular-nums text-[#1D1D1F]/75">
          {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      <div className="border border-[#1D1D1F]/15 bg-[#FFFFFF] overflow-x-auto">
        {loading ? (
          <p className="p-6 font-sans text-lg text-[#1D1D1F]/75">
            Loading audit trail...
          </p>
        ) : filtered.length === 0 ? (
          <p className="p-8 text-center font-sans text-xl italic text-[#1D1D1F]/75">
            No audit log entries match your filter.
          </p>
        ) : (
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#1D1D1F]/15 bg-[#F5F5F7]/60 font-sans text-[11px] font-semibold tracking-[0.08em] uppercase text-[#1D1D1F]/80">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1D1D1F]/10 font-sans text-base">
              {filtered.map(entry => (
                <tr key={entry.id} className="align-top hover:bg-[#F5F5F7]/40">
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#1D1D1F]/75">
                    {new Date(entry.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-[#1D1D1F]">{entry.user_email || 'System'}</td>
                  <td className="px-4 py-3">
                    <span className="font-sans text-xs font-semibold uppercase tracking-wider text-[#6B1D2A]">
                      {entry.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#1D1D1F]/80 break-all">
                    {JSON.stringify(entry.details || {})}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
