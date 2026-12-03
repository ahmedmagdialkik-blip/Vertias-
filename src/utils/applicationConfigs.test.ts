import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESS_TRACK_CONFIG,
  SECURITY_TRACK_CONFIG,
  VOLUNTEER_TRACK_CONFIG,
  buildApplicationInsertPayloads,
  buildTrackProofStoragePath,
  resolveApplicationTrack,
  validateApplicationConfigForm,
  validateFieldFiles
} from './applicationConfigs';

function makeWords(n: number): string {
  return Array.from({ length: n }, (_, i) => `diplomacy${i + 1}`).join(' ');
}

test('PRESS_TRACK_CONFIG contains all 18 numbered questions in exact order with proper constraints', () => {
  assert.equal(PRESS_TRACK_CONFIG.fields.length, 18);

  const expectedLabels = [
    'What is your full name?',
    'What is your email?',
    'What is your gender?',
    'When is your birth date?',
    'What grade are you?',
    'What school are you in?',
    'What is your phone number?',
    'Please enter an emergency contact:',
    'Please list your previous experiences:',
    'Please attach certificates for your experiences:',
    'Why should we choose you over others?',
    'What equipment do you use?',
    'Do you have access to a device (Ex: laptop, adapter, or card reader) that allows you to upload footage from your camera to the shared drive?',
    'Why do you want to be a part of this media team?',
    'Are you able to attend the entire MUN conference?',
    'Are you able to attend orientation/meeting before the MUN?',
    'Do you have any medical concerns we should be aware of?',
    'Anything else you would like us to know?'
  ];

  assert.deepEqual(
    PRESS_TRACK_CONFIG.fields.map(f => f.label),
    expectedLabels
  );

  // Q4 date picker
  assert.equal(PRESS_TRACK_CONFIG.fields[3].type, 'date');
  // Q5 grade options
  assert.deepEqual(PRESS_TRACK_CONFIG.fields[4].options, [
    '9th Grade',
    '10th Grade',
    '11th Grade',
    '12th Grade',
    'First year university'
  ]);
  // Q6 school helper text
  assert.equal(PRESS_TRACK_CONFIG.fields[5].helperText, 'No abbreviations');
  // Q10 optional multiple PDF/JPG/PNG upload
  assert.equal(PRESS_TRACK_CONFIG.fields[9].type, 'file');
  assert.equal(PRESS_TRACK_CONFIG.fields[9].required, false);
  assert.equal(PRESS_TRACK_CONFIG.fields[9].multiple, true);
  // Q11 & Q14 minimum 40 words
  assert.equal(PRESS_TRACK_CONFIG.fields[10].minWords, 40);
  assert.equal(PRESS_TRACK_CONFIG.fields[13].minWords, 40);
  // Q15 & Q16 Yes/No + schedule helper
  assert.deepEqual(PRESS_TRACK_CONFIG.fields[14].options, ['Yes', 'No']);
  assert.deepEqual(PRESS_TRACK_CONFIG.fields[15].options, ['Yes', 'No']);
  assert.match(PRESS_TRACK_CONFIG.fields[14].helperText || '', /Anything else you would like us to know/i);
  assert.match(PRESS_TRACK_CONFIG.fields[15].helperText || '', /Anything else you would like us to know/i);
  // Q17 & Q18 N/A helper
  assert.equal(PRESS_TRACK_CONFIG.fields[16].helperText, 'If not, N/A');
  assert.equal(PRESS_TRACK_CONFIG.fields[17].helperText, 'If not, N/A');
});

test('Volunteer, Security, and Press configs share consistent common field order and wording', () => {
  const configs = [VOLUNTEER_TRACK_CONFIG, SECURITY_TRACK_CONFIG, PRESS_TRACK_CONFIG];
  for (const cfg of configs) {
    assert.deepEqual(
      cfg.fields.slice(0, 3).map(f => f.id),
      ['full_name', 'email', 'gender']
    );
    assert.deepEqual(
      cfg.fields.slice(-2).map(f => f.id),
      ['medical_concerns', 'issues_note']
    );
    assert.equal(cfg.fields[0].label, 'What is your full name?');
    assert.equal(cfg.fields[1].label, 'What is your email?');
    assert.equal(cfg.fields[2].label, 'What is your gender?');
    const attendField = cfg.fields.find(f => f.id === 'attend_all_days');
    assert.equal(attendField?.label, 'Are you able to attend the entire MUN conference?');
  }
});

test('resolveApplicationTrack routes ?track=press, security, and volunteers accurately', () => {
  assert.equal(resolveApplicationTrack('?track=press'), 'Press');
  assert.equal(resolveApplicationTrack('?track=media'), 'Press');
  assert.equal(resolveApplicationTrack('?track=security'), 'Security');
  assert.equal(resolveApplicationTrack('?track=volunteers'), 'Volunteers');
  assert.equal(resolveApplicationTrack(''), 'Volunteers');
});

test('Press form validation enforces email, school, and 40-word minimums while keeping certificates optional', () => {
  const validValues: Record<string, string> = {
    full_name: 'Layla Mansour',
    email: 'layla.mansour@example.edu',
    gender: 'Female',
    birth_date: '2008-05-14',
    grade: '11th Grade',
    school: 'International Model Academy',
    phone: '0501234567',
    emergency_contact: 'Tariq Mansour 0507654321',
    experience: 'Lead photographer for school magazine and debate club.',
    why: makeWords(40),
    equipment: 'Sony A7 III, 24-70mm f/2.8 lens',
    upload_access: 'Yes',
    media_team_why: makeWords(40),
    attend_all_days: 'Yes',
    attend_orientation: 'Yes',
    medical_concerns: '',
    issues_note: ''
  };

  // Valid with 0 uploaded certificates because Q10 is optional on Press
  const ok = validateApplicationConfigForm(PRESS_TRACK_CONFIG, validValues, {});
  assert.equal(ok.valid, true);
  assert.equal(ok.summaryError, null);

  // Rejects < 40 words on Q11
  const shortWhy = validateApplicationConfigForm(
    PRESS_TRACK_CONFIG,
    { ...validValues, why: makeWords(39) },
    {}
  );
  assert.equal(shortWhy.valid, false);
  assert.match(shortWhy.fieldErrors.why || '', /^11\./);

  // Rejects < 40 words on Q14
  const shortMediaWhy = validateApplicationConfigForm(
    PRESS_TRACK_CONFIG,
    { ...validValues, media_team_why: makeWords(20) },
    {}
  );
  assert.equal(shortMediaWhy.valid, false);
  assert.match(shortMediaWhy.fieldErrors.media_team_why || '', /^14\./);

  // Rejects abbreviated school name
  const abbrev = validateApplicationConfigForm(
    PRESS_TRACK_CONFIG,
    { ...validValues, school: 'AIS' },
    {}
  );
  assert.equal(abbrev.valid, false);
  assert.match(abbrev.fieldErrors.school || '', /^6\./);

  // Press certificates accept PDF/JPG/PNG and reject DOCX
  const certField = PRESS_TRACK_CONFIG.fields[9];
  assert.equal(
    validateFieldFiles(certField, [{ name: 'portfolio.pdf', size: 1024, type: 'application/pdf' }]).valid,
    true
  );
  assert.equal(
    validateFieldFiles(certField, [{ name: 'notes.docx', size: 1024, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }]).valid,
    false
  );

  // Meanwhile Security still requires >= 1 proof file
  const secProofField = SECURITY_TRACK_CONFIG.fields.find(f => f.id === 'proof_files')!;
  assert.equal(validateFieldFiles(secProofField, []).valid, false);
});

test('buildApplicationInsertPayloads and buildTrackProofStoragePath produce clean primary and fallback rows', () => {
  const storagePath = buildTrackProofStoragePath('press-proofs', 'app_123', 0, 'press badge (1).pdf');
  assert.equal(storagePath, 'press-proofs/app_123/0-press_badge__1_.pdf');

  const { primary, legacyFallback } = buildApplicationInsertPayloads(
    PRESS_TRACK_CONFIG,
    '11111111-1111-4111-8111-111111111111',
    {
      full_name: 'Layla Mansour',
      email: 'Layla@Example.EDU ',
      gender: 'Female',
      birth_date: '2008-05-14',
      grade: '9th Grade',
      school: 'International Model Academy',
      phone: '0501234567',
      emergency_contact: 'Tariq Mansour 0507654321',
      experience: 'School yearbook',
      why: makeWords(40),
      equipment: 'Canon EOS R6',
      upload_access: 'Yes',
      media_team_why: makeWords(40),
      attend_all_days: 'Yes',
      attend_orientation: 'Yes',
      medical_concerns: '',
      issues_note: ''
    },
    []
  );

  assert.equal(primary.track, 'Press');
  assert.equal(primary.email, 'layla@example.edu');
  assert.equal(primary.birth_date, '2008-05-14');
  assert.equal(primary.upload_access, true);
  assert.equal(primary.attend_orientation, true);
  assert.equal(primary.medical_concerns, 'N/A');
  assert.equal(legacyFallback.grade, '10');
  assert.match(String(legacyFallback.role_understanding), /Canon EOS R6/);
});
