// Pure logic for Veritas MUN Email Center:
// - Role-scoped recipient groups using real database records
// - Strict status filtering, email validation, and cross-group deduplication
// - Gmail BCC compose URL generation with empty "To" field and automatic URL/BCC batching
// Reference architecture: LISMUN EmailsDashboardView + shared/emailBatches.ts (never auto-sends).

import {
  isHrAuthorizedProfile,
  isHrFullAccessProfile,
  type ManagementProfileLike
} from './managementLogic';

export const DEFAULT_MAX_GMAIL_URL_LENGTH = 1850;
export const DEFAULT_MAX_BCC_PER_BATCH = 80;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const DEFAULT_SHARED_SUBJECT = 'Veritas MUN — Official Update';

export const DEFAULT_SHARED_BODY = [
  'Dear {{name}},',
  '',
  'Thank you for being part of Veritas Model United Nations.',
  '',
  'We are writing to share an important update regarding your involvement with the conference.',
  '',
  'If you have any questions, please reply directly to this email and our Secretariat will be glad to assist you.',
  '',
  'Warm regards,',
  'Veritas MUN Secretariat'
].join('\n');

export type EmailRecipientGroupId =
  | 'accepted_staff'
  | 'waitlisted_staff'
  | 'rejected_staff'
  | 'pending_staff'
  | 'accepted_security'
  | 'accepted_volunteers'
  | 'accepted_press'
  | 'accepted_delegates'
  | 'waitlisted_delegates'
  | 'rejected_delegates'
  | 'pending_delegates'
  | 'active_team'
  | 'department_team';

export type EmailRecipientSource = 'applications' | 'delegate_applications' | 'profiles';

export interface EmailGroupDefinition {
  id: EmailRecipientGroupId;
  label: string;
  description: string;
  source: EmailRecipientSource;
  statusFilter?: 'accepted' | 'waitlisted' | 'rejected' | 'pending';
  trackFilter?: 'Security' | 'Volunteers' | 'Press';
  scopeToActorDepartment?: boolean;
  audienceFallbackName: string;
  tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'accent';
}

export interface EmailRecipientRecord {
  id: string;
  name: string;
  email: string;
  source: EmailRecipientSource;
  groupId: EmailRecipientGroupId;
  groupLabel: string;
  track?: string | null;
  department?: string | null;
  status: string;
}

export interface RawApplicationRow {
  id: string;
  full_name?: string | null;
  email?: string | null;
  track?: string | null;
  status?: string | null;
}

export interface RawDelegateApplicationRow {
  id: string;
  full_name?: string | null;
  email?: string | null;
  status?: string | null;
}

export interface RawProfileRow {
  id: string;
  full_name?: string | null;
  email?: string | null;
  department?: string | null;
  role?: string | null;
  active?: boolean | null;
}

export interface GroupBucketResult {
  definition: EmailGroupDefinition;
  recipients: EmailRecipientRecord[];
  duplicateEmailCount: number;
  invalidEmailCount: number;
  totalMatchingRows: number;
}

export interface MergedRecipientsResult {
  recipients: EmailRecipientRecord[];
  duplicateEmailCount: number;
  invalidEmailCount: number;
  totalRawCount: number;
}

export interface GmailComposeBatch {
  batchIndex: number;
  totalBatches: number;
  emails: string[];
  recipientCount: number;
  gmailUrl: string;
  urlLength: number;
  exceedsUrlLimit: boolean;
}

export const ALL_EMAIL_GROUP_DEFINITIONS: readonly EmailGroupDefinition[] = [
  {
    id: 'accepted_staff',
    label: 'Accepted Staff Applicants',
    description: 'Security, Volunteers & Press applicants with status Accepted.',
    source: 'applications',
    statusFilter: 'accepted',
    audienceFallbackName: 'Applicant',
    tone: 'success'
  },
  {
    id: 'accepted_security',
    label: 'Accepted Security Applicants',
    description: 'Security track applicants with status Accepted.',
    source: 'applications',
    statusFilter: 'accepted',
    trackFilter: 'Security',
    audienceFallbackName: 'Applicant',
    tone: 'success'
  },
  {
    id: 'accepted_volunteers',
    label: 'Accepted Volunteer Applicants',
    description: 'Volunteers track applicants with status Accepted.',
    source: 'applications',
    statusFilter: 'accepted',
    trackFilter: 'Volunteers',
    audienceFallbackName: 'Applicant',
    tone: 'success'
  },
  {
    id: 'accepted_press',
    label: 'Accepted Press Applicants',
    description: 'Press / Media track applicants with status Accepted.',
    source: 'applications',
    statusFilter: 'accepted',
    trackFilter: 'Press',
    audienceFallbackName: 'Applicant',
    tone: 'success'
  },
  {
    id: 'waitlisted_staff',
    label: 'Waitlisted Staff Applicants',
    description: 'Staff applicants currently on the waitlist.',
    source: 'applications',
    statusFilter: 'waitlisted',
    audienceFallbackName: 'Applicant',
    tone: 'info'
  },
  {
    id: 'rejected_staff',
    label: 'Declined Staff Applicants',
    description: 'Staff applicants with status Declined / Rejected.',
    source: 'applications',
    statusFilter: 'rejected',
    audienceFallbackName: 'Applicant',
    tone: 'danger'
  },
  {
    id: 'pending_staff',
    label: 'Pending Staff Applicants',
    description: 'Staff applicants still awaiting a decision.',
    source: 'applications',
    statusFilter: 'pending',
    audienceFallbackName: 'Applicant',
    tone: 'warning'
  },
  {
    id: 'accepted_delegates',
    label: 'Accepted Delegates',
    description: 'Delegate applicants with status Accepted.',
    source: 'delegate_applications',
    statusFilter: 'accepted',
    audienceFallbackName: 'Delegate',
    tone: 'success'
  },
  {
    id: 'waitlisted_delegates',
    label: 'Waitlisted Delegates',
    description: 'Delegate applicants currently on the waitlist.',
    source: 'delegate_applications',
    statusFilter: 'waitlisted',
    audienceFallbackName: 'Delegate',
    tone: 'info'
  },
  {
    id: 'rejected_delegates',
    label: 'Declined Delegates',
    description: 'Delegate applicants with status Declined / Rejected.',
    source: 'delegate_applications',
    statusFilter: 'rejected',
    audienceFallbackName: 'Delegate',
    tone: 'danger'
  },
  {
    id: 'pending_delegates',
    label: 'Pending Delegates',
    description: 'Delegate applicants still awaiting a decision.',
    source: 'delegate_applications',
    statusFilter: 'pending',
    audienceFallbackName: 'Delegate',
    tone: 'warning'
  },
  {
    id: 'active_team',
    label: 'Active Team Members',
    description: 'All active Veritas MUN portal accounts.',
    source: 'profiles',
    audienceFallbackName: 'Team Member',
    tone: 'accent'
  },
  {
    id: 'department_team',
    label: 'My Department Team',
    description: 'Active team members in your assigned department.',
    source: 'profiles',
    scopeToActorDepartment: true,
    audienceFallbackName: 'Team Member',
    tone: 'neutral'
  }
];

export function isValidEmailAddress(email: string | null | undefined): boolean {
  const normalized = String(email ?? '').trim().toLowerCase();
  if (!normalized || normalized.length > 254) return false;
  return EMAIL_PATTERN.test(normalized);
}

export function resolveActorTrackScope(
  profile: ManagementProfileLike | null | undefined
): 'Security' | 'Volunteers' | 'Press' | null {
  const dept = String(profile?.department || '');
  if (/security/i.test(dept)) return 'Security';
  if (/volunteer/i.test(dept)) return 'Volunteers';
  if (/press|media/i.test(dept)) return 'Press';
  return null;
}

/**
 * Returns ONLY the recipient groups the signed-in user is authorized to email.
 * - Admin / Super Admin / HR Executive: full access to all groups.
 * - Ordinary HR Head: staff applicant groups + active team (no delegate apps).
 * - Department user with email_manage permission: strictly their own track / department.
 * - Inactive user: no groups.
 */
export function getAuthorizedEmailGroups(
  profile: ManagementProfileLike | null | undefined
): EmailGroupDefinition[] {
  if (!profile || profile.active !== true) return [];

  const isAdmin = profile.role === 'admin';
  const isHrExec = isHrFullAccessProfile(profile);
  const isHr = isHrAuthorizedProfile(profile);
  const hasActorDept = Boolean((profile.department || '').trim());

  if (isAdmin || isHrExec) {
    return ALL_EMAIL_GROUP_DEFINITIONS.filter(g => {
      if (g.scopeToActorDepartment) return hasActorDept;
      return true;
    });
  }

  if (isHr) {
    return ALL_EMAIL_GROUP_DEFINITIONS.filter(g => {
      if (g.source === 'delegate_applications') return false;
      if (g.scopeToActorDepartment) return hasActorDept;
      return true;
    });
  }

  // Non-HR department user granted email_manage permission: strictly scope to their own track/dept
  const trackScope = resolveActorTrackScope(profile);
  if (trackScope) {
    return ALL_EMAIL_GROUP_DEFINITIONS.filter(g => {
      if (g.id === 'department_team') return hasActorDept;
      if (g.source === 'applications' && g.trackFilter === trackScope) return true;
      return false;
    });
  }

  if (hasActorDept) {
    return ALL_EMAIL_GROUP_DEFINITIONS.filter(g => g.id === 'department_team');
  }

  return [];
}

export function buildGroupBucket(
  definition: EmailGroupDefinition,
  sources: {
    applications: readonly RawApplicationRow[];
    delegateApplications: readonly RawDelegateApplicationRow[];
    profiles: readonly RawProfileRow[];
  },
  actorDepartment?: string | null
): GroupBucketResult {
  const recipients: EmailRecipientRecord[] = [];
  const seen = new Set<string>();
  let invalidEmailCount = 0;
  let duplicateEmailCount = 0;
  let totalMatchingRows = 0;

  if (definition.source === 'applications') {
    for (const row of sources.applications) {
      const status = String(row.status ?? '').trim().toLowerCase();
      if (definition.statusFilter && status !== definition.statusFilter) continue;
      if (definition.trackFilter && String(row.track ?? '').trim() !== definition.trackFilter) {
        continue;
      }
      totalMatchingRows += 1;
      const email = String(row.email ?? '').trim().toLowerCase();
      if (!isValidEmailAddress(email)) {
        invalidEmailCount += 1;
        continue;
      }
      if (seen.has(email)) {
        duplicateEmailCount += 1;
        continue;
      }
      seen.add(email);
      recipients.push({
        id: `app:${row.id}`,
        name: String(row.full_name ?? '').trim() || 'Applicant',
        email,
        source: 'applications',
        groupId: definition.id,
        groupLabel: definition.label,
        track: row.track ?? null,
        status
      });
    }
  } else if (definition.source === 'delegate_applications') {
    for (const row of sources.delegateApplications) {
      const status = String(row.status ?? '').trim().toLowerCase();
      if (definition.statusFilter && status !== definition.statusFilter) continue;
      totalMatchingRows += 1;
      const email = String(row.email ?? '').trim().toLowerCase();
      if (!isValidEmailAddress(email)) {
        invalidEmailCount += 1;
        continue;
      }
      if (seen.has(email)) {
        duplicateEmailCount += 1;
        continue;
      }
      seen.add(email);
      recipients.push({
        id: `del:${row.id}`,
        name: String(row.full_name ?? '').trim() || 'Delegate',
        email,
        source: 'delegate_applications',
        groupId: definition.id,
        groupLabel: definition.label,
        status
      });
    }
  } else if (definition.source === 'profiles') {
    const actorDeptNorm = String(actorDepartment ?? '').trim().toLowerCase();
    for (const row of sources.profiles) {
      if (row.active !== true) continue;
      const rowDept = String(row.department ?? '').trim();
      if (definition.scopeToActorDepartment) {
        if (!actorDeptNorm || rowDept.toLowerCase() !== actorDeptNorm) continue;
      }
      totalMatchingRows += 1;
      const email = String(row.email ?? '').trim().toLowerCase();
      if (!isValidEmailAddress(email)) {
        invalidEmailCount += 1;
        continue;
      }
      if (seen.has(email)) {
        duplicateEmailCount += 1;
        continue;
      }
      seen.add(email);
      recipients.push({
        id: `prof:${row.id}`,
        name: String(row.full_name ?? '').trim() || 'Team Member',
        email,
        source: 'profiles',
        groupId: definition.id,
        groupLabel: definition.label,
        department: rowDept || null,
        status: 'active'
      });
    }
  }

  return {
    definition,
    recipients,
    duplicateEmailCount,
    invalidEmailCount,
    totalMatchingRows
  };
}

export function mergeSelectedEmailGroups(
  selectedGroupIds: readonly EmailRecipientGroupId[],
  bucketsById: ReadonlyMap<EmailRecipientGroupId, GroupBucketResult>
): MergedRecipientsResult {
  const recipients: EmailRecipientRecord[] = [];
  const seen = new Set<string>();
  let duplicateEmailCount = 0;
  let invalidEmailCount = 0;
  let totalRawCount = 0;

  for (const id of selectedGroupIds) {
    const bucket = bucketsById.get(id);
    if (!bucket) continue;
    invalidEmailCount += bucket.invalidEmailCount;
    duplicateEmailCount += bucket.duplicateEmailCount;
    totalRawCount += bucket.totalMatchingRows;

    for (const r of bucket.recipients) {
      const emailLower = r.email.trim().toLowerCase();
      if (!isValidEmailAddress(emailLower)) {
        invalidEmailCount += 1;
        continue;
      }
      if (seen.has(emailLower)) {
        duplicateEmailCount += 1;
        continue;
      }
      seen.add(emailLower);
      recipients.push({ ...r, email: emailLower });
    }
  }

  return {
    recipients,
    duplicateEmailCount,
    invalidEmailCount,
    totalRawCount
  };
}

/**
 * Resolves shared template placeholders ({{name}}, {{full_name}}, {{group}}, {{department}}, {{conference}}).
 * Preserves all line breaks and formatting.
 * For multi-recipient BCC drafts, replaces name placeholders with a safe audience greeting
 * so no recipient ever sees another recipient's name.
 */
export function renderSharedEmailTemplate(
  template: string,
  opts: {
    recipientCount: number;
    singleRecipientName?: string | null;
    groupLabel?: string | null;
    fallbackName?: string | null;
  }
): string {
  const resolvedName =
    opts.recipientCount === 1 && (opts.singleRecipientName || '').trim()
      ? (opts.singleRecipientName || '').trim()
      : (opts.fallbackName || '').trim() || 'Veritas MUN Participant';
  const resolvedGroup = (opts.groupLabel || '').trim() || 'Veritas MUN';

  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, rawKey) => {
    const key = String(rawKey).toLowerCase();
    if (key === 'name' || key === 'full_name' || key === 'recipient') return resolvedName;
    if (key === 'group' || key === 'department' || key === 'track') return resolvedGroup;
    if (key === 'conference') return 'Veritas MUN';
    return _match;
  });
}

/**
 * Builds a Gmail web compose URL with ALL recipients placed in BCC
 * and the To field intentionally left empty (exact LISMUN pattern).
 */
export function buildGmailBccComposeUrl(params: {
  bccEmails: readonly string[];
  subject: string;
  bodyText: string;
}): string {
  const cleanEmails = Array.from(
    new Set(
      params.bccEmails
        .map(email => String(email ?? '').trim().toLowerCase())
        .filter(email => isValidEmailAddress(email))
    )
  );
  if (cleanEmails.length === 0) {
    throw new Error('At least one valid BCC email address is required to open Gmail.');
  }
  const url = new URL('https://mail.google.com/mail/');
  url.searchParams.set('view', 'cm');
  url.searchParams.set('fs', '1');
  url.searchParams.set('bcc', cleanEmails.join(','));
  url.searchParams.set('su', params.subject);
  url.searchParams.set('body', params.bodyText);
  return url.toString();
}

/**
 * Splits large BCC lists into multiple Gmail compose draft batches based on both
 * URL length (default 1850 chars) and max BCC count per batch (default 80).
 * Never silently drops any valid recipient.
 */
export function buildGmailBccBatches(params: {
  emails: ReadonlyArray<string | null | undefined>;
  subject: string;
  bodyText: string;
  maxUrlLength?: number;
  maxRecipientsPerBatch?: number;
}): GmailComposeBatch[] {
  const maxUrlLength = Math.max(400, params.maxUrlLength ?? DEFAULT_MAX_GMAIL_URL_LENGTH);
  const maxRecipientsPerBatch = Math.max(1, params.maxRecipientsPerBatch ?? DEFAULT_MAX_BCC_PER_BATCH);

  const uniqueValidEmails: string[] = [];
  const seen = new Set<string>();
  for (const raw of params.emails) {
    const email = String(raw ?? '').trim().toLowerCase();
    if (!isValidEmailAddress(email) || seen.has(email)) continue;
    seen.add(email);
    uniqueValidEmails.push(email);
  }

  if (uniqueValidEmails.length === 0) return [];

  const rawBatches: Array<{ emails: string[]; gmailUrl: string }> = [];
  let currentEmails: string[] = [];

  for (const email of uniqueValidEmails) {
    if (currentEmails.length === 0) {
      currentEmails = [email];
      continue;
    }

    if (currentEmails.length >= maxRecipientsPerBatch) {
      rawBatches.push({
        emails: currentEmails,
        gmailUrl: buildGmailBccComposeUrl({
          bccEmails: currentEmails,
          subject: params.subject,
          bodyText: params.bodyText
        })
      });
      currentEmails = [email];
      continue;
    }

    const candidateEmails = [...currentEmails, email];
    const candidateUrl = buildGmailBccComposeUrl({
      bccEmails: candidateEmails,
      subject: params.subject,
      bodyText: params.bodyText
    });

    if (candidateUrl.length <= maxUrlLength) {
      currentEmails = candidateEmails;
    } else {
      rawBatches.push({
        emails: currentEmails,
        gmailUrl: buildGmailBccComposeUrl({
          bccEmails: currentEmails,
          subject: params.subject,
          bodyText: params.bodyText
        })
      });
      currentEmails = [email];
    }
  }

  if (currentEmails.length > 0) {
    rawBatches.push({
      emails: currentEmails,
      gmailUrl: buildGmailBccComposeUrl({
        bccEmails: currentEmails,
        subject: params.subject,
        bodyText: params.bodyText
      })
    });
  }

  const totalBatches = rawBatches.length;
  return rawBatches.map((batch, index) => ({
    batchIndex: index + 1,
    totalBatches,
    emails: batch.emails,
    recipientCount: batch.emails.length,
    gmailUrl: batch.gmailUrl,
    urlLength: batch.gmailUrl.length,
    exceedsUrlLimit: batch.gmailUrl.length > maxUrlLength
  }));
}
