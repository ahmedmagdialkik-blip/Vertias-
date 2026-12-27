import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Check } from 'lucide-react';
import type { PortalTabId } from '../../utils/managementLogic';
import {
  DistributionBar,
  MetricStrip,
  PageHeader,
  SectionCard,
  StatusBadge
} from './ui/UiPrimitives';
import {
  APPLE_EASE,
  AnimatedNotice,
  AnimatedNumber,
  StaggerGroup,
  StaggerItem
} from './ui/motion';

interface Props {
  me: any;
  sb: any;
  onNavigate: (id: PortalTabId) => void;
}

interface Data {
  rosterTotal: number;
  registered: number;
  awaitingApproval: number;
  withHeads: number;
  readyForDecision: number;
  accepted: number;
  rejected: number;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function describeAction(action: unknown) {
  const text = String(action || 'Change').replace(/[_-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function ExecutiveOverview({ me, sb, onNavigate }: Props) {
  const [data, setData] = useState<Data | null>(null);
  const [recent, setRecent] = useState<any[]>([]);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [apps, roster, profiles, logs] = await Promise.all([
          sb.from('applications').select('id,status,recommendation'),
          sb.from('roster').select('id', { count: 'exact', head: true }),
          sb.from('profiles').select('id,active'),
          sb.from('audit_log').select('*').order('created_at', { ascending: false }).limit(8)
        ]);
        if (!live) return;
        if (apps.error || roster.error || profiles.error) setLoadError(true);
        const a: any[] = apps.data || [];
        const p: any[] = profiles.data || [];
        const pending = a.filter((x) => x.status === 'pending');
        const ready = pending.filter((x) => x.recommendation != null).length;
        setData({
          rosterTotal: roster.count || 0,
          registered: p.length,
          awaitingApproval: p.filter((x) => x.active === false).length,
          withHeads: pending.length - ready,
          readyForDecision: ready,
          accepted: a.filter((x) => x.status === 'accepted').length,
          rejected: a.filter((x) => x.status === 'rejected').length
        });
        setRecent(logs.data || []);
      } catch {
        if (live) setLoadError(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [sb]);

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const first = (me?.full_name || '').trim().split(/\s+/)[0] || 'there';
  const today = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const d = data;
  const actionable = d ? d.awaitingApproval + d.readyForDecision : 0;
  const notRegistered = d ? Math.max(d.rosterTotal - d.registered, 0) : 0;
  const pct =
    d && d.rosterTotal > 0 ? Math.min(100, Math.round((d.registered / d.rosterTotal) * 100)) : 0;
  const totalApps = d ? d.withHeads + d.readyForDecision + d.accepted + d.rejected : 0;

  const todo: {
    tab: PortalTabId;
    count: number;
    title: string;
    hint: string;
    cta: string;
    soft?: boolean;
  }[] = [];

  if (d && d.awaitingApproval > 0) {
    todo.push({
      tab: 'accounts',
      count: d.awaitingApproval,
      title: `${plural(d.awaitingApproval, 'account', 'accounts')} waiting for approval`,
      hint: 'Signed up, waiting to be marked active before entering the portal.',
      cta: 'Review accounts'
    });
  }
  if (d && d.readyForDecision > 0) {
    todo.push({
      tab: 'applications',
      count: d.readyForDecision,
      title: `${plural(d.readyForDecision, 'application', 'applications')} ready for a final decision`,
      hint: 'A department head has already submitted a recommendation.',
      cta: 'Decide'
    });
  }
  if (d && d.withHeads > 0) {
    todo.push({
      tab: 'applications',
      count: d.withHeads,
      title: `${plural(d.withHeads, 'application', 'applications')} with department heads`,
      hint: 'No admin action required yet.',
      cta: 'View',
      soft: true
    });
  }

  return (
    <StaggerGroup className="vmp-page">
      <StaggerItem>
        <PageHeader
          kicker={today}
          title={`${greeting}, ${first}`}
          subtitle={
            !d
              ? 'Loading conference overview...'
              : actionable > 0
                ? `${plural(actionable, 'item needs', 'items need')} your decision right now.`
                : 'All caught up — no pending admin decisions.'
          }
          actions={
            <>
              <button
                type="button"
                className="vmp-btn is-secondary"
                onClick={() => onNavigate('applications')}
              >
                Review Applications
              </button>
              <button
                type="button"
                className="vmp-btn"
                onClick={() => onNavigate('accounts')}
              >
                Manage Accounts
              </button>
            </>
          }
        />
      </StaggerItem>

      <AnimatedNotice
        notice={
          loadError
            ? {
                kind: 'warning',
                text: 'Some live counts could not be loaded. Refresh or check permissions.'
              }
            : null
        }
      />

      <StaggerItem>
        <MetricStrip
          items={[
            {
              label: 'Action Required',
              value: d ? actionable : '–',
              note: d ? `${d.awaitingApproval} accounts · ${d.readyForDecision} apps` : 'Loading'
            },
            {
              label: 'Team Sign-ups',
              value: d ? `${d.registered}/${d.rosterTotal}` : '–',
              note: d ? `${pct}% of roster registered` : 'Loading'
            },
            {
              label: 'Applications Received',
              value: d ? totalApps : '–',
              note: d ? `${d.accepted} accepted` : 'Loading'
            },
            {
              label: 'With Dept Heads',
              value: d ? d.withHeads : '–',
              note: 'In initial review'
            }
          ]}
        />
      </StaggerItem>

      <StaggerItem>
        <div className="grid gap-4 lg:grid-cols-3">
          <SectionCard
            title="Attention Queue"
            subtitle="Items awaiting review or administrative action"
            className="lg:col-span-2"
          >
            {todo.length === 0 ? (
              <div className="flex items-center gap-3 rounded-xl border border-[#C6E6CF] bg-[#EDF7F0] px-4 py-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#1A7F37] border border-[#C6E6CF]">
                  <Check size={16} />
                </span>
                <div>
                  <p className="m-0 text-[13.5px] font-semibold text-[#1D1D1F]">
                    {d ? 'You are all caught up' : 'Checking queue...'}
                  </p>
                  <p className="m-0 mt-0.5 text-[12.5px] text-[#6E6E73]">
                    New account approvals and recommended applications will appear here.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="m-0 list-none divide-y divide-black/8 p-0">
                {todo.map((item) => (
                  <li
                    key={item.title}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <StatusBadge
                        label={String(item.count)}
                        tone={item.soft ? 'neutral' : 'accent'}
                      />
                      <div className="min-w-0">
                        <p className="m-0 text-[13.5px] font-semibold text-[#1D1D1F]">{item.title}</p>
                        <p className="m-0 mt-0.5 text-[12.5px] text-[#6E6E73]">{item.hint}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`vmp-btn is-sm ${item.soft ? 'is-secondary' : ''}`}
                      onClick={() => onNavigate(item.tab)}
                    >
                      {item.cta}
                      <ArrowRight size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            title="Roster Registration"
            subtitle={d && d.rosterTotal > 0 ? `${pct}% complete` : 'Approved staff onboarding'}
          >
            {d && d.rosterTotal === 0 ? (
              <div className="space-y-3">
                <p className="m-0 text-[13px] text-[#6E6E73]">
                  No one is on the roster yet. Add your team to track sign-ups here.
                </p>
                <button
                  type="button"
                  className="vmp-btn is-secondary is-sm"
                  onClick={() => onNavigate('roster')}
                >
                  Open Roster
                  <ArrowRight size={13} />
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-[28px] font-semibold tracking-tight text-[#1D1D1F]">
                    {d ? <AnimatedNumber value={d.registered} /> : '–'}
                  </span>
                  <span className="text-[13px] text-[#6E6E73]">
                    of {d ? d.rosterTotal : '–'} registered
                  </span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-[#F0F0F3]"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct}
                  aria-label="Roster members with an account"
                >
                  <motion.div
                    className="h-full rounded-full bg-[#6B1D2A]"
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.6, ease: APPLE_EASE }}
                  />
                </div>
                <p className="m-0 text-[12.5px] text-[#6E6E73]">
                  {!d
                    ? 'Loading...'
                    : notRegistered === 0
                      ? 'Everyone on the roster has created an account.'
                      : `${plural(notRegistered, 'person still needs', 'people still need')} to sign up.`}
                </p>
                <button
                  type="button"
                  className="vmp-btn is-secondary is-sm"
                  onClick={() => onNavigate('roster')}
                >
                  View Roster
                  <ArrowRight size={13} />
                </button>
              </div>
            )}
          </SectionCard>
        </div>
      </StaggerItem>

      <StaggerItem>
        <SectionCard
          title="Application Pipeline"
          subtitle={
            d
              ? totalApps === 0
                ? 'No applications received yet.'
                : `${plural(totalApps, 'application', 'applications')} across all staff tracks.`
              : 'Loading...'
          }
          actions={
            <button
              type="button"
              className="vmp-btn is-secondary is-sm"
              onClick={() => onNavigate('applications')}
            >
              Open Applications
              <ArrowRight size={13} />
            </button>
          }
        >
          {d && totalApps === 0 ? (
            <p className="m-0 text-[13px] text-[#6E6E73]">
              Submitted applications will appear here as they move from department review to final decision.
            </p>
          ) : (
            <DistributionBar
              ariaLabel="Application pipeline status distribution"
              segments={[
                { label: 'With Dept Heads', value: d?.withHeads || 0, color: '#86868B' },
                { label: 'Ready for Decision', value: d?.readyForDecision || 0, color: '#9A6700' },
                { label: 'Accepted', value: d?.accepted || 0, color: '#1A7F37' },
                { label: 'Declined', value: d?.rejected || 0, color: '#C62828' }
              ]}
            />
          )}
        </SectionCard>
      </StaggerItem>

      <StaggerItem>
        <SectionCard
          title="Recent Activity"
          actions={
            recent.length > 0 ? (
              <button
                type="button"
                className="vmp-btn is-secondary is-sm"
                onClick={() => onNavigate('audit_log')}
              >
                Full Audit Log
                <ArrowRight size={13} />
              </button>
            ) : undefined
          }
        >
          {recent.length > 0 ? (
            <ul className="m-0 list-none divide-y divide-black/8 p-0">
              {recent.map((x) => (
                <li
                  key={x.id}
                  className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0 transition-colors hover:bg-black/[0.015] px-1 -mx-1 rounded-md"
                >
                  <span className="truncate text-[13px] font-medium text-[#1D1D1F]">
                    {describeAction(x.action)}
                  </span>
                  <time
                    dateTime={x.created_at}
                    title={new Date(x.created_at).toLocaleString()}
                    className="shrink-0 text-[12px] text-[#86868B] tabular-nums"
                  >
                    {ago(x.created_at)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-[13px] text-[#6E6E73]">
              Approvals, roster edits, and content changes will appear here as they happen.
            </p>
          )}
        </SectionCard>
      </StaggerItem>
    </StaggerGroup>
  );
}
