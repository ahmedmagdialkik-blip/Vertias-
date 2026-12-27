// Pure logic for Super Admin "Sign in as" session impersonation.
// Decoupled from browser globals where possible and unit-tested via node:test.

export const IMPERSONATION_PATH = '/impersonate';
export const IMPERSONATION_READY_EVENT = 'VERITAS_IMPERSONATION_READY';
export const IMPERSONATION_HANDOFF_EVENT = 'VERITAS_IMPERSONATION_HANDOFF';
export const IMPERSONATION_ERROR_EVENT = 'VERITAS_IMPERSONATION_ERROR';

const HANDOFF_CODE_RE = /^[0-9a-f]{64}$/i;
const ELIGIBLE_ROLES = new Set(['member', 'head', 'admin']);

export interface ImpersonationProfileLike {
  id: string;
  email?: string | null;
  full_name?: string | null;
  role?: string | null;
  department?: string | null;
  position?: string | null;
  active?: boolean | null;
  permissions?: Record<string, boolean> | null;
}

export interface ImpersonationSessionRecord {
  id: string;
  initiator_email: string;
  target_user_id: string | null;
  target_email: string;
  target_full_name: string;
  target_role: string;
  target_department: string;
  redirect_path: string;
  status: 'active' | 'ended';
  started_at: string;
  ended_at?: string | null;
  end_reason?: string | null;
}

export function isPlatformSuperAdminProfile(
  profile: ImpersonationProfileLike | null | undefined
): boolean {
  return Boolean(
    profile &&
      profile.active === true &&
      profile.role === 'admin' &&
      profile.permissions?.['platform.super_admin'] === true
  );
}

export function resolveImpersonationRedirectPath(role: string | null | undefined): '/admin' | '/account' {
  return role === 'admin' || role === 'head' ? '/admin' : '/account';
}

export function evaluateImpersonationEligibility(
  actor: ImpersonationProfileLike | null | undefined,
  target: ImpersonationProfileLike | null | undefined
): { eligible: boolean; reason?: string } {
  if (!isPlatformSuperAdminProfile(actor)) {
    return { eligible: false, reason: 'Only active Platform Super Admins can use Sign in as.' };
  }
  if (!target || !target.id) {
    return { eligible: false, reason: 'Account record is unavailable.' };
  }
  if (actor && target.id === actor.id) {
    return { eligible: false, reason: 'You are already signed in as this account.' };
  }
  if (target.active !== true) {
    return { eligible: false, reason: 'Disabled or suspended accounts cannot be impersonated.' };
  }
  if (!ELIGIBLE_ROLES.has(String(target.role || ''))) {
    return { eligible: false, reason: 'This account role is not eligible for impersonation.' };
  }
  const email = String(target.email || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { eligible: false, reason: 'This account does not have a valid email address.' };
  }
  return { eligible: true };
}

export function isValidHandoffCode(raw: unknown): raw is string {
  return typeof raw === 'string' && HANDOFF_CODE_RE.test(raw.trim());
}

export function isTrustedHandoffMessage(
  eventOrigin: string,
  expectedOrigin: string,
  eventSource: unknown,
  expectedSource: unknown
): boolean {
  if (!expectedOrigin || !expectedSource) return false;
  return eventOrigin === expectedOrigin && eventSource === expectedSource;
}

/**
 * Pure in-memory Storage implementation compatible with @supabase/supabase-js.
 * Keeps impersonated session tokens strictly in JS memory for this tab only,
 * never touching localStorage, sessionStorage, cookies, or URLs.
 */
export function createInMemoryAuthStorage(): {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  size: () => number;
} {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    size: () => store.size
  };
}

export function buildImpersonationHandoffUrl(origin: string): string {
  const url = new URL(IMPERSONATION_PATH, origin);
  url.search = '';
  url.hash = '';
  return url.toString();
}

export function isUsablePopupWindow(
  win: { closed?: boolean } | null | undefined
): win is { closed?: boolean } {
  return Boolean(win && !win.closed);
}

export function isEmbeddedFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    // Cross-origin frame access throws SecurityError, which means we are embedded.
    return true;
  }
}

export function buildImpersonationHandoffLaunchUrl(origin: string, handoffCode: string): string {
  if (!isValidHandoffCode(handoffCode)) {
    throw new Error('Cannot build launch URL with an invalid handoff code.');
  }
  const url = new URL(IMPERSONATION_PATH, origin);
  url.search = '';
  url.hash = `handoff=${handoffCode.trim().toLowerCase()}`;
  return url.toString();
}

export function extractHandoffCodeFromHash(hash: string | null | undefined): string | null {
  if (!hash) return null;
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const code = (params.get('handoff') || '').trim();
  return isValidHandoffCode(code) ? code.toLowerCase() : null;
}

export function isInternalPortalSpaPath(href: string | null | undefined, origin: string): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, origin);
    if (url.origin !== origin) return null;
    const p = url.pathname.replace(/\/+$/, '') || '/';
    if (p === '/admin' || p === '/eb' || p === '/account' || p === '/pass' || p === '/scanner') {
      return p;
    }
    return null;
  } catch {
    return null;
  }
}
