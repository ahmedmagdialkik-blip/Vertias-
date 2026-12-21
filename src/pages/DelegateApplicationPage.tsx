import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  FileText,
  GraduationCap,
  ShieldCheck,
  Upload,
  X
} from 'lucide-react';
import { RouterLink } from '../lib/router';
import { supabase } from '../lib/supabase';

type CommitteeOption = {
  id: string;
  name: string;
  abbreviation?: string | null;
};

const PROOFS_BUCKET = 'delegate-application-proofs';
const MAX_PROOF_FILES = 5;
const MAX_PROOF_SIZE = 10 * 1024 * 1024;
const ALLOWED_PROOF_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

function normalizeSaudiMobile(value: string): string | null {
  let digits = (value || '').replace(/\D/g, '');
  if (digits.startsWith('00966')) digits = digits.slice(2);
  if (digits.startsWith('966')) digits = digits.slice(3);
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (!/^5\d{8}$/.test(digits)) return null;
  return `+966${digits}`;
}

function formatSaudiMobile(value: string): string {
  const normalized = normalizeSaudiMobile(value);
  if (!normalized) return value;
  return `+966 ${normalized.slice(4, 6)} ${normalized.slice(6, 9)} ${normalized.slice(9)}`;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function safeFileName(name: string): string {
  const cleaned = (name || 'proof')
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 150);
  return cleaned || 'proof.pdf';
}

function localToday(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

const inputClass =
  'mt-2 w-full border border-[#1A1217]/20 bg-[#FAF6EE] px-4 py-3 text-[15px] text-[#1A1217] outline-none transition placeholder:text-[#6D625D]/60 focus:border-[#2F6B34] focus:ring-2 focus:ring-[#2F6B34]/10';
const labelClass = 'block text-sm font-semibold tracking-wide text-[#1A1217]';
const sectionClass = 'border-t border-[#1A1217]/15 pt-7 first:border-0 first:pt-0';

export const DelegateApplicationPage: React.FC = () => {
  const [committees, setCommittees] = useState<CommitteeOption[]>([]);
  const [committeesLoading, setCommitteesLoading] = useState(true);
  const [committeeError, setCommitteeError] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [school, setSchool] = useState('');
  const [grade, setGrade] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [pastExperience, setPastExperience] = useState('');
  const [proofFiles, setProofFiles] = useState<File[]>([]);
  const [preferences, setPreferences] = useState<string[]>(['', '', '']);
  const [training, setTraining] = useState('');
  const [skills, setSkills] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successId, setSuccessId] = useState('');

  useEffect(() => {
    let cancelled = false;
    const loadCommittees = async () => {
      setCommitteesLoading(true);
      setCommitteeError('');
      if (!supabase) {
        setCommitteeError('The application service is temporarily unavailable.');
        setCommitteesLoading(false);
        return;
      }
      const { data, error: loadError } = await supabase
        .from('committees')
        .select('id, name, abbreviation')
        .eq('enabled', true)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });
      if (cancelled) return;
      if (loadError) {
        setCommitteeError('Committee choices could not be loaded. Please refresh the page.');
      } else {
        setCommittees((data || []) as CommitteeOption[]);
      }
      setCommitteesLoading(false);
    };
    void loadCommittees();
    return () => {
      cancelled = true;
    };
  }, []);

  const availableForSubmission = committees.length >= 3;
  const today = localToday();
  const selectedCount = preferences.filter(Boolean).length;
  const chosenFilesLabel = useMemo(
    () => proofFiles.map(file => file.name).join(', '),
    [proofFiles]
  );

  const setPreference = (rank: number, value: string) => {
    setPreferences(previous => previous.map((item, index) => (index === rank ? value : item)));
  };

  const handleProofSelection = (files: FileList | null) => {
    setError('');
    if (!files) return;
    const chosen = Array.from(files);
    if (chosen.length > MAX_PROOF_FILES) {
      setError(`You may attach up to ${MAX_PROOF_FILES} supporting files.`);
      return;
    }
    const invalid = chosen.find(file =>
      file.size > MAX_PROOF_SIZE || !ALLOWED_PROOF_TYPES.includes(file.type)
    );
    if (invalid) {
      setError('Proof files must be PDF, JPG, PNG, or WEBP, with a maximum size of 10 MB each.');
      return;
    }
    setProofFiles(chosen);
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!supabase) {
      setError('The application service is temporarily unavailable. Please try again later.');
      return;
    }

    const normalizedPhone = normalizeSaudiMobile(phone);
    const normalizedEmergencyPhone = normalizeSaudiMobile(emergencyPhone);
    if (!normalizedPhone) {
      setError('Enter a valid Saudi mobile number, such as 05XXXXXXXX or +9665XXXXXXXX.');
      return;
    }
    if (!normalizedEmergencyPhone) {
      setError('Enter a valid Saudi mobile number for your emergency contact.');
      return;
    }
    if (!dateOfBirth || dateOfBirth >= today) {
      setError('Please enter a valid date of birth in the past.');
      return;
    }
    if (preferences.length !== 3 || preferences.some(value => !value) || new Set(preferences).size !== 3) {
      setError('Please rank three different committee choices.');
      return;
    }
    if (!availableForSubmission) {
      setError('Delegate applications will open once at least three committees have been published.');
      return;
    }
    if (proofFiles.length > MAX_PROOF_FILES) {
      setError('You may attach up to five supporting files.');
      return;
    }

    setBusy(true);
    try {
      const applicationId = makeUuid();
      const proofMetadata: Array<{ path: string; name: string; size: number; mimeType: string }> = [];

      for (let index = 0; index < proofFiles.length; index += 1) {
        const file = proofFiles[index];
        const path = `delegate-proofs/${applicationId}/${Date.now()}-${index}-${safeFileName(file.name)}`;
        const { error: uploadError } = await supabase.storage
          .from(PROOFS_BUCKET)
          .upload(path, file, {
            cacheControl: '3600',
            upsert: false,
            contentType: file.type
          });
        if (uploadError) {
          throw new Error(`Could not upload “${file.name}”: ${uploadError.message}`);
        }
        proofMetadata.push({
          path,
          name: file.name,
          size: file.size,
          mimeType: file.type
        });
      }

      const { error: insertError } = await supabase.from('delegate_applications').insert({
        id: applicationId,
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: normalizedPhone,
        date_of_birth: dateOfBirth,
        school: school.trim(),
        grade,
        emergency_contact_name: emergencyName.trim(),
        emergency_contact_phone: normalizedEmergencyPhone,
        past_experience: pastExperience.trim(),
        proof_files: proofMetadata,
        committee_preferences: preferences.map(id => ({ id })),
        pre_conference_training: training === 'yes',
        skills_to_develop: skills.trim()
      });
      if (insertError) {
        throw new Error(insertError.message || 'Your application could not be submitted.');
      }
      setSuccessId(applicationId);
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : 'Your application could not be submitted. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  if (successId) {
    return (
      <div className="min-h-screen bg-[#EDE6D6] px-4 py-10 text-[#1A1217] sm:py-16">
        <div className="mx-auto max-w-2xl border border-[#1A1217]/15 bg-[#FAF6EE] px-6 py-10 text-center shadow-[0_18px_60px_rgba(26,18,23,0.08)] sm:px-12 sm:py-14">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#2F6B34]/30 bg-[#2F6B34]/10 text-[#2F6B34]">
            <CheckCircle2 size={30} />
          </div>
          <p className="mt-7 text-xs font-semibold uppercase tracking-[0.24em] text-[#2F6B34]">Application received</p>
          <h1 className="mt-3 font-['Cinzel',serif] text-3xl font-semibold sm:text-4xl">Thank you for applying.</h1>
          <p className="mx-auto mt-4 max-w-lg text-base leading-7 text-[#51464A]">
            Your delegate application has been submitted to the VERITAS MUN Secretariat. Keep your email available for any updates regarding your application.
          </p>
          <div className="mt-7 border-y border-[#1A1217]/15 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6D625D]">Application reference</p>
            <p className="mt-1 font-mono text-lg font-semibold tracking-wider">{successId.slice(0, 8).toUpperCase()}</p>
          </div>
          <RouterLink
            to="/"
            className="mt-8 inline-flex min-h-12 items-center justify-center gap-2 bg-[#1A1217] px-6 py-3 text-xs font-semibold uppercase tracking-[0.15em] text-[#EDE6D6] no-underline transition hover:bg-[#2F6B34]"
          >
            <ArrowLeft size={15} /> Return to VERITAS MUN
          </RouterLink>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-[#EDE6D6] text-[#1A1217]">
      <header className="border-b border-[#1A1217]/15 bg-[#1A1217] text-[#EDE6D6]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <RouterLink to="/" className="flex items-center gap-3 text-[#EDE6D6] no-underline">
            <img src="/logo.png" alt="VERITAS MUN crest" className="h-11 w-11 rounded-full border border-[#EDE6D6]/30 object-cover" />
            <span>
              <span className="block font-['Cinzel',serif] text-sm font-semibold tracking-[0.18em]">VERITAS MUN</span>
              <span className="block text-xs italic text-[#EDE6D6]/65">Where diplomacy meets truth</span>
            </span>
          </RouterLink>
          <RouterLink to="/" className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#EDE6D6]/80 no-underline transition hover:text-white">
            <ArrowLeft size={14} /> <span className="hidden sm:inline">Back to website</span><span className="sm:hidden">Back</span>
          </RouterLink>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 sm:px-8 sm:py-14 lg:grid-cols-[0.72fr_1.28fr] lg:gap-16">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#2F6B34]">VERITAS MUN · Riyadh</p>
          <h1 className="mt-4 font-['Cinzel',serif] text-4xl font-semibold leading-tight sm:text-5xl">Delegate<br />Application</h1>
          <p className="mt-5 max-w-md text-lg leading-8 text-[#51464A]">
            Apply to take part in a conference built around research, principled debate, and diplomatic collaboration.
          </p>
          <div className="mt-8 border-l-2 border-[#2F6B34] pl-5">
            <p className="font-['Cinzel',serif] text-sm font-semibold tracking-wide">VERITAS MUN 2027</p>
            <p className="mt-1 text-sm text-[#6D625D]">16–17 April 2027 · Riyadh, Saudi Arabia</p>
          </div>
          <div className="mt-8 flex items-start gap-3 border border-[#1A1217]/15 bg-[#FAF6EE] p-4">
            <ShieldCheck className="mt-0.5 shrink-0 text-[#2F6B34]" size={19} />
            <p className="text-sm leading-6 text-[#51464A]">
              Your information and supporting documents are shared with authorized VERITAS MUN application reviewers and are not displayed publicly.
            </p>
          </div>
        </aside>

        <section className="border border-[#1A1217]/15 bg-[#FAF6EE] p-5 shadow-[0_18px_60px_rgba(26,18,23,0.07)] sm:p-9">
          <div className="mb-8 border-b border-[#1A1217]/15 pb-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#2F6B34]">Official registration</p>
            <h2 className="mt-2 font-['Cinzel',serif] text-2xl font-semibold">Applicant Information</h2>
            <p className="mt-2 text-sm leading-6 text-[#6D625D]">Complete each section carefully. Fields marked with * are required.</p>
          </div>

          <form onSubmit={submit} className="space-y-8">
            <section className={sectionClass}>
              <div className="mb-5 flex items-center gap-3">
                <span className="font-['Cinzel',serif] text-sm font-semibold text-[#2F6B34]">01</span>
                <h3 className="font-['Cinzel',serif] text-lg font-semibold">Personal Information</h3>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className={`${labelClass} sm:col-span-2`}>
                  Full name *
                  <input className={inputClass} value={fullName} onChange={e => setFullName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name" placeholder="Enter your full legal name" />
                </label>
                <label className={labelClass}>
                  Email address *
                  <input className={inputClass} type="email" value={email} onChange={e => setEmail(e.target.value)} required maxLength={254} autoComplete="email" placeholder="name@example.com" />
                </label>
                <label className={labelClass}>
                  Mobile number *
                  <input className={inputClass} type="tel" inputMode="tel" dir="ltr" value={phone} onChange={e => setPhone(e.target.value)} onBlur={() => setPhone(value => formatSaudiMobile(value))} required placeholder="+966 5X XXX XXXX" autoComplete="tel" />
                  <span className="mt-1 block text-xs font-normal text-[#6D625D]">Saudi mobile number: 05XXXXXXXX or +9665XXXXXXXX.</span>
                </label>
                <label className={labelClass}>
                  Date of birth *
                  <input className={inputClass} type="date" value={dateOfBirth} onChange={e => setDateOfBirth(e.target.value)} max={today} min="1900-01-01" required />
                </label>
                <label className={labelClass}>
                  Current grade *
                  <span className="relative block">
                    <select className={`${inputClass} appearance-none pr-10`} value={grade} onChange={e => setGrade(e.target.value)} required>
                      <option value="">Select your current grade</option>
                      <option value="Grade 9">Grade 9</option>
                      <option value="Grade 10">Grade 10</option>
                      <option value="Grade 11">Grade 11</option>
                      <option value="Grade 12">Grade 12</option>
                      <option value="First-year university">First-year university</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D625D]" />
                  </span>
                </label>
                <label className={`${labelClass} sm:col-span-2`}>
                  School or university *
                  <input className={inputClass} value={school} onChange={e => setSchool(e.target.value)} required minLength={2} maxLength={180} placeholder="Enter the full institution name" />
                </label>
              </div>
            </section>

            <section className={sectionClass}>
              <div className="mb-5 flex items-center gap-3">
                <span className="font-['Cinzel',serif] text-sm font-semibold text-[#2F6B34]">02</span>
                <h3 className="font-['Cinzel',serif] text-lg font-semibold">Emergency Contact</h3>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className={labelClass}>
                  Emergency contact name *
                  <input className={inputClass} value={emergencyName} onChange={e => setEmergencyName(e.target.value)} required minLength={2} maxLength={120} placeholder="Full name of your emergency contact" />
                </label>
                <label className={labelClass}>
                  Emergency contact mobile *
                  <input className={inputClass} type="tel" inputMode="tel" dir="ltr" value={emergencyPhone} onChange={e => setEmergencyPhone(e.target.value)} onBlur={() => setEmergencyPhone(value => formatSaudiMobile(value))} required placeholder="+966 5X XXX XXXX" />
                  <span className="mt-1 block text-xs font-normal text-[#6D625D]">Please enter a valid Saudi mobile number.</span>
                </label>
              </div>
            </section>

            <section className={sectionClass}>
              <div className="mb-5 flex items-center gap-3">
                <span className="font-['Cinzel',serif] text-sm font-semibold text-[#2F6B34]">03</span>
                <h3 className="font-['Cinzel',serif] text-lg font-semibold">Experience & Committee Preferences</h3>
              </div>
              <label className={labelClass}>
                Previous MUN or relevant experience *
                <textarea className={`${inputClass} min-h-32 resize-y`} value={pastExperience} onChange={e => setPastExperience(e.target.value)} required maxLength={3000} placeholder="Describe previous MUN conferences, committees, awards, or relevant experience. If you are new to MUN, write “No previous MUN experience.”" />
              </label>

              <div className="mt-5">
                <div className="flex items-center gap-2">
                  <Upload size={16} className="text-[#2F6B34]" />
                  <span className={labelClass}>Supporting proof <span className="font-normal text-[#6D625D]">(optional)</span></span>
                </div>
                <label className="mt-2 flex min-h-28 cursor-pointer flex-col items-center justify-center border border-dashed border-[#1A1217]/25 bg-[#EDE6D6]/55 px-4 py-5 text-center transition hover:border-[#2F6B34] hover:bg-[#EDE6D6]">
                  <FileText size={22} className="text-[#2F6B34]" />
                  <span className="mt-2 text-sm font-semibold">Choose supporting files</span>
                  <span className="mt-1 text-xs text-[#6D625D]">PDF, JPG, PNG, or WEBP · Up to 5 files · 10 MB each</span>
                  <input className="sr-only" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={e => handleProofSelection(e.target.files)} />
                </label>
                {proofFiles.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    {proofFiles.map((file, index) => (
                      <div key={file.name + index} className="flex items-center justify-between gap-3 border border-[#1A1217]/10 px-3 py-2 text-sm">
                        <span className="min-w-0 truncate">{file.name}</span>
                        <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setProofFiles(files => files.filter((_, i) => i !== index))} className="shrink-0 text-[#7C1E21] hover:underline"><X size={16} /></button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="mt-7 border-t border-[#1A1217]/10 pt-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h4 className="font-['Cinzel',serif] text-base font-semibold">Committee Preferences</h4>
                    <p className="mt-1 text-sm text-[#6D625D]">Rank three different committees in order of preference.</p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[#2F6B34]">{selectedCount}/3 selected</span>
                </div>
                {committeesLoading ? (
                  <p className="mt-4 text-sm text-[#6D625D]">Loading published committees…</p>
                ) : committeeError ? (
                  <p role="alert" className="mt-4 border border-[#7C1E21]/20 bg-[#7C1E21]/5 p-3 text-sm text-[#7C1E21]">{committeeError}</p>
                ) : committees.length < 3 ? (
                  <div className="mt-4 border border-[#8A765C]/30 bg-[#EDE6D6]/70 p-4 text-sm leading-6 text-[#51464A]">
                    Committee preferences will be available when the Secretariat publishes at least three committees. Your application cannot be submitted until the full ranking is available.
                  </div>
                ) : (
                  <div className="mt-4 grid gap-4">
                    {preferences.map((value, index) => (
                      <label className={labelClass} key={index}>
                        <span className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#2F6B34]/30 text-xs font-semibold text-[#2F6B34]">{index + 1}</span>
                          {index === 0 ? 'First preference *' : index === 1 ? 'Second preference *' : 'Third preference *'}
                        </span>
                        <span className="relative block">
                          <select className={`${inputClass} appearance-none pr-10`} value={value} onChange={e => setPreference(index, e.target.value)} required>
                            <option value="">Select a committee</option>
                            {committees.filter(item => item.id === value || !preferences.includes(item.id)).map(item => (
                              <option key={item.id} value={item.id}>{item.name}{item.abbreviation ? ` · ${item.abbreviation}` : ''}</option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D625D]" />
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className={sectionClass}>
              <div className="mb-5 flex items-center gap-3">
                <span className="font-['Cinzel',serif] text-sm font-semibold text-[#2F6B34]">04</span>
                <h3 className="font-['Cinzel',serif] text-lg font-semibold">Conference Development</h3>
              </div>
              <fieldset>
                <legend className={labelClass}>Would you benefit from a pre-conference training or workshop session on Rules of Procedure and speaking? *</legend>
                <div className="mt-3 flex flex-wrap gap-3">
                  {['yes', 'no'].map(option => (
                    <label key={option} className={`inline-flex min-h-11 cursor-pointer items-center gap-2 border px-4 py-2 text-sm transition ${training === option ? 'border-[#2F6B34] bg-[#2F6B34]/10 text-[#1A1217]' : 'border-[#1A1217]/15 bg-[#EDE6D6]/45 text-[#51464A] hover:border-[#2F6B34]/50'}`}>
                      <input className="accent-[#2F6B34]" type="radio" name="training" value={option} checked={training === option} onChange={e => setTraining(e.target.value)} required />
                      {option === 'yes' ? 'Yes, I would benefit' : 'No, thank you'}
                    </label>
                  ))}
                </div>
              </fieldset>

              <label className={`${labelClass} mt-6 block`}>
                What specific skills are you hoping to develop at this conference? *
                <textarea className={`${inputClass} min-h-32 resize-y`} value={skills} onChange={e => setSkills(e.target.value)} required minLength={5} maxLength={3000} placeholder="For example: negotiation, academic research, public speaking, diplomatic writing, or resolution drafting." />
              </label>
            </section>

            {error ? (
              <div role="alert" className="border border-[#7C1E21]/30 bg-[#7C1E21]/5 px-4 py-3 text-sm leading-6 text-[#7C1E21]">{error}</div>
            ) : null}

            <div className="border-t border-[#1A1217]/15 pt-6">
              <p className="mb-5 text-xs leading-5 text-[#6D625D]">
                By submitting, you confirm that the information provided is accurate to the best of your knowledge. Your application will be reviewed by the VERITAS MUN Secretariat.
              </p>
              <button
                type="submit"
                disabled={busy || committeesLoading || !availableForSubmission}
                className="inline-flex min-h-13 w-full items-center justify-center gap-3 bg-[#1A1217] px-6 py-4 text-xs font-semibold uppercase tracking-[0.17em] text-[#EDE6D6] transition hover:bg-[#2F6B34] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? 'Submitting application…' : 'Submit delegate application'}
                {!busy ? <ArrowLeft className="rotate-180" size={15} /> : null}
              </button>
              <p className="mt-3 text-center text-[11px] text-[#6D625D]">VERITAS MUN 2027 · Official delegate registration</p>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
};

export default DelegateApplicationPage;
