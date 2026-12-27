import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Trash2, Users } from 'lucide-react';
import {
  ConfirmDialog,
  EmptyState,
  LoadingSkeleton,
  Modal,
  PageHeader,
  StatusBadge
} from './ui/UiPrimitives';

interface TeamCardRow {
  id: string;
  sort_order: number;
  full_name: string;
  title: string;
  photo_url?: string | null;
  visible: boolean;
}

export function TeamCardsManagerView({
  sb,
  log
}: {
  sb: any;
  log: (action: string, details?: any) => any;
}) {
  const [rows, setRows] = useState<TeamCardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<TeamCardRow> | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<TeamCardRow | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await sb
      .from('team_cards')
      .select('*')
      .order('sort_order', { ascending: true });
    if (error) setNotice({ kind: 'danger', text: error.message });
    else setRows((data || []) as TeamCardRow[]);
    setLoading(false);
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const openAdd = () => {
    const nextOrder = rows.length ? Math.max(...rows.map((r) => Number(r.sort_order) || 0)) + 1 : 1;
    setEditing({
      sort_order: nextOrder,
      full_name: '',
      title: '',
      photo_url: '',
      visible: true
    });
  };

  const toggleVisible = async (row: TeamCardRow) => {
    const next = !row.visible;
    const { error } = await sb.from('team_cards').update({ visible: next }).eq('id', row.id);
    if (error) {
      setNotice({ kind: 'danger', text: error.message });
      return;
    }
    log('update team_cards', { id: row.id, field: 'visible', value: next });
    setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, visible: next } : r)));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const fullName = (editing.full_name || '').trim();
    const title = (editing.title || '').trim();
    if (!fullName || !title) {
      setNotice({ kind: 'danger', text: 'Name and title are required.' });
      return;
    }
    const payload = {
      sort_order: Number(editing.sort_order) || 0,
      full_name: fullName,
      title,
      photo_url: (editing.photo_url || '').trim(),
      visible: editing.visible !== false
    };

    setSaving(true);
    const result = editing.id
      ? await sb.from('team_cards').update(payload).eq('id', editing.id)
      : await sb.from('team_cards').insert(payload);
    setSaving(false);

    if (result.error) {
      setNotice({ kind: 'danger', text: result.error.message });
      return;
    }
    log(editing.id ? 'update team_cards' : 'add team_cards', { full_name: fullName });
    setNotice({ kind: 'success', text: editing.id ? 'Team card updated.' : 'Team card added.' });
    setEditing(null);
    await load();
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setSaving(true);
    const { error } = await sb.from('team_cards').delete().eq('id', pendingDelete.id);
    setSaving(false);
    if (error) {
      setNotice({ kind: 'danger', text: error.message });
    } else {
      log('delete team_cards', { id: pendingDelete.id });
      setNotice({ kind: 'success', text: 'Team card deleted.' });
      await load();
    }
    setPendingDelete(null);
  };

  return (
    <div className="vmp-page">
      <PageHeader
        kicker="Website Content"
        title="Team Cards"
        subtitle="Manage the Secretariat cards displayed on the public Veritas MUN website."
        actions={
          <button type="button" className="vmp-btn" onClick={openAdd}>
            <Plus size={15} />
            Add Card
          </button>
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

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Users size={20} />}
          title="No team cards configured"
          description="Add Secretariat members to display on the public website."
          action={
            <button type="button" className="vmp-btn is-secondary" onClick={openAdd}>
              <Plus size={14} />
              Add first card
            </button>
          }
        />
      ) : (
        <div className="vmp-table-wrap">
          <table className="vmp-table">
            <thead>
              <tr>
                <th className="w-16">Order</th>
                <th>Member</th>
                <th>Title</th>
                <th>Visibility</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const initials = (row.full_name || 'VM')
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join('')
                  .toUpperCase();
                return (
                  <tr key={row.id}>
                    <td className="tabular-nums text-[#6E6E73]">{row.sort_order}</td>
                    <td>
                      <div className="flex items-center gap-3">
                        {row.photo_url ? (
                          <img
                            src={row.photo_url}
                            alt={row.full_name}
                            className="h-9 w-9 rounded-full border border-black/10 object-cover bg-[#F0F0F3]"
                          />
                        ) : (
                          <span className="vmp-avatar" style={{ width: 36, height: 36 }}>
                            {initials}
                          </span>
                        )}
                        <span className="font-medium text-[#1D1D1F]">{row.full_name}</span>
                      </div>
                    </td>
                    <td className="text-[#6E6E73]">{row.title}</td>
                    <td>
                      <StatusBadge
                        label={row.visible ? 'Visible' : 'Hidden'}
                        tone={row.visible ? 'success' : 'neutral'}
                        dot
                      />
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          className="vmp-btn is-secondary is-sm"
                          onClick={() => void toggleVisible(row)}
                          title={row.visible ? 'Hide from website' : 'Show on website'}
                        >
                          {row.visible ? <EyeOff size={13} /> : <Eye size={13} />}
                          {row.visible ? 'Hide' : 'Show'}
                        </button>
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
                          aria-label={`Delete ${row.full_name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        title={editing?.id ? 'Edit Team Card' : 'Add Team Card'}
        subtitle="Changes are reflected on the public Secretariat section."
        onClose={() => { if (!saving) setEditing(null); }}
        footer={
          <>
            <button type="button" className="vmp-btn is-secondary" disabled={saving} onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="submit" form="vmp-teamcard-form" className="vmp-btn" disabled={saving} aria-busy={saving}>
              {saving ? 'Saving...' : editing?.id ? 'Save changes' : 'Add card'}
            </button>
          </>
        }
      >
        {editing ? (
          <form id="vmp-teamcard-form" onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="vmp-field sm:col-span-3">
                <label className="vmp-label">Full name</label>
                <input
                  className="vmp-input w-full"
                  required
                  value={editing.full_name || ''}
                  onChange={(e) => setEditing({ ...editing, full_name: e.target.value })}
                />
              </div>
              <div className="vmp-field">
                <label className="vmp-label">Order</label>
                <input
                  type="number"
                  className="vmp-input w-full tabular-nums"
                  value={editing.sort_order ?? 0}
                  onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="vmp-field">
              <label className="vmp-label">Title</label>
              <input
                className="vmp-input w-full"
                required
                placeholder="e.g. Secretary-General"
                value={editing.title || ''}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div className="vmp-field">
              <label className="vmp-label">Photo URL</label>
              <input
                className="vmp-input w-full"
                placeholder="https://..."
                value={editing.photo_url || ''}
                onChange={(e) => setEditing({ ...editing, photo_url: e.target.value })}
              />
              {editing.photo_url ? (
                <div className="mt-2 flex items-center gap-3 rounded-lg border border-black/8 bg-[#FBFBFD] p-2.5">
                  <img
                    src={editing.photo_url}
                    alt="Preview"
                    className="h-12 w-12 rounded-full object-cover border border-black/10"
                  />
                  <span className="text-[12px] text-[#6E6E73]">Photo preview</span>
                </div>
              ) : null}
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] font-medium text-[#1D1D1F]">
              <input
                type="checkbox"
                checked={editing.visible !== false}
                onChange={(e) => setEditing({ ...editing, visible: e.target.checked })}
                className="h-4 w-4 accent-[#6B1D2A]"
              />
              Visible on public website
            </label>
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete team card"
        description={pendingDelete ? `Delete the team card for ${pendingDelete.full_name}?` : ''}
        confirmLabel="Delete"
        busy={saving}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
