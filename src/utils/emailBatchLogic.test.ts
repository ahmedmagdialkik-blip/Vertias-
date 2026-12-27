import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_EMAIL_GROUP_DEFINITIONS,
  buildGmailBccBatches,
  buildGmailBccComposeUrl,
  buildGroupBucket,
  getAuthorizedEmailGroups,
  isValidEmailAddress,
  mergeSelectedEmailGroups,
  renderSharedEmailTemplate,
  type EmailGroupDefinition,
  type GroupBucketResult
} from './emailBatchLogic';

const superAdmin = {
  id: 'sa-1',
  role: 'admin',
  department: 'IT',
  active: true,
  permissions: { 'platform.super_admin': true }
};

const hrExec = {
  id: 'hre-1',
  role: 'head',
  department: 'Human Resources',
  active: true,
  permissions: { hr_full_access: true }
};

const hrHead = {
  id: 'hr-1',
  role: 'head',
  department: 'HR',
  active: true,
  permissions: {}
};

const securityHeadWithEmail = {
  id: 'sec-1',
  role: 'head',
  department: 'Security',
  active: true,
  permissions: { email_manage: true }
};

const designHeadWithEmail = {
  id: 'des-1',
  role: 'head',
  department: 'Design',
  active: true,
  permissions: { email_manage: true }
};

const sampleApplications = [
  { id: 'a1', full_name: 'Nour Haddad', email: 'nour@example.edu', track: 'Security', status: 'accepted' },
  { id: 'a2', full_name: 'Nour Dup', email: ' NOUR@example.edu ', track: 'Volunteers', status: 'accepted' },
  { id: 'a3', full_name: 'Bad Email', email: 'not-an-email', track: 'Security', status: 'accepted' },
  { id: 'a4', full_name: 'Omar Ali', email: 'omar@example.edu', track: 'Press', status: 'accepted' },
  { id: 'a5', full_name: 'Lina Wait', email: 'lina@example.edu', track: 'Volunteers', status: 'waitlisted' },
  { id: 'a6', full_name: 'Rami Declined', email: 'rami@example.edu', track: 'Security', status: 'rejected' },
  { id: 'a7', full_name: 'Sami Pending', email: 'sami@example.edu', track: 'Press', status: 'pending' }
];

const sampleDelegates = [
  { id: 'd1', full_name: 'Maya Delegate', email: 'maya@school.edu', status: 'accepted' },
  { id: 'd2', full_name: 'Maya Dup', email: 'maya@school.edu', status: 'accepted' },
  { id: 'd3', full_name: 'Tariq Declined', email: 'tariq@school.edu', status: 'rejected' },
  { id: 'd4', full_name: 'Empty Del', email: '', status: 'accepted' }
];

const sampleProfiles = [
  { id: 'p1', full_name: 'Ali Sec', email: 'ali@veritas.org', department: 'Security', role: 'head', active: true },
  { id: 'p2', full_name: 'Dana Press', email: 'dana@veritas.org', department: 'Press', role: 'head', active: true },
  { id: 'p3', full_name: 'Inactive User', email: 'old@veritas.org', department: 'Security', role: 'member', active: false }
];

function defById(id: string): EmailGroupDefinition {
  const found = ALL_EMAIL_GROUP_DEFINITIONS.find(d => d.id === id);
  assert.ok(found, `Missing group definition: ${id}`);
  return found;
}

test('email validation accepts standard addresses and rejects empty/malformed inputs', () => {
  assert.equal(isValidEmailAddress('student@veritasmun.org'), true);
  assert.equal(isValidEmailAddress('  USER@Example.EDU '), true);
  assert.equal(isValidEmailAddress(''), false);
  assert.equal(isValidEmailAddress('missing-at.com'), false);
  assert.equal(isValidEmailAddress('bad @domain.com'), false);
  assert.equal(isValidEmailAddress(`${'a'.repeat(250)}@x.com`), false);
});

test('getAuthorizedEmailGroups enforces strict role and department boundaries', () => {
  const adminIds = getAuthorizedEmailGroups(superAdmin).map(g => g.id);
  assert.ok(adminIds.includes('accepted_staff'));
  assert.ok(adminIds.includes('accepted_delegates'));
  assert.ok(adminIds.includes('active_team'));
  assert.ok(adminIds.includes('department_team'));

  const hrExecIds = getAuthorizedEmailGroups(hrExec).map(g => g.id);
  assert.ok(hrExecIds.includes('accepted_delegates'));
  assert.ok(hrExecIds.includes('accepted_staff'));

  const hrHeadIds = getAuthorizedEmailGroups(hrHead).map(g => g.id);
  assert.ok(hrHeadIds.includes('accepted_staff'));
  assert.equal(hrHeadIds.includes('accepted_delegates'), false);

  const secIds = getAuthorizedEmailGroups(securityHeadWithEmail).map(g => g.id);
  assert.deepEqual(secIds, ['accepted_security', 'department_team']);

  const designIds = getAuthorizedEmailGroups(designHeadWithEmail).map(g => g.id);
  assert.deepEqual(designIds, ['department_team']);

  assert.deepEqual(getAuthorizedEmailGroups({ ...superAdmin, active: false }), []);
});

test('group filtering enforces statuses, excludes invalid/inactive rows, and deduplicates across overlapping groups', () => {
  const sources = {
    applications: sampleApplications,
    delegateApplications: sampleDelegates,
    profiles: sampleProfiles
  };

  const acceptedStaff = buildGroupBucket(defById('accepted_staff'), sources);
  assert.equal(acceptedStaff.totalMatchingRows, 4);
  assert.equal(acceptedStaff.duplicateEmailCount, 1);
  assert.equal(acceptedStaff.invalidEmailCount, 1);
  assert.deepEqual(acceptedStaff.recipients.map(r => r.email), ['nour@example.edu', 'omar@example.edu']);

  const acceptedSecurity = buildGroupBucket(defById('accepted_security'), sources);
  assert.deepEqual(acceptedSecurity.recipients.map(r => r.email), ['nour@example.edu']);

  const acceptedDelegates = buildGroupBucket(defById('accepted_delegates'), sources);
  assert.equal(acceptedDelegates.invalidEmailCount, 1);
  assert.equal(acceptedDelegates.duplicateEmailCount, 1);
  assert.deepEqual(acceptedDelegates.recipients.map(r => r.email), ['maya@school.edu']);

  const deptTeam = buildGroupBucket(defById('department_team'), sources, 'Security');
  assert.deepEqual(deptTeam.recipients.map(r => r.email), ['ali@veritas.org']);

  const map = new Map<EmailGroupDefinition['id'], GroupBucketResult>([
    ['accepted_staff', acceptedStaff],
    ['accepted_security', acceptedSecurity],
    ['accepted_delegates', acceptedDelegates]
  ]);
  const merged = mergeSelectedEmailGroups(['accepted_staff', 'accepted_security', 'accepted_delegates'], map);
  assert.deepEqual(
    merged.recipients.map(r => r.email),
    ['nour@example.edu', 'omar@example.edu', 'maya@school.edu']
  );
  // nour@example.edu counted once in accepted_staff and deduplicated when merging accepted_security
  assert.ok(merged.duplicateEmailCount >= 1);
});

test('buildGmailBccComposeUrl places recipients in BCC with empty To and preserves line breaks', () => {
  const body = 'Dear Applicant,\n\nLine 2 & symbols + check.\n\nWarm regards,\nVeritas MUN';
  const url = buildGmailBccComposeUrl({
    bccEmails: ['a@example.edu', 'A@example.edu', 'invalid', 'b@example.edu'],
    subject: 'Veritas MUN — Accepted',
    bodyText: body
  });
  const parsed = new URL(url);
  assert.equal(parsed.hostname, 'mail.google.com');
  assert.equal(parsed.searchParams.get('view'), 'cm');
  assert.equal(parsed.searchParams.get('fs'), '1');
  assert.equal(parsed.searchParams.get('to'), null);
  assert.equal(parsed.searchParams.get('bcc'), 'a@example.edu,b@example.edu');
  assert.equal(parsed.searchParams.get('su'), 'Veritas MUN — Accepted');
  assert.equal(parsed.searchParams.get('body'), body);

  assert.throws(() =>
    buildGmailBccComposeUrl({ bccEmails: ['bad'], subject: 'Hi', bodyText: 'Hello' })
  );
});

test('buildGmailBccBatches splits large recipient lists without dropping any eligible address', () => {
  const manyEmails = Array.from({ length: 120 }, (_, i) => `delegate${String(i + 1).padStart(3, '0')}@school.example.edu`);
  const batches = buildGmailBccBatches({
    emails: manyEmails,
    subject: 'Veritas MUN — Conference Update',
    bodyText: 'Dear Delegate,\n\nPlease review your conference packet.',
    maxUrlLength: 1850,
    maxRecipientsPerBatch: 80
  });
  assert.ok(batches.length >= 2);
  const flattened = batches.flatMap(b => b.emails);
  assert.equal(flattened.length, 120);
  assert.equal(new Set(flattened).size, 120);
  for (const batch of batches) {
    assert.equal(batch.exceedsUrlLimit, false);
    assert.ok(batch.urlLength <= 1850);
    assert.equal(new URL(batch.gmailUrl).searchParams.get('to'), null);
  }
});

test('buildGmailBccBatches handles empty list and flags oversized single-recipient body safely', () => {
  assert.deepEqual(
    buildGmailBccBatches({ emails: [], subject: 'Hi', bodyText: 'Body' }),
    []
  );

  const oversized = buildGmailBccBatches({
    emails: ['one@example.edu'],
    subject: 'Long Notice',
    bodyText: 'A'.repeat(2500),
    maxUrlLength: 1850
  });
  assert.equal(oversized.length, 1);
  assert.equal(oversized[0].exceedsUrlLimit, true);
  assert.deepEqual(oversized[0].emails, ['one@example.edu']);
});

test('renderSharedEmailTemplate personalizes single recipient and uses safe fallback for BCC batches', () => {
  const tpl = 'Dear {{name}},\nWelcome to {{group}} at {{conference}}.';
  assert.equal(
    renderSharedEmailTemplate(tpl, {
      recipientCount: 1,
      singleRecipientName: 'Nour Haddad',
      groupLabel: 'Accepted Security Applicants',
      fallbackName: 'Applicant'
    }),
    'Dear Nour Haddad,\nWelcome to Accepted Security Applicants at Veritas MUN.'
  );
  assert.equal(
    renderSharedEmailTemplate(tpl, {
      recipientCount: 12,
      singleRecipientName: 'Nour Haddad',
      groupLabel: 'Accepted Staff Applicants',
      fallbackName: 'Applicant'
    }),
    'Dear Applicant,\nWelcome to Accepted Staff Applicants at Veritas MUN.'
  );
});
