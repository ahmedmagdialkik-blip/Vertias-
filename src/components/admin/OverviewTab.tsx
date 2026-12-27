import React from 'react';
import { Clock, UserCheck, UserPlus, Users } from 'lucide-react';
import type { AuditLogRow, ProfileRow, RosterRow } from '../../types/database';
import { computeOverviewMetrics } from '../../utils/portalLogic';

interface OverviewTabProps {
  roster: RosterRow[];
  profiles: ProfileRow[];
  auditLogs: AuditLogRow[];
  loading: boolean;
  onJumpToTab: (tab: 'roster' | 'members' | 'audit') => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  roster,
  profiles,
  auditLogs,
  loading,
  onJumpToTab
}) => {
  const stats = computeOverviewMetrics(roster, profiles);
  const linkedIds = new Set(profiles.map(p => p.roster_id).filter((id): id is string => Boolean(id)));
  const pendingRoster = roster.filter(r => !linkedIds.has(r.id)).slice(0, 8);
  const recentLogs = auditLogs.slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="border border-[#1D1D1F]/15 bg-[#FFFFFF] p-5">
          <div className="flex items-center justify-between text-[#1D1D1F]/70">
            <span className="font-sans text-xs font-semibold tracking-[0.08em] uppercase">
              Total Roster
            </span>
            <Users className="h-4 w-4 text-[#6B1D2A]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-sans text-3xl font-semibold tabular-nums text-[#1D1D1F]">
            {loading ? '—' : stats.totalRoster}
          </p>
          <p className="mt-1 font-sans text-base text-[#1D1D1F]/75">
            Invited team entries
          </p>
        </div>

        <div className="border border-[#1D1D1F]/15 bg-[#FFFFFF] p-5">
          <div className="flex items-center justify-between text-[#1D1D1F]/70">
            <span className="font-sans text-xs font-semibold tracking-[0.08em] uppercase">
              Signed Up
            </span>
            <UserCheck className="h-4 w-4 text-[#6B1D2A]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-sans text-3xl font-semibold tabular-nums text-[#6B1D2A]">
            {loading ? '—' : stats.signedUpCount}
          </p>
          <p className="mt-1 font-sans text-base text-[#1D1D1F]/75">
            {loading ? '' : `${stats.activeAccountsCount} active accounts`}
          </p>
        </div>

        <div className="border border-[#1D1D1F]/15 bg-[#FFFFFF] p-5">
          <div className="flex items-center justify-between text-[#1D1D1F]/70">
            <span className="font-sans text-xs font-semibold tracking-[0.08em] uppercase">
              Pending Sign-Up
            </span>
            <UserPlus className="h-4 w-4 text-[#7C5A1E]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-sans text-3xl font-semibold tabular-nums text-[#1D1D1F]">
            {loading ? '—' : stats.notSignedUpCount}
          </p>
          <p className="mt-1 font-sans text-base text-[#1D1D1F]/75">
            Not yet registered
          </p>
        </div>

        <div className="border border-[#1D1D1F]/15 bg-[#FFFFFF] p-5">
          <div className="flex items-center justify-between text-[#1D1D1F]/70">
            <span className="font-sans text-xs font-semibold tracking-[0.08em] uppercase">
              Recent Events
            </span>
            <Clock className="h-4 w-4 text-[#6B1D2A]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-sans text-3xl font-semibold tabular-nums text-[#1D1D1F]">
            {loading ? '—' : auditLogs.length}
          </p>
          <p className="mt-1 font-sans text-base text-[#1D1D1F]/75">
            Recorded audit entries
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5 border border-[#1D1D1F]/15 bg-[#FFFFFF] p-5">
          <div className="flex items-center justify-between gap-3 border-b border-[#1D1D1F]/15 pb-3">
            <h2 className="font-sans text-sm font-semibold tracking-[0.08em] uppercase text-[#1D1D1F]">
              Awaiting Sign-Up
            </h2>
            <button
              type="button"
              onClick={() => onJumpToTab('roster')}
              className="font-sans text-xs font-semibold uppercase tracking-wider text-[#6B1D2A] underline underline-offset-4 hover:text-[#551520]"
            >
              Manage Roster
            </button>
          </div>

          {loading ? (
            <p className="mt-4 font-sans text-lg text-[#1D1D1F]/70">
              Loading roster...
            </p>
          ) : pendingRoster.length === 0 ? (
            <p className="mt-4 font-sans text-lg italic text-[#1D1D1F]/75">
              {roster.length === 0
                ? 'No people in the roster yet.'
                : 'Every person on the roster has signed up.'}
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#1D1D1F]/10">
              {pendingRoster.map(person => (
                <li key={person.id} className="py-2.5 flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-sans text-lg font-semibold text-[#1D1D1F] truncate">
                      {person.full_name}
                    </p>
                    <p className="font-sans text-sm text-[#1D1D1F]/70 truncate">
                      {person.email}
                    </p>
                  </div>
                  <span className="shrink-0 font-sans text-[11px] uppercase tracking-wider text-[#1D1D1F]/75">
                    {person.position || 'Member'}
                    {person.department ? ` · ${person.department}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-7 border border-[#1D1D1F]/15 bg-[#FFFFFF] p-5">
          <div className="flex items-center justify-between gap-3 border-b border-[#1D1D1F]/15 pb-3">
            <h2 className="font-sans text-sm font-semibold tracking-[0.08em] uppercase text-[#1D1D1F]">
              Recent Admin Activity
            </h2>
            <button
              type="button"
              onClick={() => onJumpToTab('audit')}
              className="font-sans text-xs font-semibold uppercase tracking-wider text-[#6B1D2A] underline underline-offset-4 hover:text-[#551520]"
            >
              Full Audit Log
            </button>
          </div>

          {loading ? (
            <p className="mt-4 font-sans text-lg text-[#1D1D1F]/70">
              Loading activity...
            </p>
          ) : recentLogs.length === 0 ? (
            <p className="mt-4 font-sans text-lg italic text-[#1D1D1F]/75">
              No administrative actions recorded yet.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#1D1D1F]/10">
              {recentLogs.map(entry => (
                <li key={entry.id} className="py-2.5 flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-sans text-xs font-semibold tracking-wider uppercase text-[#6B1D2A]">
                      {entry.action}
                    </span>
                    <span className="mx-2 text-[#1D1D1F]/40">&middot;</span>
                    <span className="font-sans text-base text-[#1D1D1F]">
                      {entry.user_email || 'Admin'}
                    </span>
                  </div>
                  <time
                    dateTime={entry.created_at}
                    className="font-sans text-sm tabular-nums text-[#1D1D1F]/65"
                  >
                    {new Date(entry.created_at).toLocaleString()}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
