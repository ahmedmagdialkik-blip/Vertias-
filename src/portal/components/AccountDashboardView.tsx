import { useEffect, useState } from 'react';
import {
  Briefcase,
  KeyRound,
  LayoutDashboard,
  Megaphone,
  QrCode,
  ScanLine,
  UserRound
} from 'lucide-react';
import { DashboardShell, type ShellNavGroup } from './ui/DashboardShell';
import { EmptyState, PageHeader, SectionCard, StatusBadge } from './ui/UiPrimitives';
import { AnimatedNotice, StaggerGroup, StaggerItem } from './ui/motion';
import { isQrScannerAuthorizedProfile } from '../../utils/managementLogic';
import { MIN_AUTH_PASSWORD_LENGTH } from '../../utils/portalAuthLogic';

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  audience?: string | null;
  target_department?: string | null;
  created_at?: string;
}

export function AccountDashboardView({ sb, me }: { sb: any; me: any }) {
  const [section, setSection] = useState<'overview' | 'announcements' | 'security'>('overview');
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [loadingAnn, setLoadingAnn] = useState(true);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwNotice, setPwNotice] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    sb.from('announcements')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data }: any) => {
        if (!active) return;
        setAnnouncements((data || []) as AnnouncementRow[]);
        setLoadingAnn(false);
      })
      .catch(() => {
        if (active) setLoadingAnn(false);
      });
    return () => {
      active = false;
    };
  }, [sb]);

  const canScan = isQrScannerAuthorizedProfile(me);
  const canOpenAdmin = me.role === 'admin' || me.role === 'head';
  const initials = (me.full_name || 'VM')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p: string) => p[0])
    .join('')
    .toUpperCase();
  const roleLabel =
    me.role === 'admin'
      ? 'Administrator'
      : me.role === 'head'
        ? me.eb_rank === 'co_head'
          ? 'Co-Head'
          : 'Department Head'
        : 'Team Member';

  const groups: ShellNavGroup[] = [
    {
      title: 'My Account',
      items: [
        { id: 'overview', label: 'Profile & Access', icon: UserRound },
        {
          id: 'announcements',
          label: 'Announcements',
          icon: Megaphone,
          badge: announcements.length || undefined
        },
        { id: 'security', label: 'Password & Security', icon: KeyRound }
      ]
    },
    {
      title: 'Workspaces',
      items: [
        ...(canOpenAdmin
          ? [
              {
                id: 'go_admin',
                label: me.role === 'admin' ? 'Admin Portal' : 'Department Portal',
                icon: LayoutDashboard,
                href: '/admin'
              }
            ]
          : []),
        { id: 'go_staff', label: 'Tasks & Shifts', icon: Briefcase, href: '/staff' },
        { id: 'go_pass', label: 'My QR Pass', icon: QrCode, href: '/pass' },
        ...(canScan
          ? [{ id: 'go_scanner', label: 'Live QR Scanner', icon: ScanLine, href: '/scanner' }]
          : [])
      ]
    }
  ];

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwNotice(null);
    if (pw.length < MIN_AUTH_PASSWORD_LENGTH) {
      setPwNotice({
        kind: 'danger',
        text: `Password must be at least ${MIN_AUTH_PASSWORD_LENGTH} characters long.`
      });
      return;
    }
    if (pw !== pw2) {
      setPwNotice({ kind: 'danger', text: 'Passwords do not match.' });
      return;
    }
    setPwBusy(true);
    const { error } = await sb.auth.updateUser({ password: pw });
    setPwBusy(false);
    if (error) {
      setPwNotice({ kind: 'danger', text: error.message || 'Could not update password.' });
      return;
    }
    setPw('');
    setPw2('');
    setPwNotice({ kind: 'success', text: 'Your password has been updated.' });
  };

  const activeTitle =
    section === 'announcements'
      ? 'Announcements'
      : section === 'security'
        ? 'Password & Security'
        : 'Profile & Access';

  return (
    <DashboardShell
      portalSubtitle="Member Account"
      groups={groups}
      activeId={section}
      onSelect={(id) => setSection(id as typeof section)}
      activeTitle={activeTitle}
      roleLabel={roleLabel}
      userName={me.full_name || 'Team Member'}
      userMeta={me.department ? `${me.position || roleLabel} · ${me.department}` : me.position || roleLabel}
      userInitials={initials}
      onSignOut={() => void sb.auth.signOut()}
    >
      {section === 'overview' ? (
        <StaggerGroup className="vmp-page">
          <StaggerItem>
            <PageHeader
              kicker="My Account"
              title={`Welcome, ${(me.full_name || '').split(' ')[0] || 'Member'}`}
              subtitle="Review your team profile, jump into your assigned workspaces, and stay up to date with announcements."
            />
          </StaggerItem>

          <StaggerItem className="grid gap-4 lg:grid-cols-3">
            <SectionCard title="Profile Details" className="lg:col-span-2">
              <div className="flex flex-wrap items-center gap-4 border-b border-black/8 pb-4 mb-4">
                <span className="vmp-avatar" style={{ width: 52, height: 52, fontSize: 18 }}>
                  {initials}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[17px] font-semibold text-[#1D1D1F]">{me.full_name}</h3>
                    <StatusBadge label={roleLabel} tone="accent" />
                  </div>
                  <p className="mt-0.5 text-[13px] text-[#6E6E73]">{me.email}</p>
                </div>
              </div>
              <dl className="grid gap-4 sm:grid-cols-2 m-0">
                <div>
                  <dt className="text-[11.5px] font-medium text-[#6E6E73]">Position</dt>
                  <dd className="mt-0.5 text-[14px] font-medium text-[#1D1D1F]">
                    {me.position || 'Team Member'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11.5px] font-medium text-[#6E6E73]">Department</dt>
                  <dd className="mt-0.5 text-[14px] font-medium text-[#1D1D1F]">
                    {me.department || 'Unassigned'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11.5px] font-medium text-[#6E6E73]">Access Level</dt>
                  <dd className="mt-0.5 text-[14px] font-medium text-[#1D1D1F] capitalize">
                    {me.role}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11.5px] font-medium text-[#6E6E73]">Account Status</dt>
                  <dd className="mt-0.5">
                    <StatusBadge
                      label={me.active ? 'Active' : 'Inactive'}
                      tone={me.active ? 'success' : 'danger'}
                      dot
                    />
                  </dd>
                </div>
              </dl>
            </SectionCard>

            <SectionCard title="Quick Access">
              <div className="flex flex-col gap-2">
                {canOpenAdmin ? (
                  <a href="/admin" className="vmp-btn justify-start">
                    <LayoutDashboard size={15} />
                    {me.role === 'admin' ? 'Open Admin Portal' : 'Open Department Portal'}
                  </a>
                ) : null}
                <a href="/staff" className="vmp-btn is-secondary justify-start">
                  <Briefcase size={15} />
                  Workspace &amp; Shifts
                </a>
                <a href="/pass" className="vmp-btn is-secondary justify-start">
                  <QrCode size={15} />
                  My QR Pass
                </a>
                {canScan ? (
                  <a href="/scanner" className="vmp-btn is-secondary justify-start">
                    <ScanLine size={15} />
                    Live QR Scanner
                  </a>
                ) : null}
              </div>
            </SectionCard>
          </StaggerItem>

          <StaggerItem>
          <SectionCard
            title="Recent Announcements"
            actions={
              announcements.length > 0 ? (
                <button
                  type="button"
                  className="vmp-btn is-subtle is-sm"
                  onClick={() => setSection('announcements')}
                >
                  View all
                </button>
              ) : undefined
            }
          >
            {loadingAnn ? (
              <p className="m-0 text-[13px] text-[#6E6E73]">Loading announcements...</p>
            ) : announcements.length === 0 ? (
              <p className="m-0 text-[13px] text-[#6E6E73]">No announcements posted yet.</p>
            ) : (
              <div className="divide-y divide-black/8">
                {announcements.slice(0, 3).map((item) => (
                  <article key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[14px] font-semibold text-[#1D1D1F]">{item.title}</h3>
                      {item.created_at ? (
                        <span className="text-[11.5px] text-[#86868B] tabular-nums">
                          {new Date(item.created_at).toLocaleDateString()}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-[#6E6E73]">
                      {item.body}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </SectionCard>
          </StaggerItem>
        </StaggerGroup>
      ) : null}

      {section === 'announcements' ? (
        <StaggerGroup className="vmp-page">
          <StaggerItem>
            <PageHeader
              kicker="Communications"
              title="Announcements"
              subtitle="Updates shared by the Secretariat and your department leadership."
            />
          </StaggerItem>
          <StaggerItem>
          {loadingAnn ? (
            <SectionCard>
              <p className="m-0 text-[13px] text-[#6E6E73]">Loading announcements...</p>
            </SectionCard>
          ) : announcements.length === 0 ? (
            <EmptyState
              icon={<Megaphone size={20} />}
              title="No announcements yet"
              description="New team updates will appear here as soon as they are published."
            />
          ) : (
            <div className="grid gap-3">
              {announcements.map((item) => (
                <article key={item.id} className="vmp-card vmp-card-pad">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-[15.5px] font-semibold text-[#1D1D1F]">{item.title}</h2>
                    {item.created_at ? (
                      <span className="text-[12px] text-[#86868B] tabular-nums">
                        {new Date(item.created_at).toLocaleString()}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#3A3A3C]">
                    {item.body}
                  </p>
                </article>
              ))}
            </div>
          )}
          </StaggerItem>
        </StaggerGroup>
      ) : null}

      {section === 'security' ? (
        <StaggerGroup className="vmp-page">
          <StaggerItem>
            <PageHeader
              kicker="My Account"
              title="Password & Security"
              subtitle="Update the password for your Veritas MUN portal login."
            />
          </StaggerItem>
          <StaggerItem>
          <SectionCard title="Change Password" className="max-w-lg">
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div className="vmp-field">
                <label className="vmp-label" htmlFor="vmp-new-pw">New password</label>
                <input
                  id="vmp-new-pw"
                  type="password"
                  className="vmp-input w-full"
                  required
                  minLength={MIN_AUTH_PASSWORD_LENGTH}
                  autoComplete="new-password"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  placeholder={`At least ${MIN_AUTH_PASSWORD_LENGTH} characters`}
                />
              </div>
              <div className="vmp-field">
                <label className="vmp-label" htmlFor="vmp-confirm-pw">Confirm new password</label>
                <input
                  id="vmp-confirm-pw"
                  type="password"
                  className="vmp-input w-full"
                  required
                  minLength={MIN_AUTH_PASSWORD_LENGTH}
                  autoComplete="new-password"
                  value={pw2}
                  onChange={(e) => setPw2(e.target.value)}
                  placeholder="Re-enter new password"
                />
              </div>
              <AnimatedNotice notice={pwNotice} onDismiss={() => setPwNotice(null)} />
              <button
                type="submit"
                className="vmp-btn"
                disabled={pwBusy}
                aria-busy={pwBusy}
              >
                {pwBusy ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </SectionCard>
          </StaggerItem>
        </StaggerGroup>
      ) : null}
    </DashboardShell>
  );
}
