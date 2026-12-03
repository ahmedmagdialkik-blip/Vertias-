import React, { useEffect, useRef, useState } from 'react';
import {
  buildApplicationInsertPayloads,
  buildTrackProofStoragePath,
  countFormWords,
  createEmptyValues,
  isLikelyAbbreviatedSchool,
  validateApplicationConfigForm,
  validateFieldFiles,
  type ApplicationFieldConfig,
  type ApplicationTrackConfig,
  type ApplicationTrackId,
  type UploadedProofMeta
} from '../../utils/applicationConfigs';
import { formatVolunteerFileSize } from '../../utils/volunteerApplicationLogic';

const PROOFS_BUCKET = 'application-proofs';

interface LocalProofFile {
  id: string;
  file: File;
  previewUrl: string | null;
}

export interface SwitchTrackLink {
  id: ApplicationTrackId;
  label: string;
}

interface ApplicationFormProps {
  sb: any;
  config: ApplicationTrackConfig;
  switchTracks?: readonly SwitchTrackLink[];
  onSwitchTrack?: (track: ApplicationTrackId) => void;
}

function makeSubmissionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function isSchemaMismatchError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '').toLowerCase();
  if (code === 'PGRST204' || code === '42703') return true;
  if (code === '23514' && msg.includes('grade')) return true;
  if (msg.includes('column') && (msg.includes('schema cache') || msg.includes('does not exist'))) {
    return true;
  }
  return false;
}

export const ApplicationForm: React.FC<ApplicationFormProps> = ({
  sb,
  config,
  switchTracks = [],
  onSwitchTrack
}) => {
  const [values, setValues] = useState<Record<string, string>>(() => createEmptyValues(config));
  const [filesByField, setFilesByField] = useState<Record<string, LocalProofFile[]>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dragFieldId, setDragFieldId] = useState<string | null>(null);
  const [honeypot, setHoneypot] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [uploadPct, setUploadPct] = useState(0);
  const [done, setDone] = useState<{ name: string; email: string; proofCount: number } | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    document.title = config.pageTitle;
    setValues(createEmptyValues(config));
    setFilesByField(prev => {
      Object.values(prev).forEach(list => {
        list.forEach(item => {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        });
      });
      return {};
    });
    setFieldErrors({});
    setErr('');
    setDone(null);
  }, [config]);

  useEffect(() => {
    return () => {
      Object.values(filesByField).forEach(list => {
        list.forEach(item => {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        });
      });
    };
  }, [filesByField]);

  const setFieldValue = (fieldId: string, nextValue: string) => {
    setErr('');
    setFieldErrors(prev => {
      if (!prev[fieldId]) return prev;
      const copy = { ...prev };
      delete copy[fieldId];
      return copy;
    });
    setValues(prev => ({ ...prev, [fieldId]: nextValue }));
  };

  const addSelectedFiles = (field: ApplicationFieldConfig, incomingList: FileList | File[] | null) => {
    if (!incomingList || incomingList.length === 0) return;
    setErr('');
    const current = filesByField[field.id] || [];
    const incoming = Array.from(incomingList);
    const combined = [...current.map(x => x.file), ...incoming];
    const check = validateFieldFiles(field, combined);
    if (!check.valid) {
      const msg = check.error || 'Unsupported file selection.';
      setErr(msg);
      setFieldErrors(prev => ({ ...prev, [field.id]: msg }));
      return;
    }

    const additions: LocalProofFile[] = incoming.map(file => ({
      id: makeSubmissionId(),
      file,
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null
    }));

    setFieldErrors(prev => {
      if (!prev[field.id]) return prev;
      const copy = { ...prev };
      delete copy[field.id];
      return copy;
    });
    setFilesByField(prev => ({
      ...prev,
      [field.id]: [...(prev[field.id] || []), ...additions]
    }));
  };

  const removeFile = (fieldId: string, fileId: string) => {
    setErr('');
    setFilesByField(prev => {
      const list = prev[fieldId] || [];
      const target = list.find(item => item.id === fileId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return {
        ...prev,
        [fieldId]: list.filter(item => item.id !== fileId)
      };
    });
  };

  const resetForm = () => {
    Object.values(filesByField).forEach(list => {
      list.forEach(item => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    });
    setFilesByField({});
    setValues(createEmptyValues(config));
    setFieldErrors({});
    setErr('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (honeypot) return;

    const rawFilesMap: Record<string, File[]> = {};
    for (const field of config.fields) {
      if (field.type === 'file') {
        rawFilesMap[field.id] = (filesByField[field.id] || []).map(item => item.file);
      }
    }

    const check = validateApplicationConfigForm(config, values, rawFilesMap);
    if (!check.valid) {
      setFieldErrors(check.fieldErrors);
      setErr(check.summaryError || 'Please complete all required fields before submitting.');
      const firstInvalidField = config.fields.find(f => check.fieldErrors[f.id]);
      if (firstInvalidField) {
        const el = document.getElementById(`${config.slug}-${firstInvalidField.id}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    const allProofFiles = Object.values(rawFilesMap).flat();
    setBusy(true);
    setErr('');
    setFieldErrors({});
    setUploadPct(allProofFiles.length > 0 ? 5 : 40);
    setUploadStatus(
      allProofFiles.length > 0
        ? `Uploading attachment 1 of ${allProofFiles.length}...`
        : `Submitting ${config.title}...`
    );

    const uploadedMeta: UploadedProofMeta[] = [];
    try {
      const submissionId = makeSubmissionId();

      for (let i = 0; i < allProofFiles.length; i++) {
        const file = allProofFiles[i];
        setUploadStatus(`Uploading file ${i + 1} of ${allProofFiles.length}: ${file.name}`);
        const storagePath = buildTrackProofStoragePath(config.storagePrefix, submissionId, i, file.name);
        const { error: upErr } = await sb.storage.from(PROOFS_BUCKET).upload(storagePath, file, {
          cacheControl: '3600',
          upsert: false,
          contentType: file.type || undefined
        });
        if (upErr) {
          throw new Error(`Could not upload "${file.name}": ${upErr.message}`);
        }
        uploadedMeta.push({
          name: file.name,
          path: storagePath,
          size: file.size,
          mimeType: file.type || 'application/octet-stream'
        });
        setUploadPct(Math.round(((i + 1) / allProofFiles.length) * 85));
      }

      setUploadStatus(`Submitting ${config.kicker} application...`);
      setUploadPct(92);

      const { primary, legacyFallback } = buildApplicationInsertPayloads(
        config,
        submissionId,
        values,
        uploadedMeta
      );

      let { error: insErr } = await sb.from('applications').insert(primary);
      if (insErr && isSchemaMismatchError(insErr)) {
        const retry = await sb.from('applications').insert(legacyFallback);
        insErr = retry.error;
      }

      if (insErr) {
        if (insErr.code === '23505') {
          throw new Error(
            `An application with this email for the ${config.kicker} has already been submitted.`
          );
        }
        throw new Error(insErr.message || 'Unable to save your application.');
      }

      setUploadPct(100);
      setDone({
        name: (values.full_name || '').trim(),
        email: (values.email || '').trim().toLowerCase(),
        proofCount: uploadedMeta.length
      });
    } catch (ex: unknown) {
      if (uploadedMeta.length > 0) {
        await sb.storage.from(PROOFS_BUCKET).remove(uploadedMeta.map(item => item.path));
      }
      const message =
        ex instanceof Error ? ex.message : 'Something went wrong while submitting. Please try again.';
      setErr(message);
    } finally {
      setBusy(false);
      setUploadStatus('');
    }
  };

  const renderTopBar = () => (
    <div className="apply-top">
      <a className="brand-link" href="/">Veritas MUN</a>
      <div className="apply-top-links">
        {onSwitchTrack &&
          switchTracks.map(item => (
            <button
              key={item.id}
              type="button"
              className="back-link"
              onClick={() => onSwitchTrack(item.id)}
            >
              {item.label}
            </button>
          ))}
        <a className="back-link" href="/">&larr; Back to Veritas MUN</a>
      </div>
    </div>
  );

  if (done) {
    return (
      <div className="apply-shell">
        {renderTopBar()}
        <div className="apply-card" style={{ maxWidth: 680 }}>
          <div className="apply-status-open">
            <span className="apply-status-dot" aria-hidden="true" />
            {config.statusOpenLabel}
          </div>
          <p className="apply-kicker">Application Received</p>
          <h1 className="apply-title">Thank you, {done.name}.</h1>
          <p className="apply-sub">
            Your {config.kicker} application
            {done.proofCount > 0
              ? ` and ${done.proofCount} attached ${done.proofCount === 1 ? 'file' : 'files'}`
              : ''}{' '}
            under <b>{done.email}</b> have been recorded for review by the {config.reviewerLabel} and
            the Executive Board.
          </p>
          <div className="toolbar" style={{ marginTop: 24 }}>
            <a className="btn" href="/">Back to Veritas MUN</a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="apply-shell">
      {renderTopBar()}

      <form className="apply-card" onSubmit={submit} noValidate>
        <div className="apply-head">
          <div className="apply-status-open">
            <span className="apply-status-dot" aria-hidden="true" />
            {config.statusOpenLabel}
          </div>
          <p className="apply-kicker">{config.kicker}</p>
          <h1 className="apply-title">{config.title}</h1>
          <p className="apply-sub">{config.subtitle}</p>
        </div>

        {config.fields.map((field, index) => {
          const qNum = index + 1;
          const fieldId = `${config.slug}-${field.id}`;
          const value = values[field.id] || '';
          const fieldErr = fieldErrors[field.id];

          if (field.type === 'radio') {
            const options = (field.options || []).map(opt =>
              typeof opt === 'string' ? { value: opt, label: opt } : opt
            );
            return (
              <fieldset
                key={field.id}
                id={fieldId}
                className={'choice-group' + (fieldErr ? ' has-err' : '')}
              >
                <legend>
                  <span className="vol-q-num">{qNum}.</span>
                  {field.label}
                  {field.required && (
                    <span className="req" aria-hidden="true">*</span>
                  )}
                </legend>
                {field.helperText && (
                  <p className="hint" style={{ marginTop: 4 }}>{field.helperText}</p>
                )}
                <div className="choices">
                  {options.map(opt => (
                    <label
                      key={opt.value}
                      className={'choice' + (value === opt.value ? ' is-on' : '')}
                    >
                      <input
                        type="radio"
                        name={fieldId}
                        value={opt.value}
                        checked={value === opt.value}
                        onChange={() => setFieldValue(field.id, opt.value)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
                {fieldErr && <div className="field-err" role="alert">{fieldErr}</div>}
              </fieldset>
            );
          }

          if (field.type === 'file') {
            const currentFiles = filesByField[field.id] || [];
            const maxFiles = field.maxFiles ?? 10;
            const dragActive = dragFieldId === field.id;

            return (
              <div key={field.id} className={'field' + (fieldErr ? ' has-err' : '')}>
                <label htmlFor={fieldId}>
                  <span className="vol-q-num">{qNum}.</span>
                  {field.label}
                  {field.required && <span className="req" aria-hidden="true">*</span>}
                </label>
                {field.helperText && <p className="hint">{field.helperText}</p>}
                <div
                  className={
                    'dropzone' + (dragActive ? ' is-drag' : '') + (fieldErr ? ' has-err' : '')
                  }
                  onDragOver={e => {
                    e.preventDefault();
                    setDragFieldId(field.id);
                  }}
                  onDragLeave={() => setDragFieldId(prev => (prev === field.id ? null : prev))}
                  onDrop={e => {
                    e.preventDefault();
                    setDragFieldId(null);
                    addSelectedFiles(field, e.dataTransfer.files);
                  }}
                >
                  <input
                    ref={el => {
                      fileInputRefs.current[field.id] = el;
                    }}
                    id={fieldId}
                    type="file"
                    multiple={field.multiple !== false}
                    accept={field.accept}
                    style={{ display: 'none' }}
                    onChange={e => {
                      addSelectedFiles(field, e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <p style={{ margin: '0 0 10px' }}>
                    Drag and drop files here, or browse from your device
                  </p>
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => fileInputRefs.current[field.id]?.click()}
                  >
                    Choose files ({currentFiles.length}/{maxFiles})
                  </button>
                </div>

                {currentFiles.length > 0 && (
                  <div className="proof-grid">
                    {currentFiles.map(item => (
                      <div className="proof-item" key={item.id}>
                        {item.previewUrl ? (
                          <img className="proof-thumb" src={item.previewUrl} alt={item.file.name} />
                        ) : (
                          <div className="proof-doc">
                            {item.file.name.split('.').pop()?.toUpperCase() || 'FILE'}
                          </div>
                        )}
                        <div className="proof-meta">
                          <strong>{item.file.name}</strong>
                          <br />
                          <span style={{ opacity: 0.72 }}>
                            {formatVolunteerFileSize(item.file.size)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn red"
                          style={{ padding: '6px 10px', minHeight: 36 }}
                          aria-label={`Remove ${item.file.name}`}
                          onClick={() => removeFile(field.id, item.id)}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {fieldErr && <div className="field-err" role="alert">{fieldErr}</div>}
              </div>
            );
          }

          if (field.type === 'textarea') {
            const wc = field.minWords ? countFormWords(value) : 0;
            const met = Boolean(field.minWords && wc >= field.minWords);
            return (
              <div key={field.id} className={'field' + (fieldErr ? ' has-err' : '')}>
                <div className="field-head">
                  <label htmlFor={fieldId}>
                    <span className="vol-q-num">{qNum}.</span>
                    {field.label}
                    {field.required && <span className="req" aria-hidden="true">*</span>}
                  </label>
                  {field.minWords ? (
                    <span className={'word-count' + (met ? ' is-met' : '')}>
                      {wc} / {field.minWords} words minimum
                    </span>
                  ) : null}
                </div>
                {field.helperText && <p className="hint">{field.helperText}</p>}
                <textarea
                  id={fieldId}
                  required={field.required}
                  value={value}
                  onChange={e => setFieldValue(field.id, e.target.value)}
                  placeholder={
                    field.placeholder ||
                    (field.minWords ? `Write at least ${field.minWords} words...` : '')
                  }
                  style={{ minHeight: field.minWords ? 126 : 96 }}
                  aria-invalid={Boolean(fieldErr)}
                />
                {fieldErr && <div className="field-err" role="alert">{fieldErr}</div>}
              </div>
            );
          }

          const showAbbrWarn = field.id === 'school' && isLikelyAbbreviatedSchool(value);

          return (
            <div key={field.id} className={'field' + (fieldErr ? ' has-err' : '')}>
              <label htmlFor={fieldId}>
                <span className="vol-q-num">{qNum}.</span>
                {field.label}
                {field.required && <span className="req" aria-hidden="true">*</span>}
              </label>
              {field.helperText && <p className="hint">{field.helperText}</p>}
              <input
                id={fieldId}
                type={field.type}
                required={field.required}
                value={value}
                onChange={e => setFieldValue(field.id, e.target.value)}
                placeholder={field.placeholder}
                autoComplete={field.autoComplete}
                aria-invalid={Boolean(fieldErr)}
              />
              {showAbbrWarn && (
                <div className="warn" role="status">
                  Please write out your full school name without abbreviations.
                </div>
              )}
              {fieldErr && <div className="field-err" role="alert">{fieldErr}</div>}
            </div>
          );
        })}

        <input
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={e => setHoneypot(e.target.value)}
          style={{ position: 'absolute', left: '-9999px' }}
          aria-hidden="true"
        />

        {err && (
          <div className="err" role="alert">
            {err}
          </div>
        )}

        {busy && (
          <div role="status" style={{ marginTop: 12 }}>
            <div>{uploadStatus || 'Submitting...'}</div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${uploadPct}%` }} />
            </div>
          </div>
        )}

        <div className="apply-actions">
          <button type="button" className="btn ghost" disabled={busy} onClick={resetForm}>
            Clear form
          </button>
          <button type="submit" className="btn" disabled={busy} aria-busy={busy}>
            {busy ? 'Submitting...' : config.submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
