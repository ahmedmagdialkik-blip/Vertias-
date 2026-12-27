import { useCallback, useEffect, useState } from 'react';
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ConfirmDialog,
  EmptyState,
  LoadingSkeleton,
  Modal,
  PageHeader,
  StatusBadge
} from './ui/UiPrimitives';
import { APPLE_EASE, AnimatedNotice, StaggerGroup, StaggerItem } from './ui/motion';

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  audience?: string | null;
  target_department?: string | null;
  created_at?: string;
}

const AUDIENCE_LABEL: Record<string, string> = {
  all: 'Whole team',
  heads: 'Department heads',
  department: 'Specific department'
};

export function AnnouncementsManagerView({
  sb,
  log
}: {
  sb: any;
  log: (action: string, details?: any) => any;
}) {
  const [rows, setRows] = useState<AnnouncementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<AnnouncementRow> | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AnnouncementRow | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await sb
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) setNotice({ kind: 'danger', text: error.message });
    else setRows((data || []) as AnnouncementRow[]);
    setLoading(false);
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCompose = () => {
    setEditing({ title: '', body: '', audience: 'all', target_department: '' });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const title = (editing.title || '').trim();
    const body = (editing.body || '').trim();
    if (!title || !body) {
      setNotice({ kind: 'danger', text: 'Title and message are required.' });
      return;
    }
    const payload: Record<string, any> = {
      title,
      body,
      audience: editing.audience || 'all'
    };
    if (editing.audience === 'department' && editing.target_department?.trim()) {
      payload.target_department = editing.target_department.trim();
    } else if ('target_department' in editing) {
      payload.target_department = null;
    }

    setSaving(true);
    const result = editing.id
      ? await sb.from('announcements').update(payload).eq('id', editing.id)
      : await sb.from('announcements').insert(payload);
    setSaving(false);

    if (result.error) {
      // Fallback if target_department column isn't present in an older schema
      if (/target_department/i.test(result.error.message || '')) {
        delete payload.target_department;
        const retry = editing.id
          ? await sb.from('announcements').update(payload).eq('id', editing.id)
          : await sb.from('announcements').insert(payload);
        if (retry.error) {
          setNotice({ kind: 'danger', text: retry.error.message });
          return;
        }
      } else {
        setNotice({ kind: 'danger', text: result.error.message });
        return;
      }
    }

    log(editing.id ? 'update announcements' : 'add announcements', {
      title,
      audience: payload.audience
    });
    setNotice({ kind: 'success', text: editing.id ? 'Announcement updated.' : 'Announcement published.' });
    setEditing(null);
    await load();
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setSaving(true);
    const { error } = await sb.from('announcements').delete().eq('id', pendingDelete.id);
    setSaving(false);
    if (error) {
      setNotice({ kind: 'danger', text: error.message });
    } else {
      log('delete announcements', { id: pendingDelete.id, title: pendingDelete.title });
      setNotice({ kind: 'success', text: 'Announcement deleted.' });
      await load();
    }
    setPendingDelete(null);
  };

  return (
    <StaggerGroup className="vmp-page">
      <StaggerItem>
        <PageHeader
          kicker="Communications"
          title="Announcements"
          subtitle="Publish updates to the entire team, department heads, or a specific department."
          actions={
            <button type="button" className="vmp-btn" onClick={openCompose}>
              <Plus size={15} />
              New Announcement
            </button>
          }
        />
      </StaggerItem>

      <AnimatedNotice notice={notice} onDismiss={() => setNotice(null)} />

      <StaggerItem>
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Megaphone size={20} />}
          title="No announcements yet"
          description="Published announcements appear immediately in team member dashboards."
          action={
            <button type="button" className="vmp-btn is-secondary" onClick={openCompose}>
              <Plus size={14} />
              Write first announcement
            </button>
          }
        />
      ) : (
        <div className="grid gap-3">
          <AnimatePresence initial={false}>
            {rows.map((item) => {
              const audienceKey = (item.audience || 'all').toLowerCase();
              const audienceText = AUDIENCE_LABEL[audienceKey] || item.audience || 'Whole team';
              return (
                <motion.article
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6, scale: 0.99 }}
                  transition={{ duration: 0.22, ease: APPLE_EASE }}
                  className="vmp-card vmp-card-pad"
                >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[15.5px] font-semibold text-[#1D1D1F]">{item.title}</h2>
                      <StatusBadge label={audienceText} tone={audienceKey === 'heads' ? 'accent' : 'neutral'} />
                      {item.target_department ? (
                        <StatusBadge label={item.target_department} tone="info" />
                      ) : null}
                    </div>
                    {item.created_at ? (
                      <p className="mt-1 text-[12px] text-[#86868B] tabular-nums">
                        {new Date(item.created_at).toLocaleString()}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      className="vmp-btn is-secondary is-sm"
                      onClick={() => setEditing({ ...item })}
                    >
                      <Pencil size={13} />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="vmp-btn is-danger-soft is-sm"
                      onClick={() => setPendingDelete(item)}
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#3A3A3C]">
                  {item.body}
                </p>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}
      </StaggerItem>

      <Modal
        open={Boolean(editing)}
        title={editing?.id ? 'Edit Announcement' : 'New Announcement'}
        subtitle="Team members see announcements in their Account workspace."
        onClose={() => { if (!saving) setEditing(null); }}
        footer={
          <>
            <button type="button" className="vmp-btn is-secondary" disabled={saving} onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="submit" form="vmp-announcement-form" className="vmp-btn" disabled={saving} aria-busy={saving}>
              {saving ? 'Saving...' : editing?.id ? 'Save changes' : 'Publish'}
            </button>
          </>
        }
      >
        {editing ? (
          <form id="vmp-announcement-form" onSubmit={handleSave} className="space-y-4">
            <div className="vmp-field">
              <label className="vmp-label">Title</label>
              <input
                className="vmp-input w-full"
                required
                placeholder="e.g. Briefing Schedule Updated"
                value={editing.title || ''}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="vmp-field">
                <label className="vmp-label">Audience</label>
                <select
                  className="vmp-select w-full"
                  value={editing.audience || 'all'}
                  onChange={(e) => setEditing({ ...editing, audience: e.target.value })}
                >
                  <option value="all">Whole team</option>
                  <option value="heads">Department heads</option>
                  <option value="department">Specific department</option>
                </select>
              </div>
              {editing.audience === 'department' ? (
                <div className="vmp-field">
                  <label className="vmp-label">Department</label>
                  <input
                    className="vmp-input w-full"
                    placeholder="e.g. Security, IT, Press"
                    value={editing.target_department || ''}
                    onChange={(e) => setEditing({ ...editing, target_department: e.target.value })}
                  />
                </div>
              ) : null}
            </div>
            <div className="vmp-field">
              <label className="vmp-label">Message</label>
              <textarea
                className="vmp-textarea w-full"
                required
                rows={5}
                placeholder="Write a clear update for your team..."
                value={editing.body || ''}
                onChange={(e) => setEditing({ ...editing, body: e.target.value })}
              />
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete announcement"
        description={pendingDelete ? `Delete "${pendingDelete.title}"? This action cannot be undone.` : ''}
        confirmLabel="Delete"
        busy={saving}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleDelete()}
      />
    </StaggerGroup>
  );
}
