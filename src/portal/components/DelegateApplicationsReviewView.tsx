import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileText, RefreshCw, Users } from 'lucide-react';
import {
  Drawer,
  EmptyState,
  LoadingSkeleton,
  MetricStrip,
  PageHeader,
  SearchInput,
  SegmentedControl,
  StatusBadge,
  type BadgeTone
} from './ui/UiPrimitives';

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

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  waitlisted: 'Waitlisted',
  rejected: 'Declined'
};

const STATUS_TONE: Record<string, BadgeTone> = {
  pending: 'warning',
  accepted: 'success',
  waitlisted: 'info',
  rejected: 'danger'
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
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'accepted' | 'waitlisted' | 'rejected'>('all');
  const [selectedId, setSelectedId] = useState<string>('');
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

  const counts = useMemo(
    () => ({
      all: rows.length,
      pending: rows.filter((r) => r.status === 'pending').length,
      accepted: rows.filter((r) => r.status === 'accepted').length,
      waitlisted: rows.filter((r) => r.status === 'waitlisted').length,
      rejected: rows.filter((r) => r.status === 'rejected').length
    }),
    [rows]
  );

  const visibleRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesStatus = statusFilter === 'all' || row.status === statusFilter;
      const matchesQuery =
        !needle ||
        [row.full_name, row.email, row.school, row.grade, row.phone]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(needle));
      return matchesStatus && matchesQuery;
    });
  }, [rows, query, statusFilter]);

  const selected = rows.find((r) => r.id === selectedId) || null;

  const loadProofs = async (row: DelegateApplication) => {
    const files = Array.isArray(row.proof_files) ? row.proof_files : [];
    if (!files.length) {
      setProofs((previous) => ({ ...previous, [row.id]: [] }));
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
    setProofs((previous) => ({ ...previous, [row.id]: signed }));
    setProofLoadingId('');
  };

  const openRow = async (row: DelegateApplication) => {
    setSelectedId(row.id);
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
        decided_by: nextStatus === 'pending' ? null : me?.id || null,
        decided_at: nextStatus === 'pending' ? null : new Date().toISOString()
      })
      .eq('id', row.id);
    if (updateError) {
      setError(updateError.message || 'Could not update the application decision.');
    } else {
      setMessage(`${row.full_name}: ${STATUS_LABEL[nextStatus]}.`);
      await load();
    }
    setBusyId('');
  };

  const selectedPrefs = Array.isArray(selected?.committee_preferences)
    ? selected.committee_preferences
    : [];
  const selectedProofs = selected ? proofs[selected.id] || [] : [];

  return (
    <div className="vmp-page">
      <PageHeader
        kicker="Applications & HR"
        title="Delegate Applications"
        subtitle="Review delegate submissions, ranked committee preferences, experience, and private supporting files."
        actions={
          <button
            type="button"
            className="vmp-btn is-secondary"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      />

      <MetricStrip
        items={[
          { label: 'Total Received', value: counts.all },
          { label: 'Pending Review', value: counts.pending },
          { label: 'Accepted', value: counts.accepted },
          { label: 'Waitlisted', value: counts.waitlisted }
        ]}
      />

      <div className="vmp-card vmp-card-pad flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search name, email, school, or phone..."
            ariaLabel="Search delegate applications"
          />
          <SegmentedControl
            ariaLabel="Filter by decision status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'pending', label: 'Pending', count: counts.pending },
              { value: 'accepted', label: 'Accepted', count: counts.accepted },
              { value: 'waitlisted', label: 'Waitlisted', count: counts.waitlisted },
              { value: 'rejected', label: 'Declined', count: counts.rejected }
            ]}
          />
        </div>
      </div>

      {error ? <div role="alert" className="vmp-alert is-danger">{error}</div> : null}
      {message ? <div role="status" className="vmp-alert is-success">{message}</div> : null}

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : visibleRows.length === 0 ? (
        <EmptyState
          icon={<Users size={20} />}
          title="No delegate applications found"
          description="Submitted delegate applications will appear here."
        />
      ) : (
        <div className="vmp-table-wrap">
          <table className="vmp-table">
            <thead>
              <tr>
                <th>Applicant</th>
                <th>School &amp; Grade</th>
                <th>1st Choice</th>
                <th>Status</th>
                <th>Submitted</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const firstChoice = Array.isArray(row.committee_preferences)
                  ? row.committee_preferences[0]?.name
                  : undefined;
                return (
                  <tr
                    key={row.id}
                    className="is-clickable"
                    onClick={() => void openRow(row)}
                  >
                    <td>
                      <div className="font-medium text-[#1D1D1F]">{row.full_name}</div>
                      <div className="text-[12px] text-[#6E6E73]">{row.email}</div>
                    </td>
                    <td>
                      <div>{row.school}</div>
                      <div className="text-[12px] text-[#6E6E73]">{row.grade}</div>
                    </td>
                    <td className="text-[#6E6E73]">{firstChoice || '—'}</td>
                    <td>
                      <StatusBadge
                        label={STATUS_LABEL[row.status] || row.status}
                        tone={STATUS_TONE[row.status] || 'neutral'}
                        dot
                      />
                    </td>
                    <td className="whitespace-nowrap text-[12.5px] text-[#6E6E73] tabular-nums">
                      {formatDate(row.created_at)}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="vmp-btn is-secondary is-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openRow(row);
                        }}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={Boolean(selected)}
        title={selected?.full_name || 'Application'}
        subtitle={selected ? `${selected.email} · Submitted ${formatDate(selected.created_at)}` : undefined}
        headerExtra={
          selected ? (
            <StatusBadge
              label={STATUS_LABEL[selected.status] || selected.status}
              tone={STATUS_TONE[selected.status] || 'neutral'}
              dot
            />
          ) : null
        }
        onClose={() => setSelectedId('')}
        footer={
          selected ? (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === selected.id || selected.status === 'accepted'}
                  onClick={() => void updateStatus(selected, 'accepted')}
                  className="vmp-btn"
                >
                  Accept
                </button>
                <button
                  type="button"
                  disabled={busyId === selected.id || selected.status === 'waitlisted'}
                  onClick={() => void updateStatus(selected, 'waitlisted')}
                  className="vmp-btn is-secondary"
                >
                  Waitlist
                </button>
                <button
                  type="button"
                  disabled={busyId === selected.id || selected.status === 'rejected'}
                  onClick={() => void updateStatus(selected, 'rejected')}
                  className="vmp-btn is-danger-soft"
                >
                  Decline
                </button>
              </div>
              {selected.status !== 'pending' ? (
                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => void updateStatus(selected, 'pending')}
                  className="vmp-btn is-subtle is-sm"
                >
                  Return to pending
                </button>
              ) : null}
            </div>
          ) : undefined
        }
      >
        {selected ? (
          <div className="space-y-5">
            <dl className="grid gap-3 rounded-xl border border-black/8 bg-[#FBFBFD] p-4 sm:grid-cols-2 m-0">
              <div>
                <dt className="text-[11.5px] font-medium text-[#6E6E73]">School &amp; Grade</dt>
                <dd className="mt-0.5 text-[13.5px] text-[#1D1D1F]">{selected.school} · {selected.grade}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-medium text-[#6E6E73]">Mobile</dt>
                <dd className="mt-0.5 text-[13.5px] text-[#1D1D1F] tabular-nums" dir="ltr">{selected.phone}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-medium text-[#6E6E73]">Date of Birth</dt>
                <dd className="mt-0.5 text-[13.5px] text-[#1D1D1F] tabular-nums">{formatDate(selected.date_of_birth)}</dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-medium text-[#6E6E73]">Pre-Conference Training</dt>
                <dd className="mt-0.5 text-[13.5px] text-[#1D1D1F]">{selected.pre_conference_training ? 'Yes — interested' : 'No'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11.5px] font-medium text-[#6E6E73]">Emergency Contact</dt>
                <dd className="mt-0.5 text-[13.5px] text-[#1D1D1F]">
                  {selected.emergency_contact_name} · <span dir="ltr" className="tabular-nums">{selected.emergency_contact_phone}</span>
                </dd>
              </div>
            </dl>

            <section>
              <h4 className="text-[12.5px] font-semibold text-[#1D1D1F] mb-2">Committee Preferences</h4>
              <ol className="m-0 list-none grid gap-2 sm:grid-cols-3 p-0">
                {[0, 1, 2].map((index) => (
                  <li key={index} className="rounded-lg border border-black/8 bg-[#FBFBFD] p-3">
                    <span className="text-[11px] font-medium text-[#6B1D2A]">Choice {index + 1}</span>
                    <div className="mt-0.5 text-[13px] font-medium text-[#1D1D1F]">
                      {selectedPrefs[index]?.name || '—'}
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section>
              <h4 className="text-[12.5px] font-semibold text-[#1D1D1F] mb-1.5">Previous Experience</h4>
              <p className="m-0 whitespace-pre-wrap rounded-lg border border-black/8 bg-[#FBFBFD] p-3.5 text-[13px] leading-relaxed text-[#3A3A3C]">
                {selected.past_experience || '—'}
              </p>
            </section>

            <section>
              <h4 className="text-[12.5px] font-semibold text-[#1D1D1F] mb-1.5">Skills to Develop</h4>
              <p className="m-0 whitespace-pre-wrap rounded-lg border border-black/8 bg-[#FBFBFD] p-3.5 text-[13px] leading-relaxed text-[#3A3A3C]">
                {selected.skills_to_develop || '—'}
              </p>
            </section>

            <section>
              <h4 className="text-[12.5px] font-semibold text-[#1D1D1F] mb-2">Supporting Documents</h4>
              {proofLoadingId === selected.id ? (
                <p className="m-0 text-[13px] text-[#6E6E73]">Preparing secure links...</p>
              ) : selectedProofs.length === 0 ? (
                <p className="m-0 text-[13px] text-[#6E6E73]">No files attached.</p>
              ) : (
                <div className="grid gap-2">
                  {selectedProofs.map((file, idx) => (
                    <div
                      key={file.path || idx}
                      className="flex items-center justify-between gap-3 rounded-lg border border-black/8 bg-[#FBFBFD] px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileText size={16} className="shrink-0 text-[#6B1D2A]" />
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-[#1D1D1F]">
                            {file.name || 'Supporting file'}
                          </div>
                          <div className="text-[11.5px] text-[#86868B]">{formatFileSize(file.size)}</div>
                        </div>
                      </div>
                      <a
                        href={file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="vmp-btn is-secondary is-sm"
                      >
                        Open
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <label className="vmp-label block mb-1.5" htmlFor="delegate-decision-note">
                Secretariat Decision Note
              </label>
              <textarea
                id="delegate-decision-note"
                className="vmp-textarea w-full"
                rows={3}
                maxLength={2500}
                placeholder="Optional internal note for the decision record..."
                value={notes[selected.id] ?? selected.decision_note ?? ''}
                onChange={(e) =>
                  setNotes((prev) => ({ ...prev, [selected.id]: e.target.value }))
                }
              />
            </section>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
};

export default DelegateApplicationsReviewView;
