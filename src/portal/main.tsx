import './design-system.css';
import { createRoot } from 'react-dom/client';
import { motion, MotionConfig } from 'motion/react';
import { APPLE_EASE, AnimatedNotice } from './components/ui/motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  mapAuthErrorMessage,
  MIN_AUTH_PASSWORD_LENGTH,
  normalizeAuthPath,
  parseAuthUrlCallback,
  resolveInitialAuthMode,
  resolvePortalGate,
  resolveSignupOutcome,
  validateAuthSubmission,
  type AuthMode
} from '../utils/portalAuthLogic';
import {
  APPLICATION_TRACK_CONFIGS,
  resolveApplicationTrack,
  type ApplicationTrackId
} from '../utils/applicationConfigs';
import { ApplicationForm } from './components/ApplicationForm';
import {
  DEFAULT_APPLICATION_SETTINGS,
  formatTrackStatusLabel,
  isTrackCurrentlyOpen,
  normalizeApplicationSettings,
  type ApplicationSettings
} from '../utils/committeesAndSettingsLogic';
import { CommitteesManagementView } from './components/CommitteesManagementView';
import { ApplicationsManagementView } from './components/ApplicationsManagementView';
import { ApplicationsReviewView } from './components/ApplicationsReviewView';
import { DelegateApplicationsReviewView } from './components/DelegateApplicationsReviewView';
import { InviteOnboardingView } from './components/InviteOnboardingView';
import { HrInvitesView } from './components/HrInvitesView';
import { EmailCenterView } from './components/EmailCenterView';
import { QrAttendanceView } from './components/QrAttendanceView';
import { AccountsGovernanceView } from './components/AccountsGovernanceView';
import { SignupEmailsView } from './components/SignupEmailsView';
import { DepartmentsRegistryView, OperationsWorkspaceView } from './components/DepartmentsAndOpsView';
import { ConferenceCmsView } from './components/ConferenceCmsView';
import { SupportAccessView } from './components/SupportAccessView';
import { SupportSessionOverlay } from './components/SupportSessionOverlay';
import { WelcomeExperience } from './components/WelcomeExperience';
import { ExecutiveOverview } from './components/ExecutiveOverview';
import { RosterManagerView } from './components/RosterManagerView';
import { AnnouncementsManagerView } from './components/AnnouncementsManagerView';
import { TeamCardsManagerView } from './components/TeamCardsManagerView';
import { AuditLogView } from './components/AuditLogView';
import { AccountDashboardView } from './components/AccountDashboardView';
import { DashboardShell, type ShellNavGroup } from './components/ui/DashboardShell';
import { ConfirmDialog, PortalErrorBoundary } from './components/ui/UiPrimitives';
import {
  getAuthorizedManagementTabs,
  isCmsAuthorizedProfile,
  isHrFullAccessProfile,
  isQrScannerAuthorizedProfile,
  type PortalTabId
} from '../utils/managementLogic';
import type { SupportAccessSession } from '../utils/supportAccessLogic';
import {
  Briefcase,
  Building2,
  CalendarDays,
  ClipboardList,
  History,
  Landmark,
  LayoutDashboard,
  Mail,
  MailCheck,
  Megaphone,
  Plus,
  QrCode,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  UserRound,
  Users
} from 'lucide-react';

// Publishable key: safe in the browser. All access is enforced by Row Level Security in the database.
const SUPABASE_URL =
  (import.meta.env?.VITE_SUPABASE_URL || '').trim() ||
  'https://iaionntcwjblvndmdesw.supabase.co';
const SUPABASE_KEY =
  (import.meta.env?.VITE_SUPABASE_ANON_KEY || '').trim() ||
  'sb_publishable_1Qg2Z-_1-QvviWwr-ZM9_w_3nmqnxX7';
const SIGNUP_WELCOME_KEY = 'veritas_signup_welcome_v1';
const SIGNUP_WELCOME_EVENT = 'veritas-signup-welcome';

const sb: any = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
});

// ---------- Sign in / create account ----------

function Auth({ recovery, path, initialMessage, initialIsError }: any) {
  const [mode, setMode] = useState<AuthMode>(() =>
    resolveInitialAuthMode(path, Boolean(recovery))
  );
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState(initialMessage || '');
  const [isErr, setIsErr] = useState(Boolean(initialIsError));
  const [resendEmail, setResendEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [signupWelcome, setSignupWelcome] = useState<{
    email: string;
    notice?: string;
  } | null>(null);

  useEffect(() => {
    if (recovery) setMode('reset');
    else {
      setMode((prev) => {
        const norm = normalizeAuthPath(path);
        if (norm === '/signup' && prev === 'in') return 'up';
        if (norm === '/login' && prev === 'up') return 'in';
        return prev;
      });
    }
  }, [recovery, path]);

  useEffect(() => {
    if (initialMessage) {
      setMsg(initialMessage);
      setIsErr(Boolean(initialIsError));
    }
  }, [initialMessage, initialIsError]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setMsg('');
    setIsErr(false);
    setResendEmail('');
    setSignupWelcome(null);
    const norm = normalizeAuthPath(location.pathname);
    if (norm === '/login' || norm === '/signup') {
      const target = next === 'up' ? '/signup' : '/login';
      if (norm !== target) window.history.replaceState(null, '', target);
    }
  };

  const resendConfirmation = async () => {
    const target = (resendEmail || email).trim().toLowerCase();
    if (!target) return;
    setBusy(true);
    const { error } = await sb.auth.resend({
      type: 'signup',
      email: target,
      options: { emailRedirectTo: location.origin + '/login' }
    });
    setBusy(false);
    if (error) {
      const mapped = mapAuthErrorMessage('up', error);
      setIsErr(true);
      setMsg(mapped.message);
      setSignupWelcome((current) =>
        current ? { ...current, notice: mapped.message } : current
      );
    } else {
      setIsErr(false);
      const notice = `Confirmation email sent to ${target}. Check your inbox and spam folder.`;
      setMsg(notice);
      setSignupWelcome((current) => (current ? { ...current, notice } : current));
    }
  };

  const go = async (e: any) => {
    e.preventDefault();
    setMsg('');
    setIsErr(false);
    setResendEmail('');
    const em = email.trim().toLowerCase();
    const validationErr = validateAuthSubmission(mode, em, pw, pw2);
    if (validationErr) {
      setIsErr(true);
      setMsg(validationErr);
      return;
    }

    setBusy(true);
    try {
      if (mode === 'in') {
        const { error } = await sb.auth.signInWithPassword({ email: em, password: pw });
        if (error) {
          const mapped = mapAuthErrorMessage('in', error);
          setIsErr(true);
          setMsg(mapped.message);
          if (mapped.showResend) setResendEmail(em);
        }
      } else if (mode === 'up') {
        try {
          sessionStorage.setItem(SIGNUP_WELCOME_KEY, '1');
        } catch {}
        const result = await sb.auth.signUp({
          email: em,
          password: pw,
          options: { emailRedirectTo: location.origin + '/login' }
        });
        let outcome = resolveSignupOutcome(result);
        if (outcome.status === 'confirm_email' && result.data?.user?.email_confirmed_at) {
          const { error: signInError } = await sb.auth.signInWithPassword({
            email: em,
            password: pw
          });
          if (!signInError) {
            outcome = {
              status: 'signed_in',
              message: 'Account created and confirmed. Signing you in...',
              canResend: false
            };
          } else {
            outcome = {
              status: 'error',
              message:
                'Your account was created and your email is already confirmed, but automatic sign-in did not complete. Use Sign In with the same email and password, or choose Forgot Password.',
              canResend: false
            };
          }
        }
        if (outcome.status === 'signed_in') {
          setMsg('');
          setIsErr(false);
          window.dispatchEvent(new Event(SIGNUP_WELCOME_EVENT));
        } else {
          try {
            sessionStorage.removeItem(SIGNUP_WELCOME_KEY);
          } catch {}
          setMsg(outcome.message);
          setIsErr(outcome.status === 'error' || outcome.status === 'already_registered');
          if (outcome.canResend) setResendEmail(em);
          if (outcome.status === 'confirm_email') setSignupWelcome({ email: em });
        }
      } else if (mode === 'forgot') {
        const { error } = await sb.auth.resetPasswordForEmail(em, {
          redirectTo: location.origin + '/login'
        });
        if (error) {
          const mapped = mapAuthErrorMessage('forgot', error);
          setIsErr(true);
          setMsg(mapped.message);
        } else {
          setIsErr(false);
          setMsg(
            'If that email has an account, a reset link is on its way. Check your inbox and spam folder.'
          );
        }
      } else {
        const { error } = await sb.auth.updateUser({ password: pw });
        if (error) {
          const mapped = mapAuthErrorMessage('reset', error);
          setIsErr(true);
          setMsg(mapped.message);
        } else {
          setIsErr(false);
          setMsg('Password updated. Redirecting to your account...');
          setTimeout(() => {
            location.href = '/account';
          }, 800);
        }
      }
    } catch (caught: any) {
      if (mode === 'up') {
        try {
          sessionStorage.removeItem(SIGNUP_WELCOME_KEY);
        } catch {}
      }
      const raw = String(caught?.message || '');
      const mapped = mapAuthErrorMessage(mode, {
        message: raw || 'The request could not be completed. Check your connection and try again.'
      });
      setIsErr(true);
      setMsg(mapped.message);
      if (mapped.showResend) setResendEmail(em);
    } finally {
      setBusy(false);
    }
  };

  const titles: Record<AuthMode, string> = {
    in: 'Sign in',
    up: 'Create account',
    forgot: 'Reset password',
    reset: 'Choose a new password'
  };

  if (signupWelcome) {
    return (
      <WelcomeExperience
        name={signupWelcome.email.split('@')[0]}
        email={signupWelcome.email}
        message="Your email is on the approved Veritas MUN team list, and your account registration has been received."
        nextStep={
          signupWelcome.notice ||
          'We sent a confirmation link to your inbox. Open that email and confirm your address before signing in.'
        }
        actionLabel="Back to sign in"
        onAction={() => switchMode('in')}
        secondaryLabel="Resend confirmation email"
        onSecondary={() => void resendConfirmation()}
      />
    );
  }

  return (
    <div className="vmp-auth-wrap">
      <motion.form
        key={mode}
        initial={{ opacity: 0, y: 10, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.26, ease: APPLE_EASE }}
        className="vmp-auth-card"
        onSubmit={go}
      >
        <div className="vmp-auth-brand">
          <img src="/logo.png" alt="Veritas MUN" />
          <div className="leading-tight">
            <div className="text-[15px] font-semibold text-[#1D1D1F]">Veritas MUN</div>
            <div className="text-[11.5px] text-[#6E6E73]">Team Portal</div>
          </div>
        </div>

        <h1>{titles[mode]}</h1>
        <p>
          {mode === 'up'
            ? `Use your approved team roster email and choose a password (at least ${MIN_AUTH_PASSWORD_LENGTH} characters).`
            : mode === 'forgot'
              ? 'Enter your email address and we will send a password reset link.'
              : mode === 'reset'
                ? 'Choose a strong new password for your account.'
                : 'Sign in with your Veritas MUN team account.'}
        </p>

        <div className="space-y-3.5">
          {mode !== 'reset' && (
            <div className="vmp-field">
              <label className="vmp-label" htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                className="vmp-input w-full"
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
          )}
          {mode !== 'forgot' && (
            <div className="vmp-field">
              <label className="vmp-label" htmlFor="auth-pw">
                {mode === 'in' ? 'Password' : 'New password'}
              </label>
              <input
                id="auth-pw"
                className="vmp-input w-full"
                type="password"
                required
                minLength={mode === 'up' || mode === 'reset' ? MIN_AUTH_PASSWORD_LENGTH : undefined}
                placeholder={mode === 'in' ? 'Enter password' : `At least ${MIN_AUTH_PASSWORD_LENGTH} characters`}
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              />
            </div>
          )}
          {(mode === 'up' || mode === 'reset') && (
            <div className="vmp-field">
              <label className="vmp-label" htmlFor="auth-pw2">Repeat password</label>
              <input
                id="auth-pw2"
                className="vmp-input w-full"
                type="password"
                required
                minLength={MIN_AUTH_PASSWORD_LENGTH}
                placeholder="Repeat password"
                value={pw2}
                onChange={(e) => setPw2(e.target.value)}
                autoComplete="new-password"
              />
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <button className="vmp-btn is-lg w-full" disabled={busy} aria-busy={busy}>
            {busy ? 'Please wait...' : titles[mode]}
          </button>
          {resendEmail && (
            <button
              type="button"
              className="vmp-btn is-secondary w-full"
              disabled={busy}
              aria-busy={busy}
              onClick={resendConfirmation}
            >
              Resend confirmation email
            </button>
          )}
        </div>

        <div className="mt-4">
          <AnimatedNotice notice={msg ? { kind: isErr ? 'danger' : 'success', text: msg } : null} />
        </div>

        {mode !== 'reset' && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-black/8 pt-4 text-[12.5px]">
            {mode !== 'in' && (
              <a
                href="/login"
                className="font-medium text-[#6B1D2A] hover:underline"
                onClick={(e) => {
                  e.preventDefault();
                  switchMode('in');
                }}
              >
                Sign in
              </a>
            )}
            {mode !== 'up' && (
              <a
                href="/signup"
                className="font-medium text-[#6B1D2A] hover:underline"
                onClick={(e) => {
                  e.preventDefault();
                  switchMode('up');
                }}
              >
                Create account
              </a>
            )}
            {mode === 'in' && (
              <a
                href="#"
                className="text-[#6E6E73] hover:text-[#1D1D1F] hover:underline"
                onClick={(e) => {
                  e.preventDefault();
                  switchMode('forgot');
                }}
              >
                Forgot password?
              </a>
            )}
            <a href="/" className="text-[#6E6E73] hover:text-[#1D1D1F] hover:underline">
              Back to site
            </a>
          </div>
        )}
      </motion.form>
    </div>
  );
}

// ---------- Public application form (/apply) ----------

const ALL_TRACK_IDS: readonly ApplicationTrackId[] = ['Volunteers', 'Security', 'Press'];

function Apply() {
  const [track, setTrack] = useState<ApplicationTrackId>(() =>
    resolveApplicationTrack(location.search)
  );
  const [settings, setSettings] = useState<ApplicationSettings>(DEFAULT_APPLICATION_SETTINGS);
  const [loadingSettings, setLoadingSettings] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    sb.from('site_content')
      .select('key, value')
      .eq('key', 'application_settings')
      .maybeSingle()
      .then(({ data }: any) => {
        if (!active) return;
        setSettings(normalizeApplicationSettings(data?.value));
        setLoadingSettings(false);
      })
      .catch(() => {
        if (active) setLoadingSettings(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const switchTrack = (next: ApplicationTrackId) => {
    setTrack(next);
    const url = new URL(location.href);
    url.searchParams.set('track', APPLICATION_TRACK_CONFIGS[next].slug);
    window.history.replaceState(null, '', url.pathname + url.search);
  };

  if (loadingSettings) {
    return (
      <div className="apply-shell">
        <div className="apply-top">
          <a className="brand-link" href="/">Veritas MUN</a>
          <a className="back-link" href="/">&larr; Back to Veritas MUN</a>
        </div>
        <div className="apply-card" style={{ maxWidth: 680 }}>
          <p className="apply-kicker">Veritas MUN</p>
          <h1 className="apply-title">Checking application status...</h1>
        </div>
      </div>
    );
  }

  const activeConfig = APPLICATION_TRACK_CONFIGS[track];
  const isOpen = isTrackCurrentlyOpen(settings, track);
  const otherOpenTracks = ALL_TRACK_IDS.filter((id) => {
    if (id === track) return false;
    const cfg = APPLICATION_TRACK_CONFIGS[id];
    return settings[cfg.settingsKey].visible && isTrackCurrentlyOpen(settings, id);
  }).map((id) => ({ id, label: APPLICATION_TRACK_CONFIGS[id].switchLabel }));

  if (!isOpen) {
    return (
      <div className="apply-shell">
        <div className="apply-top">
          <a className="brand-link" href="/">Veritas MUN</a>
          <div className="apply-top-links">
            {otherOpenTracks.map((item) => (
              <button
                key={item.id}
                type="button"
                className="back-link"
                onClick={() => switchTrack(item.id)}
              >
                {item.label}
              </button>
            ))}
            <a className="back-link" href="/">&larr; Back to Veritas MUN</a>
          </div>
        </div>
        <div className="apply-card" style={{ maxWidth: 680 }}>
          <div className="tag r" style={{ marginBottom: 12 }}>
            {activeConfig.title} &mdash; {formatTrackStatusLabel(false)}
          </div>
          <p className="apply-kicker">{activeConfig.kicker}</p>
          <h1 className="apply-title">Applications are currently closed</h1>
          <p className="apply-sub">
            The {activeConfig.kicker} is not currently accepting new submissions. Please check back
            on the Veritas MUN homepage for updates.
          </p>
          <div className="toolbar" style={{ marginTop: 24 }}>
            <a className="vmp-btn" href="/">Back to Veritas MUN</a>
            {otherOpenTracks.map((item) => (
              <button
                key={item.id}
                type="button"
                className="vmp-btn is-secondary"
                onClick={() => switchTrack(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <ApplicationForm
      sb={sb}
      config={activeConfig}
      switchTracks={otherOpenTracks}
      onSwitchTrack={switchTrack}
    />
  );
}

// ---------- Site content JSON key editor (nested inside Conference CMS) ----------

const DEFAULTS: any = {
  hero_tagline: 'Where diplomacy meets truth.',
  about_text: '',
  committees: { tba: true, items: [] },
  schedule: { tba: true, items: [] },
  faq: { tba: true, items: [] },
  register: { tba: true, link: '' }
};

function Content({ log }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const [nk, setNk] = useState('');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await sb.from('site_content').select('*').order('key');
    setRows(data || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const put = async (key: string, raw: any) => {
    let value = raw;
    if (typeof raw === 'string') {
      try {
        value = JSON.parse(raw);
      } catch {
        value = raw;
      }
    }
    const { error } = await sb
      .from('site_content')
      .upsert({ key, value, updated_at: new Date().toISOString() });
    setMsg(
      error
        ? { kind: 'danger', text: error.message }
        : { kind: 'success', text: `Saved "${key}".` }
    );
    if (!error) {
      log('update content', { key });
      await load();
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const { error } = await sb.from('site_content').delete().eq('key', pendingDelete);
    setMsg(
      error
        ? { kind: 'danger', text: error.message }
        : { kind: 'success', text: `Deleted "${pendingDelete}".` }
    );
    if (!error) {
      log('delete content', { key: pendingDelete });
      await load();
    }
    setPendingDelete(null);
  };

  const seed = async () => {
    for (const k of Object.keys(DEFAULTS)) {
      if (!rows.find((r) => r.key === k)) await put(k, DEFAULTS[k]);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#1D1D1F]">Advanced Site Content Keys</h3>
          <p className="mt-0.5 text-[12.5px] text-[#6E6E73]">
            Raw key-value settings powering the public website. Plain text saves as text; valid JSON saves as structured data.
          </p>
        </div>
        <button type="button" className="vmp-btn is-secondary is-sm" onClick={() => void seed()}>
          Add default keys
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          className="vmp-input min-w-[200px]"
          placeholder="new_setting_key"
          value={nk}
          onChange={(e) => setNk(e.target.value.replace(/\W/g, '_'))}
        />
        <button
          type="button"
          className="vmp-btn is-sm"
          onClick={() => {
            if (nk) {
              void put(nk, '');
              setNk('');
            }
          }}
        >
          <Plus size={13} />
          Add key
        </button>
      </div>

      {msg ? (
        <div className={`vmp-alert ${msg.kind === 'danger' ? 'is-danger' : 'is-success'}`}>
          {msg.text}
        </div>
      ) : null}

      <div className="space-y-3">
        {rows.map((r) => {
          const v = typeof r.value === 'string' ? r.value : JSON.stringify(r.value, null, 2);
          return (
            <div key={r.key + v} className="rounded-xl border border-black/8 bg-[#FBFBFD] p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <code className="text-[12.5px] font-semibold text-[#6B1D2A]">{r.key}</code>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="vmp-btn is-sm"
                    onClick={() =>
                      void put(r.key, (document.getElementById('k_' + r.key) as HTMLTextAreaElement).value)
                    }
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className="vmp-btn is-danger-soft is-sm"
                    onClick={() => setPendingDelete(r.key)}
                    aria-label={`Delete ${r.key}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <textarea
                id={'k_' + r.key}
                className="vmp-textarea w-full font-mono text-[12px]"
                defaultValue={v}
              />
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete content key"
        description={pendingDelete ? `Delete site content key "${pendingDelete}"?` : ''}
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

// ---------- Main Workspace Shell ----------

const TAB_ICON_MAP: Record<PortalTabId, any> = {
  overview: LayoutDashboard,
  applications: ClipboardList,
  delegate_applications: Users,
  applications_management: SlidersHorizontal,
  hr_invites: UserPlus,
  email_center: Mail,
  announcements: Megaphone,
  qr_attendance: QrCode,
  qr_scanner: ScanLine,
  my_pass: QrCode,
  operations: Briefcase,
  departments: Building2,
  roster: Users,
  signup_emails: MailCheck,
  accounts: UserRound,
  support_access: ShieldCheck,
  audit_log: History,
  committees_management: Landmark,
  conference_cms: CalendarDays,
  team_cards: Users
};

const GROUP_ORDER = [
  'Operations',
  'Applications & HR',
  'Communications',
  'QR & Floor',
  'Team & Governance',
  'Website CMS'
] as const;

function resolvePreferredTab(path: string, tabs: { id: PortalTabId }[]): PortalTabId {
  const norm = normalizeAuthPath(path);
  const has = (id: PortalTabId) => tabs.some((t) => t.id === id);
  if (norm === '/pass' && has('my_pass')) return 'my_pass';
  if (norm === '/scanner' && has('qr_scanner')) return 'qr_scanner';
  if (norm === '/staff') {
    if (has('operations')) return 'operations';
    if (has('my_pass')) return 'my_pass';
  }
  return tabs[0]?.id || 'my_pass';
}

function Admin({ me, path }: any) {
  const admin = me.role === 'admin';
  const [supportAuthorized, setSupportAuthorized] = useState(false);
  const [activeSupportSession, setActiveSupportSession] =
    useState<SupportAccessSession | null>(null);

  useEffect(() => {
    if (!admin) {
      setSupportAuthorized(false);
      setActiveSupportSession(null);
      return;
    }
    let mounted = true;
    (async () => {
      try {
        const { data, error } = await sb.rpc('get_support_access_status');
        if (!mounted || error || !data) return;
        setSupportAuthorized(Boolean(data.authorized));
        if (data.active_session && data.active_session.status === 'active') {
          setActiveSupportSession(data.active_session as SupportAccessSession);
        }
      } catch {
        // Support access RPC may not exist on unmigrated DBs; keep disabled cleanly
      }
    })();
    return () => {
      mounted = false;
    };
  }, [admin, me.id]);

  const authorizedTabs = useMemo(
    () => getAuthorizedManagementTabs(me, { supportAuthorized }),
    [me, supportAuthorized]
  );
  const [tab, setTab] = useState<PortalTabId>(() => resolvePreferredTab(path, authorizedTabs));

  useEffect(() => {
    if (!authorizedTabs.some((t) => t.id === tab)) {
      setTab(resolvePreferredTab(path, authorizedTabs));
    }
  }, [authorizedTabs, tab, path]);

  useEffect(() => {
    const norm = normalizeAuthPath(path);
    if (norm === '/pass' || norm === '/scanner' || norm === '/staff') {
      setTab(resolvePreferredTab(norm, authorizedTabs));
    }
  }, [path, authorizedTabs]);

  const log = useCallback(
    (action: string, details: any = {}) =>
      sb.from('audit_log').insert({ user_id: me.id, action, details }),
    [me.id]
  );

  if (normalizeAuthPath(path) === '/scanner' && !isQrScannerAuthorizedProfile(me)) {
    return (
      <div className="vmp-auth-wrap">
        <div className="vmp-auth-card">
          <h2>Access denied</h2>
          <p>Live QR scanning is restricted to Secretariat / IT Administrators and Security operators.</p>
          <div className="flex flex-wrap gap-2">
            <a className="vmp-btn" href="/pass">My QR Pass</a>
            <a className="vmp-btn is-secondary" href="/account">My account</a>
          </div>
        </div>
      </div>
    );
  }

  if (activeSupportSession) {
    return (
      <SupportSessionOverlay
        sb={sb}
        session={activeSupportSession}
        operatorName={me.full_name || me.email || 'Admin'}
        onSessionEnded={() => setActiveSupportSession(null)}
      />
    );
  }

  const navGroups: ShellNavGroup[] = GROUP_ORDER.map((title) => ({
    title,
    items: authorizedTabs
      .filter((t) => t.group === title)
      .map((t) => ({
        id: t.id,
        label: t.label,
        icon: TAB_ICON_MAP[t.id] || LayoutDashboard
      }))
  })).filter((g) => g.items.length > 0);

  const activeTabDef = authorizedTabs.find((t) => t.id === tab);
  const initials = (me.full_name || 'VM')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0])
    .join('')
    .toUpperCase();
  const roleBadgeLabel = admin
    ? 'Admin'
    : isHrFullAccessProfile(me)
      ? 'HR Executive'
      : me.role === 'head'
        ? me.eb_rank === 'co_head'
          ? 'Co-Head'
          : 'Department Head'
        : 'Staff Member';
  const canIssueHrInvite = authorizedTabs.some((t) => t.id === 'hr_invites');

  return (
    <DashboardShell
      portalSubtitle={admin ? 'Admin Portal' : 'Management'}
      groups={navGroups}
      activeId={tab}
      onSelect={(id) => setTab(id as PortalTabId)}
      activeTitle={activeTabDef?.label || 'Workspace'}
      roleLabel={roleBadgeLabel}
      userName={me.full_name || 'Team member'}
      userMeta={me.department ? `${me.position || me.role} · ${me.department}` : me.position || me.role}
      userInitials={initials}
      onSignOut={() => void sb.auth.signOut()}
    >
      <PortalErrorBoundary>
        <div className="admin-layout">
          {tab === 'overview' && (
            <ExecutiveOverview me={me} sb={sb} onNavigate={(id) => setTab(id)} />
          )}
          {tab === 'applications' && (
            <ApplicationsReviewView
              sb={sb}
              me={me}
              canIssueHrInvite={canIssueHrInvite}
              onNavigateTab={(id) => setTab(id as PortalTabId)}
            />
          )}
          {tab === 'delegate_applications' && (
            <DelegateApplicationsReviewView sb={sb} me={me} />
          )}
          {tab === 'applications_management' && (
            <ApplicationsManagementView sb={sb} log={log} />
          )}
          {tab === 'hr_invites' && <HrInvitesView sb={sb} me={me} />}
          {tab === 'email_center' && <EmailCenterView sb={sb} me={me} log={log} />}
          {tab === 'qr_attendance' && (
            <QrAttendanceView sb={sb} me={me} initialMode="registry" />
          )}
          {tab === 'qr_scanner' && (
            <QrAttendanceView sb={sb} me={me} initialMode="scanner" />
          )}
          {tab === 'my_pass' && <QrAttendanceView sb={sb} me={me} initialMode="pass" />}
          {tab === 'operations' && (
            <OperationsWorkspaceView sb={sb} me={me} log={log} />
          )}
          {tab === 'departments' && (
            <DepartmentsRegistryView sb={sb} me={me} log={log} />
          )}
          {tab === 'committees_management' && (
            <CommitteesManagementView sb={sb} log={log} />
          )}
          {tab === 'conference_cms' && (
            <ConferenceCmsView
              sb={sb}
              log={log}
              siteContentPanel={
                isCmsAuthorizedProfile(me) ? (
                  <div className="vmp-card vmp-card-pad mt-4">
                    <Content log={log} />
                  </div>
                ) : undefined
              }
            />
          )}
          {tab === 'accounts' && (
            <AccountsGovernanceView sb={sb} me={me} log={log} />
          )}
          {tab === 'support_access' && supportAuthorized && (
            <SupportAccessView
              sb={sb}
              me={me}
              onSessionStarted={(s) => setActiveSupportSession(s)}
            />
          )}
          {tab === 'roster' && <RosterManagerView sb={sb} log={log} />}
          {tab === 'signup_emails' && <SignupEmailsView sb={sb} log={log} />}
          {tab === 'team_cards' && <TeamCardsManagerView sb={sb} log={log} />}
          {tab === 'announcements' && <AnnouncementsManagerView sb={sb} log={log} />}
          {tab === 'audit_log' && <AuditLogView sb={sb} />}
        </div>
      </PortalErrorBoundary>
    </DashboardShell>
  );
}

function App() {
  const [s, setS] = useState<any>(undefined);
  const [me, setMe] = useState<any>(undefined);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [rec, setRec] = useState(false);
  const [authNotice, setAuthNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [showSignupWelcome, setShowSignupWelcome] = useState(() => {
    try {
      return sessionStorage.getItem(SIGNUP_WELCOME_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [path, setPath] = useState<string>(() => normalizeAuthPath(location.pathname));

  useEffect(() => {
    const onSignupWelcome = () => setShowSignupWelcome(true);
    window.addEventListener(SIGNUP_WELCOME_EVENT, onSignupWelcome);
    return () => window.removeEventListener(SIGNUP_WELCOME_EVENT, onSignupWelcome);
  }, []);

  const dismissSignupWelcome = () => {
    try {
      sessionStorage.removeItem(SIGNUP_WELCOME_KEY);
    } catch {}
    setShowSignupWelcome(false);
    if (['/signup', '/login'].includes(normalizeAuthPath(location.pathname))) {
      window.history.replaceState(null, '', '/account');
      setPath('/account');
    }
  };

  useEffect(() => {
    const onPop = () => setPath(normalizeAuthPath(location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    let active = true;
    const { data: l } = sb.auth.onAuthStateChange((ev: any, x: any) => {
      if (!active) return;
      if (ev === 'PASSWORD_RECOVERY') setRec(true);
      if (ev === 'SIGNED_OUT' || ev === 'USER_UPDATED') setRec(false);
      setS(x);
    });

    (async () => {
      const cb = parseAuthUrlCallback(location.search, location.hash);
      if (cb.isRecovery && active) setRec(true);

      if (cb.errorMessage) {
        if (active) setAuthNotice({ text: cb.errorMessage, isError: true });
        window.history.replaceState(null, '', location.pathname);
      } else if (cb.code) {
        const { error } = await sb.auth.exchangeCodeForSession(cb.code);
        const cleanUrl = new URL(location.href);
        cleanUrl.searchParams.delete('code');
        cleanUrl.searchParams.delete('state');
        window.history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
        if (error && active) {
          setAuthNotice({
            text: 'Confirmation link processed or opened in a different browser. Please sign in with your email and password.',
            isError: true
          });
        }
      } else if (cb.tokenHash && cb.otpType) {
        const { error } = await sb.auth.verifyOtp({
          token_hash: cb.tokenHash,
          type: cb.otpType
        });
        const cleanUrl = new URL(location.href);
        cleanUrl.searchParams.delete('token_hash');
        cleanUrl.searchParams.delete('type');
        window.history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
        if (error && active) {
          setAuthNotice({
            text: error.message || 'Email link could not be verified.',
            isError: true
          });
        } else if (cb.otpType === 'recovery' && active) {
          setRec(true);
        }
      }

      const { data } = await sb.auth.getSession();
      if (active) setS(data.session);
    })();

    return () => {
      active = false;
      l.subscription.unsubscribe();
    };
  }, []);

  const loadProfile = useCallback(async (userId: string) => {
    setProfileLoading(true);
    setProfileError(null);
    const { data, error } = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (error) {
      setProfileError(error.message || 'Could not load your profile record.');
      setMe(null);
    } else {
      setMe(data || null);
    }
    setProfileLoading(false);
  }, []);

  useEffect(() => {
    const uid = s?.user?.id;
    if (uid) {
      setMe(undefined);
      void loadProfile(uid);
    } else {
      setMe(undefined);
      setProfileError(null);
      setProfileLoading(false);
    }
  }, [s?.user?.id, loadProfile]);

  if (path === '/apply') return <Apply />;
  if (path === '/invite' || path.startsWith('/invite/') || path === '/eb-signup' || path === '/setup') {
    return <InviteOnboardingView sb={sb} pathname={path} />;
  }

  const gate = resolvePortalGate({
    sessionLoading: s === undefined,
    hasSession: Boolean(s),
    isRecovery: rec,
    profileLoading: Boolean(s) && (profileLoading || me === undefined),
    profileError,
    profile: me || null,
    pathname: path
  });

  if (gate === 'loading_session' || gate === 'loading_profile') {
    return (
      <div className="vmp-auth-wrap">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.24, ease: APPLE_EASE }}
          className="text-center"
        >
          <img
            src="/logo.png"
            alt="Veritas MUN"
            className="mx-auto mb-3 h-10 w-10 rounded-xl border border-black/10 object-cover animate-pulse"
          />
          <p className="m-0 text-[13px] font-medium text-[#6E6E73]">Loading workspace...</p>
        </motion.div>
      </div>
    );
  }
  if (gate === 'auth') {
    return (
      <Auth
        recovery={rec}
        path={path}
        initialMessage={authNotice?.text}
        initialIsError={authNotice?.isError}
      />
    );
  }
  if (gate === 'profile_error') {
    return (
      <div className="vmp-auth-wrap">
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.26, ease: APPLE_EASE }}
          className="vmp-auth-card"
        >
          <h2>Could not load account</h2>
          <p>{profileError}</p>
          <div className="flex flex-wrap gap-2">
            <button className="vmp-btn" onClick={() => s?.user?.id && void loadProfile(s.user.id)}>
              Retry
            </button>
            <button className="vmp-btn is-secondary" onClick={() => void sb.auth.signOut()}>
              Sign out
            </button>
          </div>
        </motion.div>
      </div>
    );
  }
  if (gate === 'missing_profile') {
    return (
      <div className="vmp-auth-wrap">
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.26, ease: APPLE_EASE }}
          className="vmp-auth-card"
        >
          <h2>Profile not found</h2>
          <p>
            You signed in as <strong className="text-[#1D1D1F]">{s?.user?.email}</strong>, but no
            staff profile record was found for this account. Make sure your email is on the team
            roster and ask an admin to check your profile.
          </p>
          <div className="flex flex-wrap gap-2">
            <button className="vmp-btn" onClick={() => s?.user?.id && void loadProfile(s.user.id)}>
              Retry
            </button>
            <button className="vmp-btn is-secondary" onClick={() => void sb.auth.signOut()}>
              Sign out
            </button>
          </div>
        </motion.div>
      </div>
    );
  }
  if (gate === 'waiting_approval') {
    return (
      <div className="vmp-auth-wrap">
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.26, ease: APPLE_EASE }}
          className="vmp-auth-card"
        >
          <h2>Waiting for approval</h2>
          <p>
            Your account ({me.email || s?.user?.email}) is created and confirmed. An admin needs to
            mark your account Active in Accounts before you can access the portal.
          </p>
          <div className="flex flex-wrap gap-2">
            <button className="vmp-btn" onClick={() => s?.user?.id && void loadProfile(s.user.id)}>
              Check again
            </button>
            <button className="vmp-btn is-secondary" onClick={() => void sb.auth.signOut()}>
              Sign out
            </button>
          </div>
        </motion.div>
      </div>
    );
  }
  if (gate === 'access_denied') {
    return (
      <div className="vmp-auth-wrap">
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.26, ease: APPLE_EASE }}
          className="vmp-auth-card"
        >
          <h2>Access denied</h2>
          <p>This area is for the Secretariat, IT and department heads.</p>
          <div className="flex flex-wrap gap-2">
            <a className="vmp-btn" href="/account">My account</a>
            <a className="vmp-btn is-secondary" href="/pass">My QR Pass</a>
          </div>
        </motion.div>
      </div>
    );
  }
  if (showSignupWelcome && (gate === 'admin' || gate === 'account')) {
    return (
      <WelcomeExperience
        name={me?.full_name || ''}
        email={me?.email || s?.user?.email || ''}
        department={me?.department || ''}
        position={me?.position || me?.role || ''}
        message="Your Veritas MUN team account has been created successfully. Welcome aboard."
        nextStep="Your assigned position and department are shown above. Continue to your workspace to access your team tools and announcements."
        actionLabel="Enter your Veritas workspace"
        onAction={dismissSignupWelcome}
      />
    );
  }
  if (gate === 'admin') return <Admin me={me} path={path} />;
  return <AccountDashboardView sb={sb} me={me} />;
}

createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>
);
