import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Pencil, Plus, Trash2, Upload, Users } from 'lucide-react';
import {
  ConfirmDialog,
  EmptyState,
  LoadingSkeleton,
  Modal,
  PageHeader,
  SearchInput,
  StatusBadge
} from './ui/UiPrimitives';

interface RosterRow {
  id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  department?: string | null;
  position?: string | null;
  make_admin?: boolean | null;
  account_role?: string | null;
  created_at?: string;
}

function parseCSV(t: string): string[][] {
  const rows: string[][] = [];
  let r: string[] = [];
  let c = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"' && t[i + 1] === '"') {
        c += '"';
        i++;
      } else if (ch === '"') q = false;
      else c += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      r.push(c);
      c = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      r.push(c);
      c = '';
      if (r.some((x) => x.trim())) rows.push(r);
      r = [];
    } else c += ch;
  }
  r.push(c);
  if (r.some((x) => x.trim())) rows.push(r);
  return rows;
}

export function RosterManagerView({
  sb,
  log
}: {
  sb: any;
  log: (action: string, details?: any) => any;
}) {
  const [rows, setRows] = useState<RosterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [notice, setNotice] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const [editing, setEditing] = useState<Partial<RosterRow> | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<RosterRow | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    records: Omit<RosterRow, 'id'>[];
    skipped: string[];
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await sb.from('roster').select('*').order('full_name');
    if (error) setNotice({ kind: 'danger', text: error.message });
    else setRows((data || []) as RosterRow[]);
    setLoading(false);
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.department?.trim()) set.add(r.department.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (departmentFilter !== 'all' && (r.department || '').trim() !== departmentFilter) {
        return false;
      }
      if (!q) return true;
      const hay = `${r.full_name} ${r.email} ${r.phone || ''} ${r.department || ''} ${r.position || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [rows, query, departmentFilter]);

  const openAdd = () => {
    setEditing({ full_name: '', email: '', phone: '', department: '', position: 'Member' });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const fullName = (editing.full_name || '').trim();
    const email = (editing.email || '').trim().toLowerCase();
    if (!fullName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setNotice({ kind: 'danger', text: 'Enter a valid full name and email address.' });
      return;
    }
    const payload = {
      full_name: fullName,
      email,
      phone: (editing.phone || '').trim(),
      department: (editing.department || '').trim(),
      position: (editing.position || '').trim() || 'Member'
    };

    setSaving(true);
    const result = editing.id
      ? await sb.from('roster').update(payload).eq('id', editing.id)
      : await sb.from('roster').insert(payload);
    setSaving(false);

    if (result.error) {
      setNotice({ kind: 'danger', text: result.error.message });
      return;
    }
    log(editing.id ? 'update roster' : 'add roster', { email, department: payload.department });
    setNotice({ kind: 'success', text: editing.id ? 'Roster record updated.' : 'Member added to roster.' });
    setEditing(null);
    await load();
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setSaving(true);
    const { error } = await sb.from('roster').delete().eq('id', pendingDelete.id);
    setSaving(false);
    if (error) {
      setNotice({ kind: 'danger', text: error.message });
    } else {
      log('delete roster', { id: pendingDelete.id, email: pendingDelete.email });
      setNotice({ kind: 'success', text: `Removed ${pendingDelete.full_name} from the roster.` });
      await load();
    }
    setPendingDelete(null);
  };

  const handleFileChange = async (file: File) => {
    const parsed = parseCSV(await file.text());
    if (!parsed.length) {
      setNotice({ kind: 'danger', text: 'The selected CSV file is empty.' });
      return;
    }
    const head = parsed[0].map((h) => h.trim().toLowerCase());
    const ix = (name: string) => head.indexOf(name);
    if (ix('email') < 0 || ix('full_name') < 0) {
      setNotice({
        kind: 'danger',
        text: 'CSV must include columns: full_name, email, phone, department, position.'
      });
      return;
    }
    const seen = new Set<string>();
    const skipped: string[] = [];
    const records: Omit<RosterRow, 'id'>[] = [];
    parsed.slice(1).forEach((r, i) => {
      const email = (r[ix('email')] || '').trim().toLowerCase();
      const name = (r[ix('full_name')] || '').trim();
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        skipped.push(`Row ${i + 2}`);
        return;
      }
      if (seen.has(email)) {
        skipped.push(`Row ${i + 2} (duplicate)`);
        return;
      }
      seen.add(email);
      records.push({
        full_name: name,
        email,
        phone: ix('phone') >= 0 ? (r[ix('phone')] || '').trim() : '',
        department: ix('department') >= 0 ? (r[ix('department')] || '').trim() : '',
        position: ix('position') >= 0 ? (r[ix('position')] || '').trim() || 'Member' : 'Member'
      });
    });

    if (!records.length) {
      setNotice({ kind: 'danger', text: 'No valid rows found in CSV file.' });
      return;
    }
    setPendingImport({ records, skipped });
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    setSaving(true);
    const { error } = await sb.from('roster').upsert(pendingImport.records, { onConflict: 'email' });
    setSaving(false);
    if (error) {
      setNotice({ kind: 'danger', text: error.message });
    } else {
      log('import roster', {
        count: pendingImport.records.length,
        skipped: pendingImport.skipped.length
      });
      setNotice({
        kind: 'success',
        text: `Imported ${pendingImport.records.length} roster record(s). Skipped: ${pendingImport.skipped.length}.`
      });
      await load();
    }
    setPendingImport(null);
  };

  const exportCsv = () => {
    const headers = ['full_name', 'email', 'phone', 'department', 'position'];
    const csv = [headers.join(',')]
      .concat(
        rows.map((r: any) =>
          headers.map((k) => '"' + String(r[k] ?? '').replace(/"/g, '""') + '"').join(',')
        )
      )
      .join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'veritas-roster.csv';
    a.click();
    log('export roster', { count: rows.length });
  };

  return (
    <div className="vmp-page">
      <PageHeader
        kicker="Team & Governance"
        title="Team Roster"
        subtitle="Approved personnel eligible to create a Veritas MUN portal account. Administrator access is controlled separately in Accounts & Roles."
        actions={
          <>
            <label className="vmp-btn is-secondary cursor-pointer">
              <Upload size={14} />
              Import CSV
              <input
                type="file"
                accept=".csv"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFileChange(file);
                  e.target.value = '';
                }}
              />
            </label>
            <button type="button" className="vmp-btn is-secondary" onClick={exportCsv}>
              <Download size={14} />
              Export CSV
            </button>
            <button type="button" className="vmp-btn" onClick={openAdd}>
              <Plus size={15} />
              Add Member
            </button>
          </>
        }
      />

      {notice ? (
        <div
          role={notice.kind === 'danger' ? 'alert' : 'status'}
          className={`vmp-alert ${notice.kind === 'danger' ? 'is-danger' : 'is-success'}`}
        >
          <span className="flex-1">{notice.text}</span>
          <button
            type="button"
            className="border-0 bg-transparent text-current opacity-70 hover:opacity-100 cursor-pointer"
            onClick={() => setNotice(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="vmp-card vmp-card-pad flex flex-wrap items-center gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search name, email, phone, or position..."
          ariaLabel="Search roster"
        />
        <select
          className="vmp-select min-w-[180px]"
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          aria-label="Filter by department"
        >
          <option value="all">All departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <span className="text-[12.5px] text-[#6E6E73] tabular-nums whitespace-nowrap">
          {filtered.length} of {rows.length}
        </span>
      </div>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users size={20} />}
          title="No roster records found"
          description={query || departmentFilter !== 'all' ? 'Try clearing your search or department filter.' : 'Add team members individually or import a CSV roster sheet.'}
          action={
            <button type="button" className="vmp-btn is-secondary" onClick={openAdd}>
              <Plus size={14} />
              Add Member
            </button>
          }
        />
      ) : (
        <div className="vmp-table-wrap">
          <table className="vmp-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Department</th>
                <th>Position</th>
                <th>Phone</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id}>
                  <td className="font-medium text-[#1D1D1F]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{row.full_name}</span>
                      {row.make_admin ? <StatusBadge label="Admin flag" tone="accent" /> : null}
                    </div>
                  </td>
                  <td className="text-[#6E6E73]">{row.email}</td>
                  <td>{row.department ? <StatusBadge label={row.department} /> : <span className="text-[#86868B]">—</span>}</td>
                  <td>{row.position || 'Member'}</td>
                  <td className="text-[#6E6E73] tabular-nums" dir="ltr">{row.phone || '—'}</td>
                  <td>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        className="vmp-btn is-secondary is-sm"
                        onClick={() => setEditing({ ...row })}
                      >
                        <Pencil size={13} />
                        Edit
                      </button>
                      <button
                        type="button"
                        className="vmp-btn is-danger-soft is-sm"
                        onClick={() => setPendingDelete(row)}
                        aria-label={`Remove ${row.full_name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        title={editing?.id ? 'Edit Roster Member' : 'Add Roster Member'}
        subtitle="Roster entries authorize direct team account creation using the listed email."
        onClose={() => { if (!saving) setEditing(null); }}
        footer={
          <>
            <button type="button" className="vmp-btn is-secondary" disabled={saving} onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="submit" form="vmp-roster-form" className="vmp-btn" disabled={saving} aria-busy={saving}>
              {saving ? 'Saving...' : editing?.id ? 'Save changes' : 'Add member'}
            </button>
          </>
        }
      >
        {editing ? (
          <form id="vmp-roster-form" onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2">
            <div className="vmp-field sm:col-span-2">
              <label className="vmp-label">Full name</label>
              <input
                className="vmp-input w-full"
                required
                value={editing.full_name || ''}
                onChange={(e) => setEditing({ ...editing, full_name: e.target.value })}
              />
            </div>
            <div className="vmp-field sm:col-span-2">
              <label className="vmp-label">Email address</label>
              <input
                type="email"
                className="vmp-input w-full"
                required
                value={editing.email || ''}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
              />
            </div>
            <div className="vmp-field">
              <label className="vmp-label">Department</label>
              <input
                className="vmp-input w-full"
                placeholder="e.g. IT, HR, Security"
                value={editing.department || ''}
                onChange={(e) => setEditing({ ...editing, department: e.target.value })}
              />
            </div>
            <div className="vmp-field">
              <label className="vmp-label">Position</label>
              <input
                className="vmp-input w-full"
                placeholder="e.g. Member, Head, Co-head"
                value={editing.position || ''}
                onChange={(e) => setEditing({ ...editing, position: e.target.value })}
              />
            </div>
            <div className="vmp-field sm:col-span-2">
              <label className="vmp-label">Phone (optional)</label>
              <input
                className="vmp-input w-full"
                dir="ltr"
                value={editing.phone || ''}
                onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
              />
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Remove roster member"
        description={
          pendingDelete
            ? `Remove ${pendingDelete.full_name} (${pendingDelete.email}) from the approved roster? This does not delete an existing login profile.`
            : ''
        }
        confirmLabel="Remove"
        busy={saving}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleDelete()}
      />

      <ConfirmDialog
        open={Boolean(pendingImport)}
        title="Import roster CSV"
        description={
          pendingImport
            ? `Upsert ${pendingImport.records.length} valid team record(s) into the roster? ${pendingImport.skipped.length} invalid or duplicate row(s) will be skipped.`
            : ''
        }
        confirmLabel="Import records"
        variant="primary"
        busy={saving}
        onCancel={() => setPendingImport(null)}
        onConfirm={() => void confirmImport()}
      />
    </div>
  );
}
