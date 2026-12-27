import React, { useEffect, useState } from 'react';
import { Bell, LogOut, ShieldCheck } from 'lucide-react';
import { PortalFrame } from '../components/PortalFrame';
import { useAuth } from '../context/AuthContext';
import { navigate, RouterLink } from '../lib/router';
import { supabase } from '../lib/supabase';
import type { AnnouncementRow } from '../types/database';
import { canMemberViewAnnouncement, formatMemberWelcome } from '../utils/portalLogic';

export const AccountPage: React.FC = () => {
  const { user, profile, loading, signOut } = useAuth();
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(true);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login?next=/account', { replace: true });
    }
  }, [loading, user]);

  useEffect(() => {
    if (!supabase || !user || !profile?.active) {
      setLoadingAnnouncements(false);
      return;
    }

    let cancelled = false;
    setLoadingAnnouncements(true);

    supabase
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (cancelled) return;
        const rows = ((data as AnnouncementRow[] | null) ?? []).filter((a) =>
          canMemberViewAnnouncement(a, profile)
        );
        setAnnouncements(rows);
        setLoadingAnnouncements(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, profile]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);
    if (!supabase) return;
    if (newPassword.length < 10) {
      setPwError('Password must be at least 10 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Passwords do not match.');
      return;
    }

    setPwBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setPwError(error.message || 'Could not update password.');
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess('Password updated.');
    } finally {
      setPwBusy(false);
    }
  };

  if (loading) {
    return (
      <PortalFrame title="Team Account" subtitle="Loading your profile...">
        <div className="rounded-xl border border-black/8 bg-white p-8 text-[#6E6E73] text-[13.5px]">
          Checking session...
        </div>
      </PortalFrame>
    );
  }

  if (!user) return null;

  const welcomeHeadline = profile
    ? formatMemberWelcome(profile)
    : `Welcome, ${user.email || 'Team Member'}`;

  return (
    <PortalFrame
      title={welcomeHeadline}
      subtitle="Veritas MUN organizing team portal"
      maxWidthClass="max-w-5xl"
      headerRight={
        <div className="flex flex-wrap items-center gap-2">
          {profile?.role === 'admin' && profile.active ? (
            <RouterLink
              to="/admin"
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#6B1D2A] px-3.5 text-[12.5px] font-medium text-white no-underline hover:bg-[#551520] transition-colors"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Admin Panel</span>
            </RouterLink>
          ) : null}
          <button
            type="button"
            onClick={signOut}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-black/12 bg-white px-3 text-[12.5px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      }
    >
      {profile && !profile.active ? (
        <div className="mb-5 rounded-xl border border-[#F0C4C4] bg-[#FDF0F0] p-4 text-[#C62828]">
          <h2 className="text-[14px] font-semibold">Account Inactive</h2>
          <p className="mt-1 text-[13px]">
            Your team account is currently marked inactive. Contact a Veritas MUN administrator if you believe this is a mistake.
          </p>
        </div>
      ) : null}

      <div className="grid gap-5 md:grid-cols-12">
        <section className="md:col-span-5 rounded-xl border border-black/8 bg-white p-6 shadow-xs">
          <h2 className="border-b border-black/8 pb-3 text-[14.5px] font-semibold text-[#1D1D1F]">
            Member Details
          </h2>

          {profile ? (
            <dl className="mt-3 divide-y divide-black/6 text-[13.5px]">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#6E6E73]">Full Name</dt>
                <dd className="text-right font-medium text-[#1D1D1F]">{profile.full_name}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#6E6E73]">Email</dt>
                <dd className="text-right break-all text-[#1D1D1F]">{user.email || profile.email}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#6E6E73]">Position</dt>
                <dd className="text-right text-[#1D1D1F]">{profile.position || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#6E6E73]">Department</dt>
                <dd className="text-right text-[#1D1D1F]">{profile.department || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#6E6E73]">Portal Role</dt>
                <dd className="text-right font-medium capitalize text-[#6B1D2A]">{profile.role}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#6E6E73]">Status</dt>
                <dd className={`text-right font-medium ${profile.active ? 'text-[#1A7F37]' : 'text-[#C62828]'}`}>
                  {profile.active ? 'Active' : 'Inactive'}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-4 text-[13.5px] text-[#6E6E73]">
              Signed in as {user.email}. Your profile record is pending administrator assignment.
            </p>
          )}

          <div className="mt-6 border-t border-black/8 pt-5">
            <h3 className="text-[13.5px] font-semibold text-[#1D1D1F]">Update Password</h3>
            <form onSubmit={handlePasswordChange} className="mt-3 space-y-3">
              {pwError ? (
                <p className="rounded-lg border border-[#F0C4C4] bg-[#FDF0F0] px-3 py-2 text-[12.5px] text-[#C62828]" role="alert">
                  {pwError}
                </p>
              ) : null}
              {pwSuccess ? (
                <p className="rounded-lg border border-[#C6E6CF] bg-[#EDF7F0] px-3 py-2 text-[12.5px] text-[#1A7F37]" role="status">
                  {pwSuccess}
                </p>
              ) : null}
              <div>
                <label htmlFor="acct-new-pw" className="block text-[12px] font-medium text-[#1D1D1F]">
                  New password (10+ characters)
                </label>
                <input
                  id="acct-new-pw"
                  type="password"
                  minLength={10}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1 w-full h-9 rounded-lg border border-black/14 bg-white px-3 text-[13.5px] focus:border-[#6B1D2A] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="acct-confirm-pw" className="block text-[12px] font-medium text-[#1D1D1F]">
                  Confirm new password
                </label>
                <input
                  id="acct-confirm-pw"
                  type="password"
                  minLength={10}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 w-full h-9 rounded-lg border border-black/14 bg-white px-3 text-[13.5px] focus:border-[#6B1D2A] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={pwBusy}
                className="h-9 w-full rounded-lg bg-[#6B1D2A] px-4 text-[13px] font-medium text-white hover:bg-[#551520] transition-colors disabled:opacity-50 cursor-pointer"
              >
                {pwBusy ? 'Saving...' : 'Change Password'}
              </button>
            </form>
          </div>
        </section>

        <section className="md:col-span-7 rounded-xl border border-black/8 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between gap-3 border-b border-black/8 pb-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#6B1D2A]" aria-hidden="true" />
              <h2 className="text-[14.5px] font-semibold text-[#1D1D1F]">Announcements</h2>
            </div>
            <span className="text-[12px] text-[#86868B] tabular-nums">
              {announcements.length} {announcements.length === 1 ? 'message' : 'messages'}
            </span>
          </div>

          {loadingAnnouncements ? (
            <p className="mt-6 text-[13.5px] text-[#6E6E73]">Loading announcements...</p>
          ) : announcements.length === 0 ? (
            <div className="mt-5 rounded-lg border border-black/8 bg-[#FBFBFD] p-6 text-center">
              <p className="text-[13.5px] text-[#6E6E73]">
                No announcements for your role or department yet.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3 list-none p-0">
              {announcements.map((item) => (
                <li key={item.id} className="rounded-lg border border-black/8 bg-[#FBFBFD] p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-[14.5px] font-semibold text-[#1D1D1F]">{item.title}</h3>
                    <span className="text-[11.5px] tabular-nums text-[#86868B]">
                      {item.audience === 'all'
                        ? 'All Team'
                        : item.audience === 'heads'
                          ? 'Heads Only'
                          : `${item.target_department || 'Department'} Dept`}{' '}
                      · {new Date(item.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-[13.5px] leading-relaxed text-[#3A3A3C]">
                    {item.body}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PortalFrame>
  );
};
