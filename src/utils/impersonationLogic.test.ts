import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImpersonationHandoffLaunchUrl,
  buildImpersonationHandoffUrl,
  createInMemoryAuthStorage,
  evaluateImpersonationEligibility,
  extractHandoffCodeFromHash,
  isInternalPortalSpaPath,
  isPlatformSuperAdminProfile,
  isTrustedHandoffMessage,
  isUsablePopupWindow,
  isValidHandoffCode,
  resolveImpersonationRedirectPath
} from './impersonationLogic';

const superAdmin = {
  id: 'sa-1',
  email: 'super@veritasmun.org',
  full_name: 'Super Admin',
  role: 'admin',
  active: true,
  permissions: { 'platform.super_admin': true }
};

const regularAdmin = {
  id: 'ad-1',
  email: 'admin@veritasmun.org',
  full_name: 'Regular Admin',
  role: 'admin',
  active: true,
  permissions: {}
};

const deptHead = {
  id: 'hd-1',
  email: 'head@veritasmun.org',
  full_name: 'Security Head',
  role: 'head',
  department: 'Security',
  active: true
};

const staffMember = {
  id: 'mb-1',
  email: 'staff@veritasmun.org',
  full_name: 'Staff Member',
  role: 'member',
  department: 'Logistics',
  active: true
};

test('isPlatformSuperAdminProfile enforces active admin with explicit platform.super_admin flag', () => {
  assert.equal(isPlatformSuperAdminProfile(superAdmin), true);
  assert.equal(isPlatformSuperAdminProfile({ ...superAdmin, active: false }), false);
  assert.equal(isPlatformSuperAdminProfile({ ...superAdmin, role: 'head' }), false);
  assert.equal(isPlatformSuperAdminProfile(regularAdmin), false);
  assert.equal(isPlatformSuperAdminProfile(deptHead), false);
  assert.equal(isPlatformSuperAdminProfile(null), false);
});

test('evaluateImpersonationEligibility rejects unauthorized callers, self, suspended, and malformed accounts', () => {
  assert.equal(evaluateImpersonationEligibility(superAdmin, deptHead).eligible, true);
  assert.equal(evaluateImpersonationEligibility(superAdmin, staffMember).eligible, true);
  assert.equal(evaluateImpersonationEligibility(superAdmin, regularAdmin).eligible, true);

  assert.equal(evaluateImpersonationEligibility(regularAdmin, staffMember).eligible, false);
  assert.equal(evaluateImpersonationEligibility(deptHead, staffMember).eligible, false);
  assert.equal(evaluateImpersonationEligibility(superAdmin, superAdmin).eligible, false);
  assert.equal(evaluateImpersonationEligibility(superAdmin, { ...deptHead, active: false }).eligible, false);
  assert.equal(evaluateImpersonationEligibility(superAdmin, { ...staffMember, email: 'invalid' }).eligible, false);
  assert.equal(evaluateImpersonationEligibility(superAdmin, { ...staffMember, role: 'guest' }).eligible, false);
});

test('resolveImpersonationRedirectPath maps roles to their genuine dashboards', () => {
  assert.equal(resolveImpersonationRedirectPath('admin'), '/admin');
  assert.equal(resolveImpersonationRedirectPath('head'), '/admin');
  assert.equal(resolveImpersonationRedirectPath('member'), '/account');
  assert.equal(resolveImpersonationRedirectPath(null), '/account');
});

test('handoff code and postMessage origin/source validation reject spoofed inputs', () => {
  const validHex = 'a'.repeat(64);
  assert.equal(isValidHandoffCode(validHex), true);
  assert.equal(isValidHandoffCode('short'), false);
  assert.equal(isValidHandoffCode('z'.repeat(64)), false);
  assert.equal(isValidHandoffCode(null), false);

  const childWin = { id: 'child' };
  const otherWin = { id: 'other' };
  assert.equal(isTrustedHandoffMessage('https://veritas.edu', 'https://veritas.edu', childWin, childWin), true);
  assert.equal(isTrustedHandoffMessage('https://evil.com', 'https://veritas.edu', childWin, childWin), false);
  assert.equal(isTrustedHandoffMessage('https://veritas.edu', 'https://veritas.edu', otherWin, childWin), false);
  assert.equal(isTrustedHandoffMessage('https://veritas.edu', 'https://veritas.edu', null, null), false);
});

test('in-memory auth storage keeps independent isolated state per tab instance', () => {
  const tabA = createInMemoryAuthStorage();
  const tabB = createInMemoryAuthStorage();

  tabA.setItem('sb-auth-token', 'token-for-target');
  assert.equal(tabA.getItem('sb-auth-token'), 'token-for-target');
  assert.equal(tabB.getItem('sb-auth-token'), null);

  tabA.removeItem('sb-auth-token');
  assert.equal(tabA.getItem('sb-auth-token'), null);
  assert.equal(tabA.size(), 0);
});

test('isInternalPortalSpaPath accepts same-origin portal routes and rejects external URLs', () => {
  const origin = 'https://veritasmun.org';
  assert.equal(isInternalPortalSpaPath('/admin', origin), '/admin');
  assert.equal(isInternalPortalSpaPath('https://veritasmun.org/pass/', origin), '/pass');
  assert.equal(isInternalPortalSpaPath('/scanner', origin), '/scanner');
  assert.equal(isInternalPortalSpaPath('/account', origin), '/account');
  assert.equal(isInternalPortalSpaPath('https://evil.example/admin', origin), null);
  assert.equal(isInternalPortalSpaPath('/', origin), null);
});

test('buildImpersonationHandoffUrl produces clean same-origin /impersonate URL without query or hash', () => {
  const url = buildImpersonationHandoffUrl('https://veritasmun.org');
  assert.equal(url, 'https://veritasmun.org/impersonate');
  assert.equal(url.includes('?'), false);
  assert.equal(url.includes('#'), false);
});

test('isUsablePopupWindow rejects null, undefined, and closed window references', () => {
  assert.equal(isUsablePopupWindow(null), false);
  assert.equal(isUsablePopupWindow(undefined), false);
  assert.equal(isUsablePopupWindow({ closed: true }), false);
  assert.equal(isUsablePopupWindow({ closed: false }), true);
  assert.equal(isUsablePopupWindow({}), true);
});

test('hash-fragment handoff URL encodes only validated 64-hex single-use code with no query string', () => {
  const validCode = 'b'.repeat(64);
  const launchUrl = buildImpersonationHandoffLaunchUrl('https://veritasmun.org', validCode);
  assert.equal(launchUrl, `https://veritasmun.org/impersonate#handoff=${validCode}`);
  assert.equal(launchUrl.includes('?'), false);
  assert.equal(extractHandoffCodeFromHash(`#handoff=${validCode}`), validCode);
  assert.equal(extractHandoffCodeFromHash(`handoff=${validCode.toUpperCase()}`), validCode);
  assert.equal(extractHandoffCodeFromHash('#handoff=short'), null);
  assert.equal(extractHandoffCodeFromHash('#access_token=secret'), null);
  assert.equal(extractHandoffCodeFromHash(''), null);
  assert.throws(() => buildImpersonationHandoffLaunchUrl('https://veritasmun.org', 'invalid-code'));
});
