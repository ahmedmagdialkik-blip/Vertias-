import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGmailComposeUrl,
  canIssueApplicantInvite,
  extractInviteTokenFromUrl,
  filterQrPasses,
  getAuthorizedManagementTabs,
  inferInviteRoleAndRank,
  interpolateEmailTemplate,
  isHrFullAccessProfile,
  isQrScannerAuthorizedProfile,
  normalizeQrTokenInput,
  summarizeQrAttendance,
  validateApplicationOverrideReason,
  wouldCreateHierarchyCycle
} from './managementLogic';

test('getAuthorizedManagementTabs enforces strict portal role and department isolation', () => {
  const adminTabs = getAuthorizedManagementTabs(
    { id: 'u1', role: 'admin', department: 'IT', active: true },
    { supportAuthorized: true }
  );
  assert.ok(adminTabs.some(t => t.id === 'overview'));
  assert.ok(adminTabs.some(t => t.id === 'qr_scanner'));
  assert.ok(adminTabs.some(t => t.id === 'support_access'));
  assert.ok(adminTabs.some(t => t.id === 'email_center'));
  assert.ok(adminTabs.some(t => t.id === 'signup_emails'));

  // Non-support admin does not see support_access
  const regularAdminTabs = getAuthorizedManagementTabs(
    { id: 'u2', role: 'admin', department: 'Secretaries', active: true },
    { supportAuthorized: false }
  );
  assert.equal(regularAdminTabs.some(t => t.id === 'support_access'), false);

  // Media / Press Head sees Press applications and pass — NOT QR scanner or removed operations tab
  const mediaHeadTabs = getAuthorizedManagementTabs({
    id: 'u3',
    role: 'head',
    department: 'Media',
    active: true
  });
  assert.equal(isQrScannerAuthorizedProfile({ id: 'u3', role: 'head', department: 'Media', active: true }), false);
  assert.equal(mediaHeadTabs.some(t => t.id === 'qr_scanner'), false);
  assert.equal(mediaHeadTabs.some(t => t.id === 'applications'), true);
  assert.equal(mediaHeadTabs.some(t => t.id === 'my_pass'), true);
  assert.equal(mediaHeadTabs.some(t => t.id === 'signup_emails'), false);

  // Non-recruiting department head (Design) does NOT see QR scanner or applications
  const designHeadTabs = getAuthorizedManagementTabs({
    id: 'u3b',
    role: 'head',
    department: 'Design',
    active: true
  });
  assert.equal(designHeadTabs.some(t => t.id === 'qr_scanner'), false);
  assert.equal(designHeadTabs.some(t => t.id === 'applications'), false);

  // Security Head DOES see applications and QR scanner
  const secHeadTabs = getAuthorizedManagementTabs({
    id: 'u4',
    role: 'head',
    department: 'Security',
    active: true
  });
  assert.equal(secHeadTabs.some(t => t.id === 'applications'), true);
  assert.equal(secHeadTabs.some(t => t.id === 'qr_scanner'), true);

  // An ordinary HR Head gets HR-specific tools, not the HR Executive tier.
  const hrHead = {
    id: 'u5',
    role: 'head',
    department: 'HR',
    active: true
  };
  const hrHeadTabs = getAuthorizedManagementTabs(hrHead);
  assert.equal(hrHeadTabs.some(t => t.id === 'hr_invites'), true);
  assert.equal(hrHeadTabs.some(t => t.id === 'email_center'), true);
  assert.equal(hrHeadTabs.some(t => t.id === 'applications'), false);
  assert.equal(hrHeadTabs.some(t => t.id === 'accounts'), false);

  // HR Executive gets the operational feature set while remaining a Head, not an Admin.
  const hrExecutive = {
    id: 'u7',
    role: 'head',
    department: 'Human Resources',
    position: 'Co-Head',
    active: true,
    permissions: { hr_full_access: true }
  };
  const hrExecutiveTabs = getAuthorizedManagementTabs(hrExecutive);
  assert.equal(isHrFullAccessProfile(hrExecutive), true);
  for (const tabId of [
    'overview', 'applications', 'delegate_applications', 'applications_management', 'hr_invites',
    'email_center', 'announcements', 'qr_attendance', 'qr_scanner',
    'my_pass', 'departments', 'roster', 'signup_emails',
    'committees_management', 'conference_cms', 'team_cards'
  ]) {
    assert.equal(hrExecutiveTabs.some(t => t.id === tabId), true, `HR Executive should see ${tabId}`);
  }
  for (const tabId of ['accounts', 'support_access', 'audit_log']) {
    assert.equal(hrExecutiveTabs.some(t => t.id === tabId), false, `HR Executive must not see ${tabId}`);
  }
  assert.equal(isQrScannerAuthorizedProfile(hrExecutive), true);
  assert.equal(isHrFullAccessProfile({ ...hrExecutive, active: false }), false);
  assert.equal(hrExecutive.role, 'head');

  // DCC Heads and Co-Heads receive conference-content management, not global staff administration.
  const dccHeadTabs = getAuthorizedManagementTabs({
    id: 'u9',
    role: 'head',
    department: 'DCC',
    position: 'Head',
    active: true
  });
  for (const tabId of ['committees_management', 'conference_cms', 'team_cards', 'my_pass']) {
    assert.equal(dccHeadTabs.some(t => t.id === tabId), true, `DCC should see ${tabId}`);
  }
  for (const tabId of ['applications', 'delegate_applications', 'applications_management', 'accounts', 'support_access', 'audit_log', 'announcements', 'hr_invites']) {
    assert.equal(dccHeadTabs.some(t => t.id === tabId), false, `DCC must not see ${tabId}`);
  }

  // IT Heads also receive the global Applications navigation that their backend reviewer role supports.
  const itHeadTabs = getAuthorizedManagementTabs({
    id: 'u8',
    role: 'head',
    department: 'IT',
    position: 'Head',
    active: true
  });
  assert.equal(itHeadTabs.some(t => t.id === 'applications'), true);

  // Regular staff member sees only my_pass (no removed operations tab)
  const memberTabs = getAuthorizedManagementTabs({
    id: 'u10',
    role: 'member',
    department: 'Logistics',
    active: true
  });
  assert.deepEqual(memberTabs.map(t => t.id), ['my_pass']);

  // Confirm Tasks, Shifts & Ops ('operations') is absent across every role
  for (const tabList of [adminTabs, regularAdminTabs, mediaHeadTabs, designHeadTabs, secHeadTabs, hrHeadTabs, hrExecutiveTabs, dccHeadTabs, itHeadTabs, memberTabs]) {
    assert.equal(tabList.some(t => (t.id as string) === 'operations'), false);
  }

  // Inactive user sees nothing
  assert.equal(getAuthorizedManagementTabs({ id: 'u6', role: 'admin', active: false }).length, 0);
});

test('invite helpers extract hash/query tokens, infer roles cleanly, and gate on accepted status', () => {
  assert.equal(extractInviteTokenFromUrl('', '#token=vm_inv_abc123'), 'vm_inv_abc123');
  assert.equal(extractInviteTokenFromUrl('?token=vm_eb_xyz', ''), 'vm_eb_xyz');

  assert.deepEqual(inferInviteRoleAndRank('head', 'Co-Head of Security'), {
    role: 'head',
    ebRank: 'co_head'
  });
  assert.deepEqual(inferInviteRoleAndRank('member', 'Volunteer'), {
    role: 'member',
    ebRank: 'member'
  });

  assert.equal(canIssueApplicantInvite({ status: 'pending', email: 'a@b.com' }).ok, false);
  assert.equal(canIssueApplicantInvite({ status: 'accepted', email: 'a@b.com' }).ok, true);
});

test('email interpolation and Gmail compose URL preserve clean parameters', () => {
  const rendered = interpolateEmailTemplate('Hello {{full_name}}, welcome to {{department}}.', {
    full_name: 'Nour Haddad',
    department: 'Volunteers'
  });
  assert.equal(rendered, 'Hello Nour Haddad, welcome to Volunteers.');

  const gmailUrl = buildGmailComposeUrl({
    to: 'nour@example.edu',
    subject: 'Veritas MUN Decision',
    body: rendered
  });
  const parsed = new URL(gmailUrl);
  assert.equal(parsed.hostname, 'mail.google.com');
  assert.equal(parsed.searchParams.get('to'), 'nour@example.edu');
  assert.equal(parsed.searchParams.get('su'), 'Veritas MUN Decision');
  assert.equal(parsed.searchParams.get('body'), rendered);
});

test('QR attendance helpers normalize URLs/tokens, compute counts, and filter state accurately', () => {
  assert.equal(normalizeQrTokenInput('https://veritas.edu/pass?token=vmqr-abc123'), 'VMQR-ABC123');
  assert.equal(normalizeQrTokenInput('  vmqr-xyz999 '), 'VMQR-XYZ999');

  const samplePasses = [
    {
      id: 'p1',
      holder_type: 'staff',
      full_name: 'Omar Ali',
      department: 'Security',
      pass_code: 'VM-11111111',
      active: true,
      checked_in_at: '2026-11-25T08:00:00Z',
      checked_out_at: null
    },
    {
      id: 'p2',
      holder_type: 'applicant',
      full_name: 'Lina Tariq',
      department: 'Volunteers',
      pass_code: 'VM-22222222',
      active: true,
      checked_in_at: '2026-11-25T08:10:00Z',
      checked_out_at: '2026-11-25T16:00:00Z'
    },
    {
      id: 'p3',
      holder_type: 'staff',
      full_name: 'Rami Saleh',
      department: 'IT',
      pass_code: 'VM-33333333',
      active: false,
      checked_in_at: null,
      checked_out_at: null
    }
  ];

  const stats = summarizeQrAttendance(samplePasses);
  assert.deepEqual(stats, {
    totalPasses: 3,
    activePasses: 2,
    checkedIn: 2,
    checkedOut: 1,
    currentlyInside: 1
  });

  assert.equal(filterQrPasses(samplePasses, { state: 'inside' }).length, 1);
  assert.equal(filterQrPasses(samplePasses, { department: 'Volunteers' }).length, 1);
  assert.equal(filterQrPasses(samplePasses, { query: 'VM-22222222' }).length, 1);
});

test('hierarchy cycle detector and locked-decision override validator catch invalid changes', () => {
  const nodes = [
    { id: 'root', parent_position_id: null },
    { id: 'head', parent_position_id: 'root' },
    { id: 'lead', parent_position_id: 'head' }
  ];
  assert.equal(wouldCreateHierarchyCycle(nodes, 'root', 'lead'), true);
  assert.equal(wouldCreateHierarchyCycle(nodes, 'lead', 'lead'), true);
  assert.equal(wouldCreateHierarchyCycle(nodes, 'lead', 'root'), false);

  assert.ok(validateApplicationOverrideReason(true, 'accepted', 'rejected', 'no'));
  assert.equal(validateApplicationOverrideReason(true, 'accepted', 'rejected', 'Applicant withdrew availability'), null);
  assert.equal(validateApplicationOverrideReason(false, 'pending', 'accepted', ''), null);
});
