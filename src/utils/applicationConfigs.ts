export type ApplicationTrackId = 'Volunteers' | 'Security' | 'Press';

export type ApplicationFieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'date'
  | 'radio'
  | 'textarea'
  | 'file';

export interface ApplicationFieldOption {
  value: string;
  label: string;
}

export interface ApplicationFieldConfig {
  id: string;
  label: string;
  type: ApplicationFieldType;
  options?: ReadonlyArray<string | ApplicationFieldOption>;
  required?: boolean;
  helperText?: string;
  minWords?: number;
  placeholder?: string;
  autoComplete?: string;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  maxFileBytes?: number;
  allowedExtensions?: ReadonlySet<string>;
  allowedMimeTypes?: ReadonlySet<string>;
}

export interface ApplicationTrackConfig {
  id: ApplicationTrackId;
  slug: 'volunteers' | 'security' | 'press';
  settingsKey: 'volunteer' | 'security' | 'press';
  kicker: string;
  title: string;
  pageTitle: string;
  subtitle: string;
  statusOpenLabel: string;
  switchLabel: string;
  reviewerLabel: string;
  storagePrefix: 'volunteer-proofs' | 'security-proofs' | 'press-proofs';
  submitLabel: string;
  fields: readonly ApplicationFieldConfig[];
}

export interface ApplicationFileLike {
  name: string;
  size: number;
  type: string;
}

export interface UploadedProofMeta {
  name: string;
  path: string;
  size: number;
  mimeType: string;
}

export const GENERAL_ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

export const GENERAL_ALLOWED_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'heic',
  'heif',
  'pdf',
  'doc',
  'docx'
]);

export const PRESS_CERTIFICATE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/pdf'
]);

export const PRESS_CERTIFICATE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'pdf']);

const DEFAULT_MAX_FILES = 10;
const DEFAULT_MAX_BYTES = 1024 * 1024 * 1024; // 1 GB

const COMMON_START_FIELDS: readonly ApplicationFieldConfig[] = [
  {
    id: 'full_name',
    label: 'What is your full name?',
    type: 'text',
    required: true,
    placeholder: 'Your full name',
    autoComplete: 'name'
  },
  {
    id: 'email',
    label: 'What is your email?',
    type: 'email',
    required: true,
    placeholder: 'you@example.com',
    autoComplete: 'email'
  },
  {
    id: 'gender',
    label: 'What is your gender?',
    type: 'radio',
    options: ['Female', 'Male'],
    required: true
  }
];

const COMMON_GRADE_FIELD_STANDARD: ApplicationFieldConfig = {
  id: 'grade',
  label: 'What grade are you?',
  type: 'radio',
  options: [
    { value: '10', label: '10th Grade' },
    { value: '11', label: '11th Grade' },
    { value: '12', label: '12th Grade' },
    { value: 'First Year University', label: 'First year university' }
  ],
  required: true
};

const COMMON_CONTACT_AND_EXPERIENCE_FIELDS: readonly ApplicationFieldConfig[] = [
  {
    id: 'school',
    label: 'What school are you in?',
    type: 'text',
    required: true,
    helperText: 'No abbreviations',
    placeholder: 'Write your full school or university name'
  },
  {
    id: 'phone',
    label: 'What is your phone number?',
    type: 'tel',
    required: true,
    placeholder: '05********',
    autoComplete: 'tel'
  },
  {
    id: 'emergency_contact',
    label: 'Please enter an emergency contact:',
    type: 'text',
    required: true,
    helperText: 'Name and phone number',
    placeholder: 'Name and phone number (e.g. 05****** / Parent)'
  },
  {
    id: 'experience',
    label: 'Please list your previous experiences:',
    type: 'textarea',
    required: true,
    placeholder: 'List relevant MUN conferences, roles, or awards'
  }
];

const COMMON_REQUIRED_PROOF_FIELD: ApplicationFieldConfig = {
  id: 'proof_files',
  label: 'Please attach certificates for your experiences:',
  type: 'file',
  required: true,
  multiple: true,
  accept: 'image/*,.pdf,.doc,.docx',
  maxFiles: DEFAULT_MAX_FILES,
  maxFileBytes: 1024 * 1024 * 1024,
  allowedExtensions: GENERAL_ALLOWED_EXTENSIONS,
  allowedMimeTypes: GENERAL_ALLOWED_MIME_TYPES,
  helperText:
    'Experiences without proof will not be validated. Upload up to 10 files (JPG, PNG, WEBP, GIF, HEIC, PDF, DOC, DOCX).'
};

const COMMON_ATTEND_ALL_DAYS_FIELD: ApplicationFieldConfig = {
  id: 'attend_all_days',
  label: 'Are you able to attend the entire MUN conference?',
  type: 'radio',
  options: ['Yes', 'No'],
  required: true,
  helperText: 'If not, tell us why in the "Anything else you would like us to know" question.'
};

const COMMON_MEDICAL_AND_EXTRA_FIELDS: readonly ApplicationFieldConfig[] = [
  {
    id: 'medical_concerns',
    label: 'Do you have any medical concerns we should be aware of?',
    type: 'textarea',
    required: false,
    helperText: 'If not, N/A',
    placeholder: 'If not, N/A'
  },
  {
    id: 'issues_note',
    label: 'Anything else you would like us to know?',
    type: 'textarea',
    required: false,
    helperText: 'If not, N/A',
    placeholder: 'If not, N/A'
  }
];

export const VOLUNTEER_TRACK_CONFIG: ApplicationTrackConfig = {
  id: 'Volunteers',
  slug: 'volunteers',
  settingsKey: 'volunteer',
  kicker: 'Volunteer Department',
  title: 'Volunteer Application',
  pageTitle: 'Veritas MUN | Volunteer Application',
  subtitle:
    'Complete every numbered question below. Submitted experiences require uploaded certificates or proof to be validated.',
  statusOpenLabel: 'Volunteer Applications: Open',
  switchLabel: 'Volunteer Application',
  reviewerLabel: 'Volunteer Head',
  storagePrefix: 'volunteer-proofs',
  submitLabel: 'Submit Application',
  fields: [
    ...COMMON_START_FIELDS,
    COMMON_GRADE_FIELD_STANDARD,
    ...COMMON_CONTACT_AND_EXPERIENCE_FIELDS,
    COMMON_REQUIRED_PROOF_FIELD,
    {
      id: 'why',
      label: 'Why do you want to join the Volunteer Department?',
      type: 'textarea',
      required: true,
      minWords: 50
    },
    {
      id: 'role_understanding',
      label: 'What do you understand about the role of a Volunteer at a MUN conference?',
      type: 'textarea',
      required: true,
      minWords: 60
    },
    {
      id: 'wandering_action',
      label:
        'As a volunteer, you witness another volunteer wandering around. What action will you take to ensure the conference runs smoothly?',
      type: 'textarea',
      required: true,
      minWords: 70
    },
    COMMON_ATTEND_ALL_DAYS_FIELD,
    ...COMMON_MEDICAL_AND_EXTRA_FIELDS
  ]
};

export const SECURITY_TRACK_CONFIG: ApplicationTrackConfig = {
  id: 'Security',
  slug: 'security',
  settingsKey: 'security',
  kicker: 'Security Department',
  title: 'Security Application',
  pageTitle: 'Veritas MUN | Security Application',
  subtitle:
    'Complete every numbered question below. Submitted experiences require uploaded certificates or proof to be validated.',
  statusOpenLabel: 'Security Applications: Open',
  switchLabel: 'Security Application',
  reviewerLabel: 'Security Head',
  storagePrefix: 'security-proofs',
  submitLabel: 'Submit Application',
  fields: [
    ...COMMON_START_FIELDS,
    COMMON_GRADE_FIELD_STANDARD,
    ...COMMON_CONTACT_AND_EXPERIENCE_FIELDS,
    {
      ...COMMON_REQUIRED_PROOF_FIELD,
      maxFileBytes: 1024 * 1024 * 1024
    },
    {
      id: 'why',
      label: 'Why do you want to join the Security Department?',
      type: 'textarea',
      required: true,
      minWords: 50
    },
    {
      id: 'role_understanding',
      label: 'What do you understand about the role of Security at a MUN conference?',
      type: 'textarea',
      required: true,
      minWords: 60
    },
    {
      id: 'fight_precautions',
      label: 'If two delegates are fighting during the break, what precautions will you take?',
      type: 'textarea',
      required: true,
      minWords: 70
    },
    {
      id: 'rules_enforcement',
      label: 'How would you ensure participants follow conference rules?',
      type: 'textarea',
      required: true,
      minWords: 60
    },
    COMMON_ATTEND_ALL_DAYS_FIELD,
    ...COMMON_MEDICAL_AND_EXTRA_FIELDS
  ]
};

export const PRESS_TRACK_CONFIG: ApplicationTrackConfig = {
  id: 'Press',
  slug: 'press',
  settingsKey: 'press',
  kicker: 'Media / Press Department',
  title: 'Press Application',
  pageTitle: 'Veritas MUN | Press Application',
  subtitle:
    'Complete every numbered question below to apply for the Veritas MUN Press & Media team.',
  statusOpenLabel: 'Press Applications: Open',
  switchLabel: 'Press Application',
  reviewerLabel: 'Media / Press Head',
  storagePrefix: 'press-proofs',
  submitLabel: 'Submit Application',
  fields: [
    ...COMMON_START_FIELDS,
    {
      id: 'birth_date',
      label: 'When is your birth date?',
      type: 'date',
      required: true
    },
    {
      id: 'grade',
      label: 'What grade are you?',
      type: 'radio',
      options: ['9th Grade', '10th Grade', '11th Grade', '12th Grade', 'First year university'],
      required: true
    },
    ...COMMON_CONTACT_AND_EXPERIENCE_FIELDS,
    {
      id: 'proof_files',
      label: 'Please attach certificates for your experiences:',
      type: 'file',
      required: false,
      multiple: true,
      accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
      maxFiles: DEFAULT_MAX_FILES,
      maxFileBytes: DEFAULT_MAX_BYTES,
      allowedExtensions: PRESS_CERTIFICATE_EXTENSIONS,
      allowedMimeTypes: PRESS_CERTIFICATE_MIME_TYPES,
      helperText: 'Optional. Multiple files allowed (PDF, JPG, PNG).'
    },
    {
      id: 'why',
      label: 'Why should we choose you over others?',
      type: 'textarea',
      required: true,
      minWords: 40
    },
    {
      id: 'equipment',
      label: 'What equipment do you use?',
      type: 'textarea',
      required: true,
      helperText: 'Ex: camera, model, etc.',
      placeholder: 'Ex: camera, model, etc.'
    },
    {
      id: 'upload_access',
      label:
        'Do you have access to a device (Ex: laptop, adapter, or card reader) that allows you to upload footage from your camera to the shared drive?',
      type: 'radio',
      options: ['Yes', 'No'],
      required: true
    },
    {
      id: 'media_team_why',
      label: 'Why do you want to be a part of this media team?',
      type: 'textarea',
      required: true,
      minWords: 40
    },
    COMMON_ATTEND_ALL_DAYS_FIELD,
    {
      id: 'attend_orientation',
      label: 'Are you able to attend orientation/meeting before the MUN?',
      type: 'radio',
      options: ['Yes', 'No'],
      required: true,
      helperText: 'If not, tell us why in the "Anything else you would like us to know" question.'
    },
    ...COMMON_MEDICAL_AND_EXTRA_FIELDS
  ]
};

export const APPLICATION_TRACK_CONFIGS: Record<ApplicationTrackId, ApplicationTrackConfig> = {
  Volunteers: VOLUNTEER_TRACK_CONFIG,
  Security: SECURITY_TRACK_CONFIG,
  Press: PRESS_TRACK_CONFIG
};

export function resolveApplicationTrack(search: string): ApplicationTrackId {
  const params = new URLSearchParams(search || '');
  const raw = (params.get('track') || params.get('department') || '').trim().toLowerCase();
  if (raw === 'security') return 'Security';
  if (raw === 'press' || raw === 'media' || raw === 'media-press') return 'Press';
  if (raw === 'volunteer' || raw === 'volunteers') return 'Volunteers';
  return 'Volunteers';
}

export function createEmptyValues(config: ApplicationTrackConfig): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of config.fields) {
    if (field.type !== 'file') {
      out[field.id] = '';
    }
  }
  return out;
}

export function countFormWords(text: string): number {
  const trimmed = (text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((email || '').trim().toLowerCase());
}

export function isLikelyAbbreviatedSchool(school: string): boolean {
  const t = (school || '').trim();
  if (!t) return false;
  return /^[A-Z]{2,6}$/.test(t) || /^([A-Za-z]\.){2,}$/.test(t);
}

export function hasEnoughPhoneDigits(value: string): boolean {
  return (value || '').replace(/\D/g, '').length >= 7;
}

export function isFileSupportedForField(
  field: ApplicationFieldConfig,
  file: ApplicationFileLike
): boolean {
  const allowedMimes = field.allowedMimeTypes ?? GENERAL_ALLOWED_MIME_TYPES;
  const allowedExts = field.allowedExtensions ?? GENERAL_ALLOWED_EXTENSIONS;
  const mime = (file.type || '').trim().toLowerCase();
  if (mime && allowedMimes.has(mime)) {
    return true;
  }
  const parts = (file.name || '').toLowerCase().split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1] : '';
  return allowedExts.has(ext);
}

export function validateFieldFiles(
  field: ApplicationFieldConfig,
  files: readonly ApplicationFileLike[]
): { valid: boolean; error: string | null } {
  const list = files || [];
  if (field.required && list.length === 0) {
    return {
      valid: false,
      error: 'Please attach at least 1 supporting proof file.'
    };
  }
  const maxFiles = field.maxFiles ?? DEFAULT_MAX_FILES;
  if (list.length > maxFiles) {
    return {
      valid: false,
      error: `You can attach up to ${maxFiles} files.`
    };
  }
  const maxBytes = field.maxFileBytes ?? DEFAULT_MAX_BYTES;
  for (const file of list) {
    if (!isFileSupportedForField(field, file)) {
      const extHint =
        field.allowedExtensions === PRESS_CERTIFICATE_EXTENSIONS
          ? 'PDF, JPG, or PNG'
          : 'JPG, PNG, WEBP, GIF, HEIC, PDF, DOC, or DOCX';
      return {
        valid: false,
        error: `"${file.name}" is not a supported file type. Please upload ${extHint}.`
      };
    }
    if (file.size <= 0) {
      return {
        valid: false,
        error: `"${file.name}" appears to be empty.`
      };
    }
    if (file.size > maxBytes) {
      const mbLimit = Math.round(maxBytes / (1024 * 1024));
      return {
        valid: false,
        error: `"${file.name}" exceeds the ${mbLimit >= 1024 ? '1 GB' : `${mbLimit} MB`} per-file limit.`
      };
    }
  }
  return { valid: true, error: null };
}

export function validateSingleField(
  field: ApplicationFieldConfig,
  index: number,
  values: Record<string, string>,
  filesByField: Record<string, readonly ApplicationFileLike[]>
): string | null {
  const qNum = index + 1;
  if (field.type === 'file') {
    const check = validateFieldFiles(field, filesByField[field.id] || []);
    return check.valid ? null : `${qNum}. ${check.error}`;
  }

  const raw = (values[field.id] || '').trim();

  if (field.required && !raw) {
    return `${qNum}. Please complete "${field.label}".`;
  }

  if (!raw) return null;

  if (field.type === 'email' && !isValidEmailAddress(raw)) {
    return `${qNum}. Please enter a valid email address.`;
  }

  if (field.type === 'tel' && !hasEnoughPhoneDigits(raw)) {
    return `${qNum}. Please enter a valid phone number.`;
  }

  if (field.id === 'school') {
    if (raw.length < 3 || isLikelyAbbreviatedSchool(raw)) {
      return `${qNum}. Please write out your full school name without abbreviations.`;
    }
  }

  if (field.id === 'emergency_contact') {
    if (!hasEnoughPhoneDigits(raw)) {
      return `${qNum}. Please include a phone number and contact name for your emergency contact.`;
    }
  }

  if (field.minWords && field.minWords > 0) {
    const words = countFormWords(raw);
    if (words < field.minWords) {
      return `${qNum}. Please write at least ${field.minWords} words for "${field.label}" (currently ${words} words).`;
    }
  }

  return null;
}

export function validateApplicationConfigForm(
  config: ApplicationTrackConfig,
  values: Record<string, string>,
  filesByField: Record<string, readonly ApplicationFileLike[]>
): { valid: boolean; fieldErrors: Record<string, string>; summaryError: string | null } {
  const fieldErrors: Record<string, string> = {};
  let summaryError: string | null = null;

  config.fields.forEach((field, idx) => {
    const err = validateSingleField(field, idx, values, filesByField);
    if (err) {
      fieldErrors[field.id] = err;
      if (!summaryError) summaryError = err;
    }
  });

  return {
    valid: summaryError === null,
    fieldErrors,
    summaryError
  };
}

export function buildTrackProofStoragePath(
  storagePrefix: ApplicationTrackConfig['storagePrefix'],
  submissionId: string,
  index: number,
  fileName: string
): string {
  const cleanId = submissionId.replace(/[^a-zA-Z0-9_-]/g, '') || 'submission';
  const baseName = (fileName || 'proof').split(/[\\/]/).pop() || 'proof';
  const safeName = baseName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .slice(-80);
  const safeIndex = Math.max(0, Math.floor(index));
  return `${storagePrefix}/${cleanId}/${safeIndex}-${safeName || 'file'}`;
}

export function normalizeOptionalNote(note: string): string {
  const trimmed = (note || '').trim();
  return trimmed || 'N/A';
}

export function mapGradeToLegacyDbValue(grade: string): string {
  const g = (grade || '').trim().toLowerCase();
  if (g.startsWith('9')) return '10';
  if (g.startsWith('10')) return '10';
  if (g.startsWith('11')) return '11';
  if (g.startsWith('12')) return '12';
  if (g.includes('university')) return 'First Year University';
  return grade || '';
}

export function buildApplicationInsertPayloads(
  config: ApplicationTrackConfig,
  submissionId: string,
  values: Record<string, string>,
  uploadedProofs: readonly UploadedProofMeta[]
): { primary: Record<string, unknown>; legacyFallback: Record<string, unknown> } {
  const val = (id: string) => (values[id] || '').trim();
  const normalizedEmail = val('email').toLowerCase();
  const medical = normalizeOptionalNote(val('medical_concerns'));
  const extraNote = normalizeOptionalNote(val('issues_note'));

  const combinedIssuesNote =
    medical !== 'N/A' && extraNote !== 'N/A'
      ? `Medical: ${medical}\nOther: ${extraNote}`
      : medical !== 'N/A'
        ? `Medical: ${medical}`
        : extraNote;

  const extraAnswers: Record<string, unknown> = {
    medical_concerns: medical,
    other_notes: extraNote
  };
  if (config.id === 'Press') {
    extraAnswers.birth_date = val('birth_date');
    extraAnswers.equipment = val('equipment');
    extraAnswers.upload_access = val('upload_access').toLowerCase() === 'yes';
    extraAnswers.media_team_why = val('media_team_why');
    extraAnswers.attend_orientation = val('attend_orientation').toLowerCase() === 'yes';
  }

  const baseCommon: Record<string, unknown> = {
    id: submissionId,
    track: config.id,
    full_name: val('full_name'),
    email: normalizedEmail,
    school: val('school'),
    phone: val('phone'),
    emergency_contact: val('emergency_contact'),
    gender: val('gender'),
    grade: val('grade'),
    experience: val('experience'),
    proof_urls: uploadedProofs,
    why: val('why'),
    attend_all_days: val('attend_all_days').toLowerCase() === 'yes',
    issues_note: combinedIssuesNote
  };

  if (config.id === 'Volunteers') {
    const primary = {
      ...baseCommon,
      role_understanding: val('role_understanding'),
      wandering_action: val('wandering_action'),
      medical_concerns: medical,
      extra_answers: extraAnswers
    };
    const legacyFallback = {
      ...baseCommon,
      role_understanding: val('role_understanding'),
      wandering_action: val('wandering_action')
    };
    return { primary, legacyFallback };
  }

  if (config.id === 'Security') {
    const primary = {
      ...baseCommon,
      role_understanding: val('role_understanding'),
      fight_precautions: val('fight_precautions'),
      rules_enforcement: val('rules_enforcement'),
      medical_concerns: medical,
      extra_answers: extraAnswers
    };
    const legacyFallback = {
      ...baseCommon,
      role_understanding: val('role_understanding'),
      fight_precautions: val('fight_precautions'),
      rules_enforcement: val('rules_enforcement')
    };
    return { primary, legacyFallback };
  }

  // Press
  const pressSummary = [
    `Birth date: ${val('birth_date')}`,
    `Equipment: ${val('equipment')}`,
    `Device / drive upload access: ${val('upload_access')}`,
    `Able to attend orientation: ${val('attend_orientation')}`,
    `Why media team: ${val('media_team_why')}`
  ].join('\n\n');

  const primary = {
    ...baseCommon,
    birth_date: val('birth_date'),
    equipment: val('equipment'),
    upload_access: val('upload_access').toLowerCase() === 'yes',
    attend_orientation: val('attend_orientation').toLowerCase() === 'yes',
    role_understanding: val('media_team_why'),
    medical_concerns: medical,
    extra_answers: extraAnswers
  };

  const legacyFallback = {
    ...baseCommon,
    grade: mapGradeToLegacyDbValue(val('grade')),
    role_understanding: pressSummary
  };

  return { primary, legacyFallback };
}
