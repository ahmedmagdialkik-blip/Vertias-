import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, FileText, RefreshCw, Search } from 'lucide-react';

type ProofFile = {
  path: string;
  name?: string;
  size?: number;
  mimeType?: string;
};

type DelegateApplication = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  school: string;
  grade: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  past_experience: string;
  proof_files: ProofFile[];
  committee_preferences: Array<{ id: string; name: string }>;
  pre_conference_training: boolean;
  skills_to_develop: string;
  status: 'pending' | 'accepted' | 'rejected' | 'waitlisted';
  decision_note: string;
  created_at: string;
};

type SignedProof = ProofFile & { url: string };

const PROOFS_BUCKET = 'delegate-application-proofs';

const statusLabel: Record<string, string> = {
  pending: 'Pending review',
  accepted: 'Accepted',
  waitlisted: 'Waitlisted',
  rejected: 'Not accepted'
};

const statusTone: Record<string, string> = {
  pending: 'border-[#8A765C]/35 bg-[#8A765C]/10 text-[#6B563B]',
  accepted: 'border-[#2F6B34]/30 bg-[#2F6B34]/10 text-[#285A2E]',
  waitlisted: 'border-[#526E8A]/30 bg-[#526E8A]/10 text-[#3D5B78]',
  rejected: 'border-[#7C1E21]/25 bg-[#7C1E21]/5 text-[#7C1E21]'
};

function formatDate(value: string): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatFileSize(value?: number): string {
  if (!value || value <= 0) return '';
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export const DelegateApplicationsReviewView: React.FC<{ sb: any; me: any }> = ({ sb, me }) => {
  const [rows, setRows] = useState<DelegateApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [openId, setOpenId] = useState('');
  const [proofs, setProofs] = useState<Record<string, SignedProof[]>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [proofLoadingId, setProofLoadingId] = useState('');
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: loadError } = await sb
      .from('delegate_applications')
      .select('*')
      .order('created_at', { ascending: false });
    if (loadError) {
      setError(loadError.message || 'Could not load delegate applications.');
      setRows([]);
    } else {
      setRows((data || []) as DelegateApplication[]);
    }
    setLoading(false);
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter(row => {
      const matchesStatus = statusFilter === 'all' || row.status === statusFilter;
      const matchesQuery =
        !needle ||
        [row.full_name, row.email, row.school, row.grade, row.phone]
          .filter(Boolean)
          .some(value => String(value).toLowerCase().includes(needle));
      return matchesStatus && matchesQuery;
    });
  }, [rows, query, statusFilter]);

  const counts = useMemo(() => ({
    total: rows.length,
    pending: rows.filter(row => row.status === 'pending').length,
    accepted: rows.filter(row => row.status === 'accepted').length,
    waitlisted: rows.filter(row => row.status === 'waitlisted').length
  }), [rows]);

  const loadProofs = async (row: DelegateApplication) => {
    const files = Array.isArray(row.proof_files) ? row.proof_files : [];
    if (!files.length) {
      setProofs(previous => ({ ...previous, [row.id]: [] }));
      return;
    }
    setProofLoadingId(row.id);
    const signed: SignedProof[] = [];
    for (const file of files) {
      if (!file?.path) continue;
      const { data, error: signError } = await sb.storage
        .from(PROOFS_BUCKET)
        .createSignedUrl(file.path, 3600);
      if (!signError && data?.signedUrl) {
        signed.push({ ...file, url: data.signedUrl });
      }
    }
    setProofs(previous => ({ ...previous, [row.id]: signed }));
    setProofLoadingId('');
  };

  const toggleOpen = async (row: DelegateApplication) => {
    if (openId === row.id) {
      setOpenId('');
      return;
    }
    setOpenId(row.id);
    if (!Object.prototype.hasOwnProperty.call(proofs, row.id)) {
      await loadProofs(row);
    }
  };

  const updateStatus = async (
    row: DelegateApplication,
    nextStatus: DelegateApplication['status']
  ) => {
    setError('');
    setMessage('');
    setBusyId(row.id);
    const decisionNote = (notes[row.id] ?? row.decision_note ?? '').trim();
    const { error: updateError } = await sb
      .from('delegate_applications')
      .update({
        status: nextStatus,
        decision_note: decisionNote,
        decided_by: nextStatus === 'pending' ? null : (me?.id || null),
        decided_at: nextStatus === 'pending' ? null : new Date().toISOString()
      })
      .eq('id', row.id);
    if (updateError) {
      setError(updateError.message || 'Could not update the application decision.');
    } else {
      setMessage(`${row.full_name}: ${statusLabel[nextStatus]}.`);
      await load();
    }
    setBusyId('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2F6B34]">Admissions · Delegate track</p>
          <h2 className="mt-1 font-['Cinzel',serif] text-2xl font-semibold text-[#1A1217]">Delegate Applications</h2>
          <p className="mt-1 text-sm text-[#6D625D]">Review applicant details, ranked committee choices, experience, and private supporting files.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-10 items-center gap-2 border border-[#1A1217]/20 bg-[#FAF6EE] px-4 text-xs font-semibold uppercase tracking-wider text-[#1A1217] transition hover:border-[#2F6B34] disabled:opacity-50">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Applications received', value: counts.total },
          { label: 'Pending review', value: counts.pending },
          { label: 'Accepted', value: counts.accepted },
          { label: 'Waitlisted', value: counts.waitlisted }
        ].map(item => (
          <div key={item.label} className="border border-[#1A1217]/12 bg-[#FAF6EE] px-4 py-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6D625D]">{item.label}</p>
            <p className="mt-2 font-['Cinzel',serif] text-3xl font-semibold tabular-nums text-[#1A1217]">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 border border-[#1A1217]/12 bg-[#FAF6EE] p-3 sm:flex-row">
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6D625D]" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, email, school, or phone" className="min-h-11 w-full border border-[#1A1217]/15 bg-white pl-9 pr-3 text-sm text-[#1A1217] outline-none focus:border-[#2F6B34]" />
        </label>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="min-h-11 border border-[#1A1217]/15 bg-white px-3 text-sm text-[#1A1217] outline-none focus:border-[#2F6B34]">
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="accepted">Accepted</option>
          <option value="waitlisted">Waitlisted</option>
          <option value="rejected">Not accepted</option>
        </select>
      </div>

      {error ? <div role="alert" className="border border-[#7C1E21]/25 bg-[#7C1E21]/5 px-4 py-3 text-sm text-[#7C1E21]">{error}</div> : null}
      {message ? <div role="status" className="border border-[#2F6B34]/25 bg-[#2F6B34]/5 px-4 py-3 text-sm text-[#285A2E]">{message}</div> : null}

      {loading ? (
        <div className="border border-[#1A1217]/12 bg-[#FAF6EE] p-8 text-center text-sm text-[#6D625D]">Loading delegate applications…</div>
      ) : visibleRows.length === 0 ? (
        <div className="border border-dashed border-[#1A1217]/20 bg-[#FAF6EE] p-10 text-center">
          <p className="font-['Cinzel',serif] text-lg font-semibold text-[#1A1217]">No applications found</p>
          <p className="mt-2 text-sm text-[#6D625D]">Applications will appear here after a delegate submits the public form.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleRows.map(row => {
            const isOpen = openId === row.id;
            const preferenceList = Array.isArray(row.committee_preferences) ? row.committee_preferences : [];
            const proofList = proofs[row.id] || [];
            return (
              <article key={row.id} className="border border-[#1A1217]/15 bg-[#FAF6EE]">
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-['Cinzel',serif] text-lg font-semibold text-[#1A1217]">{row.full_name}</h3>
                      <span className={`inline-flex border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${statusTone[row.status] || statusTone.pending}`}>{statusLabel[row.status] || row.status}</span>
                    </div>
                    <p className="mt-1 break-all text-sm text-[#51464A]">{row.email}</p>
                    <p className="mt-1 text-xs text-[#6D625D]">{row.school} · {row.grade} · Submitted {formatDate(row.created_at)}</p>
                  </div>
                  <button type="button" onClick={() => void toggleOpen(row)} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 border border-[#1A1217]/20 px-4 text-xs font-semibold uppercase tracking-wider text-[#1A1217] transition hover:border-[#2F6B34]">
                    {isOpen ? 'Close application' : 'Review application'}
                    {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                </div>

                {isOpen ? (
                  <div className="space-y-6 border-t border-[#1A1217]/12 p-4 sm:p-5">
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      <div><p className="text-[10px] font-semibold uppercase tracking-wider text-[#6D625D]">Mobile number</p><p className="mt-1 text-sm text-[#1A1217]" dir="ltr">{row.phone}</p></div>
                      <div><p className="text-[10px] font-semibold uppercase tracking-wider text-[#6D625D]">Date of birth</p><p className="mt-1 text-sm text-[#1A1217]">{formatDate(row.date_of_birth)}</p></div>
                      <div><p className="text-[10px] font-semibold uppercase tracking-wider text-[#6D625D]">Emergency contact</p><p className="mt-1 text-sm text-[#1A1217]">{row.emergency_contact_name}</p><p className="text-sm text-[#51464A]" dir="ltr">{row.emergency_contact_phone}</p></div>
                    </div>

                    <div className="grid gap-5 lg:grid-cols-2">
                      <section className="border border-[#1A1217]/10 bg-white/65 p-4">
                        <h4 className="font-['Cinzel',serif] text-sm font-semibold">Previous experience</h4>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#51464A]">{row.past_experience}</p>
                      </section>
                      <section className="border border-[#1A1217]/10 bg-white/65 p-4">
                        <h4 className="font-['Cinzel',serif] text-sm font-semibold">Skills to develop</h4>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#51464A]">{row.skills_to_develop}</p>
                      </section>
                    </div>

                    <section>
                      <h4 className="font-['Cinzel',serif] text-sm font-semibold">Committee preferences</h4>
                      <ol className="mt-3 grid gap-2 sm:grid-cols-3">
                        {[0, 1, 2].map(index => (
                          <li key={index} className="border border-[#1A1217]/10 bg-white/65 p-3">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#2F6B34]">Preference {index + 1}</p>
                            <p className="mt-1 text-sm font-semibold text-[#1A1217]">{preferenceList[index]?.name || 'Not recorded'}</p>
                          </li>
                        ))}
                      </ol>
                    </section>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="border border-[#1A1217]/10 bg-white/65 p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6D625D]">Pre-conference training</p>
                        <p className="mt-1 text-sm font-semibold text-[#1A1217]">{row.pre_conference_training ? 'Yes — would benefit' : 'No'}</p>
                      </div>
                      <div className="border border-[#1A1217]/10 bg-white/65 p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6D625D]">Supporting proof</p>
                        <p className="mt-1 text-sm text-[#51464A]">{Array.isArray(row.proof_files) ? row.proof_files.length : 0} file(s) attached</p>
                      </div>
                    </div>

                    <section>
                      <h4 className="font-['Cinzel',serif] text-sm font-semibold">Private supporting documents</h4>
                      {proofLoadingId === row.id ? <p className="mt-2 text-sm text-[#6D625D]">Preparing secure file links…</p> : null}
                      {proofList.length === 0 && proofLoadingId !== row.id ? (
                        <p className="mt-2 text-sm text-[#6D625D]">No supporting files were attached.</p>
                      ) : (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {proofList.map((file, index) => (
                            <div key={file.path || index} className="flex items-center justify-between gap-3 border border-[#1A1217]/10 bg-white/65 p-3">
                              <div className="flex min-w-0 items-center gap-2">
                                <FileText size={17} className="shrink-0 text-[#2F6B34]" />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-[#1A1217]">{file.name || 'Supporting file'}</p>
                                  <p className="text-xs text-[#6D625D]">{formatFileSize(file.size)}</p>
                                </div>
                              </div>
                              <a href={file.url} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#2F6B34] no-underline hover:underline">Open <ExternalLink size={12} /></a>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="border-t border-[#1A1217]/12 pt-5">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-[#51464A]">
                        Secretariat decision note
                        <textarea value={notes[row.id] ?? row.decision_note ?? ''} onChange={e => setNotes(previous => ({ ...previous, [row.id]: e.target.value }))} maxLength={2500} rows={3} placeholder="Optional internal decision note…" className="mt-2 w-full border border-[#1A1217]/15 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-[#1A1217] outline-none focus:border-[#2F6B34]" />
                      </label>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button type="button" disabled={busyId === row.id || row.status === 'accepted'} onClick={() => void updateStatus(row, 'accepted')} className="min-h-10 border border-[#2F6B34]/35 bg-[#2F6B34]/10 px-4 text-xs font-semibold uppercase tracking-wider text-[#285A2E] transition hover:bg-[#2F6B34]/15 disabled:opacity-50">Accept</button>
                        <button type="button" disabled={busyId === row.id || row.status === 'waitlisted'} onClick={() => void updateStatus(row, 'waitlisted')} className="min-h-10 border border-[#526E8A]/35 bg-[#526E8A]/10 px-4 text-xs font-semibold uppercase tracking-wider text-[#3D5B78] transition hover:bg-[#526E8A]/15 disabled:opacity-50">Waitlist</button>
                        <button type="button" disabled={busyId === row.id || row.status === 'rejected'} onClick={() => void updateStatus(row, 'rejected')} className="min-h-10 border border-[#7C1E21]/25 bg-[#7C1E21]/5 px-4 text-xs font-semibold uppercase tracking-wider text-[#7C1E21] transition hover:bg-[#7C1E21]/10 disabled:opacity-50">Not accepted</button>
                        {row.status !== 'pending' ? <button type="button" disabled={busyId === row.id} onClick={() => void updateStatus(row, 'pending')} className="min-h-10 border border-[#1A1217]/20 px-4 text-xs font-semibold uppercase tracking-wider text-[#51464A] disabled:opacity-50">Return to pending</button> : null}
                      </div>
                    </section>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DelegateApplicationsReviewView;
