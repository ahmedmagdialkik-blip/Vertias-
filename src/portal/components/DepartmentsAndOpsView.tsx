import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Plus,
  RefreshCw
} from 'lucide-react';

interface DepartmentsViewProps {
  sb: any;
  me: any;
  log: (action: string, details?: Record<string, unknown>) => Promise<unknown> | unknown;
}

export const DepartmentsRegistryView: React.FC<DepartmentsViewProps> = ({ sb, log }) => {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newDept, setNewDept] = useState({ name: '', slug: '', category: 'conference', description: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    const { data, error } = await sb.from('departments').select('*').order('sort_order');
    if (error) setErr(error.message);
    else setRows(data || []);
    setLoading(false);
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleFlag = async (row: any, field: 'active' | 'registration_open' | 'head_review_enabled' | 'section_required') => {
    setErr('');
    setMsg('');
    const nextVal = !row[field];
    const { error } = await sb.from('departments').update({ [field]: nextVal }).eq('id', row.id);
    if (error) {
      setErr(error.message);
      return;
    }
    await log('department_updated', { department: row.name, field, value: nextVal });
    setMsg(`Updated ${row.name} (${field} = ${String(nextVal)}).`);
    await load();
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const cleanName = newDept.name.trim();
    const cleanSlug = (newDept.slug || cleanName).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (!cleanName || !cleanSlug) {
      setErr('Department name is required.');
      return;
    }
    const { error } = await sb.from('departments').insert({
      name: cleanName,
      slug: cleanSlug,
      category: newDept.category,
      description: newDept.description.trim(),
      sort_order: rows.length + 1
    });
    if (error) {
      setErr(error.message);
      return;
    }
    await log('department_created', { name: cleanName, slug: cleanSlug });
    setNewDept({ name: '', slug: '', category: 'conference', description: '' });
    setMsg(`Created department "${cleanName}".`);
    await load();
  };

  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p className="admin-kicker">TEAM &amp; GOVERNANCE / DEPARTMENTS</p>
          <h1>Departments Registry</h1>
          <p>Configure Veritas MUN departments, registration availability, Department Head review permissions, and Security gender sections.</p>
        </div>
        <button type="button" className="btn ghost" onClick={() => void load()}>
          <RefreshCw size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Refresh
        </button>
      </div>

      {msg && <div className="msg" role="status" style={{ fontWeight: 600 }}>{msg}</div>}
      {err && <div className="err" role="alert">{err}</div>}

      <form className="admin-panel" onSubmit={handleAdd}>
        <p className="admin-kicker">ADD DEPARTMENT</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
          <input required placeholder="Name (e.g. Academic Affairs)" value={newDept.name} onChange={e => setNewDept(p => ({ ...p, name: e.target.value }))} />
          <input placeholder="Slug (auto if blank)" value={newDept.slug} onChange={e => setNewDept(p => ({ ...p, slug: e.target.value }))} />
          <select value={newDept.category} onChange={e => setNewDept(p => ({ ...p, category: e.target.value }))}>
            <option value="secretariat">Secretariat</option>
            <option value="operations">Operations</option>
            <option value="applications">Applications</option>
            <option value="conference">Conference</option>
          </select>
          <input placeholder="Description" value={newDept.description} onChange={e => setNewDept(p => ({ ...p, description: e.target.value }))} />
        </div>
        <button type="submit" className="btn" style={{ marginTop: 10 }}>
          <Plus size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Add Department
        </button>
      </form>

      {loading ? (
        <div className="admin-panel">Loading departments...</div>
      ) : (
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Department</th>
                <th>Category</th>
                <th>Registration Open</th>
                <th>Head Review</th>
                <th>Section Required</th>
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  <td>
                    <Building2 size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                    <strong>{r.name}</strong>
                    <div style={{ fontSize: 12, opacity: 0.75 }}>{r.description}</div>
                  </td>
                  <td>{r.category}</td>
                  <td><input type="checkbox" checked={Boolean(r.registration_open)} onChange={() => void toggleFlag(r, 'registration_open')} /></td>
                  <td><input type="checkbox" checked={Boolean(r.head_review_enabled)} onChange={() => void toggleFlag(r, 'head_review_enabled')} /></td>
                  <td><input type="checkbox" checked={Boolean(r.section_required)} onChange={() => void toggleFlag(r, 'section_required')} /></td>
                  <td><input type="checkbox" checked={Boolean(r.active)} onChange={() => void toggleFlag(r, 'active')} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
