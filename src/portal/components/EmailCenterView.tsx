import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Mail,
  RefreshCw,
  RotateCcw,
  Users
} from 'lucide-react';
import { buildGmailComposeUrl, interpolateEmailTemplate } from '../../utils/managementLogic';
import {
  DEFAULT_MAX_BCC_PER_BATCH,
  DEFAULT_MAX_GMAIL_URL_LENGTH,
  DEFAULT_SHARED_BODY,
  DEFAULT_SHARED_SUBJECT,
  buildGmailBccBatches,
  buildGroupBucket,
  getAuthorizedEmailGroups,
  mergeSelectedEmailGroups,
  renderSharedEmailTemplate,
  resolveActorTrackScope,
  type EmailRecipientGroupId,
  type GmailComposeBatch,
  type GroupBucketResult,
  type RawApplicationRow,
  type RawDelegateApplicationRow,
  type RawProfileRow
} from '../../utils/emailBatchLogic';
import { invokeEdgeFunction } from './invokeEdgeFunction';
import {
  EmptyState,
  LoadingSkeleton,
  MetricStrip,
  PageHeader,
  SearchInput,
  SectionCard,
  SegmentedControl,
  StatusBadge
} from './ui/UiPrimitives';
import { AnimatedNotice, StaggerGroup, StaggerItem } from './ui/motion';

interface EmailCenterViewProps {
  sb: any;
  me: any;
  log: (action: string, details?: Record<string, unknown>) => Promise<unknown> | unknown;
}

type EmailSubTab = 'compose' | 'failed' | 'sent' | 'templates';

const SOURCE_LABELS: Record<string, string> = {
  applications: 'Staff Applications',
  delegate_applications: 'Delegate Applications',
  profiles: 'Team Accounts'
};

export const EmailCenterView: React.FC<EmailCenterViewProps> = ({ sb, me, log }) => {
  const [subTab, setSubTab] = useState<EmailSubTab>('compose');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'danger' | 'warning'; text: string } | null>(null);

  // Real database sources (strictly scoped by role & RLS)
  const [applications, setApplications] = useState<RawApplicationRow[]>([]);
  const [delegateApps, setDelegateApps] = useState<RawDelegateApplicationRow[]>([]);
  const [profiles, setProfiles] = useState<RawProfileRow[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [confirmations, setConfirmations] = useState<any[]>([]);

  // Shared Gmail BCC composer state
  const authorizedGroups = useMemo(() => getAuthorizedEmailGroups(me), [me]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<EmailRecipientGroupId[]>([]);
  const [selectedTplKey, setSelectedTplKey] = useState('');
  const [subject, setSubject] = useState(DEFAULT_SHARED_SUBJECT);
  const [bodyText, setBodyText] = useState(DEFAULT_SHARED_BODY);
  const [recipientQuery, setRecipientQuery] = useState('');
  const [showBatchesPanel, setShowBatchesPanel] = useState(false);
  const [openedBatchIndexes, setOpenedBatchIndexes] = useState<number[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const batchesSectionRef = useRef<HTMLDivElement | null>(null);

  // Manual "Mark as Sent" note & template editor
  const [manualNoteById, setManualNoteById] = useState<Record<string, string>>({});
  const [editingTpl, setEditingTpl] = useState<any | null>(null);

  const needsApplications = useMemo(
    () => authorizedGroups.some(g => g.source === 'applications'),
    [authorizedGroups]
  );
  const needsDelegates = useMemo(
    () => authorizedGroups.some(g => g.source === 'delegate_applications'),
    [authorizedGroups]
  );
  const needsProfiles = useMemo(
    () => authorizedGroups.some(g => g.source === 'profiles'),
    [authorizedGroups]
  );
  const hasGlobalAppScope = useMemo(
    () => authorizedGroups.some(g => g.id === 'accepted_staff'),
    [authorizedGroups]
  );
  const hasGlobalProfileScope = useMemo(
    () => authorizedGroups.some(g => g.id === 'active_team'),
    [authorizedGroups]
  );
  const actorTrackScope = useMemo(() => resolveActorTrackScope(me), [me]);
  const actorDepartment = String(me?.department || '').trim();

  // Default to the first authorized accepted group when available
  useEffect(() => {
    if (authorizedGroups.length === 0) {
      setSelectedGroupIds([]);
      return;
    }
    setSelectedGroupIds(prev => {
      const validPrev = prev.filter(id => authorizedGroups.some(g => g.id === id));
      if (validPrev.length > 0) return validPrev;
      const preferred =
        authorizedGroups.find(g => g.id === 'accepted_staff') ||
        authorizedGroups.find(g => g.statusFilter === 'accepted') ||
        authorizedGroups[0];
      return preferred ? [preferred.id] : [];
    });
  }, [authorizedGroups]);

  const loadAll = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);

      try {
        const appQuery = needsApplications
          ? (() => {
              let q = sb
                .from('applications')
                .select('id, full_name, email, track, status')
                .order('created_at', { ascending: false });
              if (!hasGlobalAppScope && actorTrackScope) {
                q = q.eq('track', actorTrackScope);
              }
              return q;
            })()
          : Promise.resolve({ data: [], error: null });

        const delAppQuery = needsDelegates
          ? sb
              .from('delegate_applications')
              .select('id, full_name, email, status')
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [], error: null });

        const profileQuery = needsProfiles
          ? (() => {
              let q = sb
                .from('profiles')
                .select('id, full_name, email, department, role, active')
                .eq('active', true)
                .order('full_name');
              if (!hasGlobalProfileScope && actorDepartment) {
                q = q.eq('department', actorDepartment);
              }
              return q;
            })()
          : Promise.resolve({ data: [], error: null });

        const [appRes, delAppRes, profRes, tplRes, delRes, confRes] = await Promise.all([
          appQuery,
          delAppQuery,
          profileQuery,
          sb.from('email_templates').select('*').order('template_key'),
          sb.from('email_deliveries').select('*').order('created_at', { ascending: false }).limit(120),
          sb.from('email_manual_confirmations').select('*').order('confirmed_at', { ascending: false }).limit(60)
        ]);

        const errors: string[] = [];
        if (appRes.error) errors.push(`Applications: ${appRes.error.message}`);
        else setApplications(appRes.data || []);

        if (delAppRes.error) errors.push(`Delegates: ${delAppRes.error.message}`);
        else setDelegateApps(delAppRes.data || []);

        if (profRes.error) errors.push(`Team accounts: ${profRes.error.message}`);
        else setProfiles(profRes.data || []);

        if (!tplRes.error) setTemplates(tplRes.data || []);
        if (!delRes.error) setDeliveries(delRes.data || []);
        if (!confRes.error) setConfirmations(confRes.data || []);

        if (errors.length > 0) {
          setNotice({ kind: 'danger', text: errors.join(' · ') });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      sb,
      needsApplications,
      needsDelegates,
      needsProfiles,
      hasGlobalAppScope,
      hasGlobalProfileScope,
      actorTrackScope,
      actorDepartment
    ]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const bucketsById = useMemo(() => {
    const map = new Map<EmailRecipientGroupId, GroupBucketResult>();
    const sources = {
      applications,
      delegateApplications: delegateApps,
      profiles
    };
    for (const def of authorizedGroups) {
      map.set(def.id, buildGroupBucket(def, sources, actorDepartment));
    }
    return map;
  }, [authorizedGroups, applications, delegateApps, profiles, actorDepartment]);

  const mergedRecipients = useMemo(
    () => mergeSelectedEmailGroups(selectedGroupIds, bucketsById),
    [selectedGroupIds, bucketsById]
  );

  const primaryGroupLabel = useMemo(() => {
    if (selectedGroupIds.length === 1) {
      return authorizedGroups.find(g => g.id === selectedGroupIds[0])?.label || 'Veritas MUN';
    }
    if (selectedGroupIds.length > 1) return `${selectedGroupIds.length} Selected Groups`;
    return 'Veritas MUN';
  }, [selectedGroupIds, authorizedGroups]);

  const audienceFallbackName = useMemo(() => {
    if (selectedGroupIds.length === 1) {
      return authorizedGroups.find(g => g.id === selectedGroupIds[0])?.audienceFallbackName || 'Applicant';
    }
    return 'Recipient';
  }, [selectedGroupIds, authorizedGroups]);

  const resolvedSubject = useMemo(
    () =>
      renderSharedEmailTemplate(subject.trim(), {
        recipientCount: mergedRecipients.recipients.length,
        singleRecipientName: mergedRecipients.recipients[0]?.name,
        groupLabel: primaryGroupLabel,
        fallbackName: audienceFallbackName
      }),
    [subject, mergedRecipients.recipients, primaryGroupLabel, audienceFallbackName]
  );

  const resolvedBody = useMemo(
    () =>
      renderSharedEmailTemplate(bodyText, {
        recipientCount: mergedRecipients.recipients.length,
        singleRecipientName: mergedRecipients.recipients[0]?.name,
        groupLabel: primaryGroupLabel,
        fallbackName: audienceFallbackName
      }),
    [bodyText, mergedRecipients.recipients, primaryGroupLabel, audienceFallbackName]
  );

  const gmailBatches = useMemo(() => {
    if (mergedRecipients.recipients.length === 0 || !resolvedSubject.trim() || !resolvedBody.trim()) {
      return [];
    }
    return buildGmailBccBatches({
      emails: mergedRecipients.recipients.map(r => r.email),
      subject: resolvedSubject,
      bodyText: resolvedBody,
      maxUrlLength: DEFAULT_MAX_GMAIL_URL_LENGTH,
      maxRecipientsPerBatch: DEFAULT_MAX_BCC_PER_BATCH
    });
  }, [mergedRecipients.recipients, resolvedSubject, resolvedBody]);

  // Reset batch open tracking whenever the recipients or draft content change
  useEffect(() => {
    setOpenedBatchIndexes([]);
  }, [selectedGroupIds, subject, bodyText]);

  const filteredPreviewRecipients = useMemo(() => {
    const q = recipientQuery.trim().toLowerCase();
    if (!q) return mergedRecipients.recipients;
    return mergedRecipients.recipients.filter(r =>
      `${r.name} ${r.email} ${r.groupLabel} ${r.track || ''} ${r.department || ''} ${r.status}`
        .toLowerCase()
        .includes(q)
    );
  }, [mergedRecipients.recipients, recipientQuery]);

  const sentDeliveries = useMemo(() => deliveries.filter(d => d.status === 'sent'), [deliveries]);
  const failedOrQueuedDeliveries = useMemo(
    () => deliveries.filter(d => d.status === 'failed' || d.status === 'queued'),
    [deliveries]
  );

  const canOpenSingleDirect =
    gmailBatches.length === 1 && !gmailBatches[0].exceedsUrlLimit;
  const composeDisabledReason =
    mergedRecipients.recipients.length === 0
      ? selectedGroupIds.length === 0
        ? 'Select at least one recipient group.'
        : 'No eligible recipients with valid email addresses in the selected group(s).'
      : !subject.trim()
        ? 'Enter an email subject before opening Gmail.'
        : !bodyText.trim()
          ? 'Enter a message body before opening Gmail.'
          : null;

  const toggleGroup = (id: EmailRecipientGroupId) => {
    setSelectedGroupIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const applySavedTemplate = (tplKey: string) => {
    setSelectedTplKey(tplKey);
    if (!tplKey) return;
    const found = templates.find(t => t.template_key === tplKey);
    if (!found) return;
    setSubject(String(found.subject || ''));
    setBodyText(String(found.body_text || ''));
    setNotice({ kind: 'success', text: `Loaded "${found.name}" into the shared composer.` });
  };

  const resetComposer = () => {
    setSelectedTplKey('');
    setSubject(DEFAULT_SHARED_SUBJECT);
    setBodyText(DEFAULT_SHARED_BODY);
    setNotice(null);
  };

  const copyText = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setNotice({ kind: 'success', text: `Copied ${label} to clipboard.` });
      window.setTimeout(() => {
        setCopiedKey(prev => (prev === key ? null : prev));
      }, 2000);
    } catch {
      setNotice({ kind: 'danger', text: `Could not copy ${label}. Select and copy it manually.` });
    }
  };

  const markBatchOpened = (batchIndex: number) => {
    setOpenedBatchIndexes(prev => (prev.includes(batchIndex) ? prev : [...prev, batchIndex]));
    setShowBatchesPanel(true);
    void log('email_gmail_bcc_draft_opened', {
      batch_index: batchIndex,
      total_batches: gmailBatches.length,
      recipient_count: mergedRecipients.recipients.length,
      groups: selectedGroupIds
    });
  };

  const handlePrepareBatchesClick = () => {
    if (composeDisabledReason) {
      setNotice({ kind: 'warning', text: composeDisabledReason });
      return;
    }
    setShowBatchesPanel(true);
    setNotice({
      kind: gmailBatches[0]?.exceedsUrlLimit ? 'warning' : 'success',
      text:
        gmailBatches.length > 1
          ? `Prepared ${gmailBatches.length} Gmail BCC drafts for ${mergedRecipients.recipients.length} unique recipients to stay within Gmail URL limits. Open each batch below, review, and press Send manually.`
          : gmailBatches[0]?.exceedsUrlLimit
            ? 'This draft exceeds Gmail’s safe URL length. Use Copy BCC, Copy Subject, and Copy Body below to paste it safely into Gmail without dropping any recipient.'
            : 'Draft ready below. Review in Gmail and press Send manually.'
    });
    window.setTimeout(() => {
      batchesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const handleRetry = async (deliveryId: string) => {
    setNotice(null);
    setBusy(true);
    try {
      const { data, error } = await invokeEdgeFunction<{ ok?: boolean }>(sb, 'veritas-email', {
        action: 'retry_delivery',
        delivery_id: deliveryId
      });
      if (error || !data?.ok) {
        setNotice({
          kind: 'danger',
          text: error || 'Retry failed. You can open the message in Gmail and mark it as sent manually.'
        });
      } else {
        setNotice({ kind: 'success', text: 'Email resent successfully.' });
      }
      await loadAll(true);
    } finally {
      setBusy(false);
    }
  };

  const handleMarkManuallySent = async (deliveryId: string) => {
    setNotice(null);
    setBusy(true);
    try {
      const { error } = await sb.rpc('mark_email_manually_sent', {
        p_delivery_id: deliveryId,
        p_note: manualNoteById[deliveryId] || 'Sent manually via Gmail'
      });
      if (error) {
        setNotice({ kind: 'danger', text: error.message || 'Could not record manual confirmation.' });
        return;
      }
      setNotice({ kind: 'success', text: 'Confirmed manual Gmail delivery and updated history.' });
      await loadAll(true);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTpl) return;
    setNotice(null);
    setBusy(true);
    try {
      const { error } = await sb
        .from('email_templates')
        .update({
          name: editingTpl.name,
          subject: editingTpl.subject,
          body_text: editingTpl.body_text,
          updated_by: me.id
        })
        .eq('id', editingTpl.id);
      if (error) {
        setNotice({ kind: 'danger', text: error.message });
        return;
      }
      await log('email_template_updated', { template_key: editingTpl.template_key });
      const savedName = editingTpl.name;
      setEditingTpl(null);
      setNotice({ kind: 'success', text: `Saved template "${savedName}".` });
      await loadAll(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <StaggerGroup className="vmp-page">
      <StaggerItem>
        <PageHeader
          kicker="Communications"
          title="Email Center"
          subtitle="Select eligible recipient groups from live Veritas records, compose one shared message, and open prefilled BCC drafts in Gmail. Emails are never sent automatically."
          actions={
            <button
              type="button"
              className="vmp-btn is-secondary"
              disabled={loading || refreshing}
              onClick={() => void loadAll(true)}
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              Refresh
            </button>
          }
        />
      </StaggerItem>

      <StaggerItem>
        <MetricStrip
          items={[
            {
              label: 'Selected Recipients',
              value: mergedRecipients.recipients.length,
              note: 'Unique valid BCC emails'
            },
            {
              label: 'Gmail Draft Batches',
              value: gmailBatches.length,
              note:
                gmailBatches.some(b => b.exceedsUrlLimit)
                  ? 'Copy fallback ready'
                  : `Max ${DEFAULT_MAX_BCC_PER_BATCH} BCC / draft`
            },
            {
              label: 'Duplicates Removed',
              value: mergedRecipients.duplicateEmailCount,
              note: 'Across selected groups'
            },
            {
              label: 'Invalid Excluded',
              value: mergedRecipients.invalidEmailCount,
              note: 'Missing or malformed'
            }
          ]}
        />
      </StaggerItem>

      <StaggerItem className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<EmailSubTab>
          ariaLabel="Email Center sections"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'compose', label: 'Compose (Gmail BCC)' },
            { value: 'failed', label: 'Recovery', count: failedOrQueuedDeliveries.length },
            { value: 'sent', label: 'Sent History', count: sentDeliveries.length },
            { value: 'templates', label: 'Templates', count: templates.length }
          ]}
        />
      </StaggerItem>

      {notice ? (
        <StaggerItem>
          <AnimatedNotice notice={notice} onDismiss={() => setNotice(null)} />
        </StaggerItem>
      ) : null}

      {subTab === 'compose' ? (
        <StaggerItem className="space-y-4">
          {loading ? (
            <SectionCard>
              <LoadingSkeleton rows={5} />
            </SectionCard>
          ) : authorizedGroups.length === 0 ? (
            <EmptyState
              icon={<Mail size={20} />}
              title="No authorized recipient groups"
              description="Your account does not currently have access to any email recipient groups. Contact an administrator if you need department email permissions."
            />
          ) : (
            <>
              <div className="grid gap-4 lg:grid-cols-12">
                {/* Left Column: Dynamic Recipient Groups */}
                <SectionCard
                  className="lg:col-span-5"
                  title="Recipient Groups"
                  subtitle="Choose one or more eligible groups pulled live from the database."
                  actions={
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className="vmp-btn is-subtle is-sm"
                        onClick={() => setSelectedGroupIds(authorizedGroups.map(g => g.id))}
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        className="vmp-btn is-subtle is-sm"
                        onClick={() => setSelectedGroupIds([])}
                      >
                        Clear
                      </button>
                    </div>
                  }
                >
                  <div className="space-y-2 max-h-[430px] overflow-y-auto pr-1">
                    {authorizedGroups.map(group => {
                      const bucket = bucketsById.get(group.id);
                      const count = bucket?.recipients.length ?? 0;
                      const checked = selectedGroupIds.includes(group.id);
                      return (
                        <label
                          key={group.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                            checked
                              ? 'border-[#6B1D2A]/45 bg-[#6B1D2A]/[0.04]'
                              : 'border-black/8 bg-[#FBFBFD] hover:border-black/15'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 accent-[#6B1D2A]"
                            checked={checked}
                            onChange={() => toggleGroup(group.id)}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[13.5px] font-semibold text-[#1D1D1F]">
                                {group.label}
                              </span>
                              <StatusBadge
                                label={`${count}`}
                                tone={checked ? group.tone : 'neutral'}
                              />
                            </div>
                            <p className="m-0 mt-0.5 text-[12px] leading-snug text-[#6E6E73]">
                              {group.description}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#86868B]">
                              <span>{SOURCE_LABELS[group.source] || group.source}</span>
                              {(bucket?.duplicateEmailCount ?? 0) > 0 ? (
                                <span>· {bucket!.duplicateEmailCount} duplicate removed</span>
                              ) : null}
                              {(bucket?.invalidEmailCount ?? 0) > 0 ? (
                                <span>· {bucket!.invalidEmailCount} invalid excluded</span>
                              ) : null}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  <p className="m-0 mt-3 border-t border-black/8 pt-3 text-[12px] leading-relaxed text-[#6E6E73]">
                    All selected addresses are placed in <strong className="text-[#1D1D1F]">BCC</strong> with the <strong className="text-[#1D1D1F]">To</strong> field left empty so recipients never see each other&apos;s emails.
                  </p>
                </SectionCard>

                {/* Right Column: One Shared Editable Composer */}
                <SectionCard
                  className="lg:col-span-7"
                  title="Shared Message Composer"
                  subtitle="Edit the subject and message body once, then review and send manually inside Gmail."
                  actions={
                    <button
                      type="button"
                      className="vmp-btn is-subtle is-sm"
                      onClick={resetComposer}
                    >
                      <RotateCcw size={13} />
                      Reset Draft
                    </button>
                  }
                >
                  <div className="space-y-4">
                    {templates.length > 0 ? (
                      <div className="vmp-field">
                        <label className="vmp-label" htmlFor="vmp-email-tpl-select">
                          Load Saved Template (optional)
                        </label>
                        <select
                          id="vmp-email-tpl-select"
                          className="vmp-select w-full"
                          value={selectedTplKey}
                          onChange={e => applySavedTemplate(e.target.value)}
                        >
                          <option value="">Shared custom draft</option>
                          {templates.map(t => (
                            <option key={t.template_key} value={t.template_key}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

                    <div className="vmp-field">
                      <label className="vmp-label" htmlFor="vmp-email-subject">
                        Subject
                      </label>
                      <input
                        id="vmp-email-subject"
                        type="text"
                        className="vmp-input w-full"
                        value={subject}
                        onChange={e => setSubject(e.target.value)}
                        placeholder="Veritas MUN — Official Update"
                      />
                    </div>

                    <div className="vmp-field">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="vmp-label" htmlFor="vmp-email-body">
                          Message Body
                        </label>
                        <span className="text-[11px] text-[#86868B]">
                          Supports <code>{'{{name}}'}</code>, <code>{'{{group}}'}</code>,{' '}
                          <code>{'{{conference}}'}</code>
                        </span>
                      </div>
                      <textarea
                        id="vmp-email-body"
                        className="vmp-textarea w-full"
                        rows={10}
                        value={bodyText}
                        onChange={e => setBodyText(e.target.value)}
                        placeholder="Write your message here. Line breaks are preserved in Gmail."
                      />
                      <p className="m-0 mt-1.5 text-[11.5px] text-[#6E6E73]">
                        {mergedRecipients.recipients.length === 1
                          ? `Personalizing {{name}} as "${mergedRecipients.recipients[0].name}" for this single recipient.`
                          : `For multi-recipient BCC drafts, {{name}} becomes "${audienceFallbackName}" so no recipient sees another person’s name.`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/8 pt-4">
                      <div className="min-w-0 text-[12.5px] text-[#6E6E73]">
                        {composeDisabledReason ? (
                          <span>{composeDisabledReason}</span>
                        ) : (
                          <span>
                            Ready for{' '}
                            <strong className="text-[#1D1D1F]">
                              {mergedRecipients.recipients.length} recipient
                              {mergedRecipients.recipients.length === 1 ? '' : 's'}
                            </strong>{' '}
                            in{' '}
                            <strong className="text-[#1D1D1F]">
                              {gmailBatches.length} Gmail draft
                              {gmailBatches.length === 1 ? '' : 's'}
                            </strong>
                            . Never auto-sent.
                          </span>
                        )}
                      </div>

                      {!composeDisabledReason && canOpenSingleDirect ? (
                        <a
                          href={gmailBatches[0].gmailUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="vmp-btn is-lg"
                          onClick={() => markBatchOpened(1)}
                        >
                          <Mail size={15} />
                          Open in Gmail
                          <ExternalLink size={13} />
                        </a>
                      ) : (
                        <button
                          type="button"
                          className="vmp-btn is-lg"
                          disabled={Boolean(composeDisabledReason)}
                          onClick={handlePrepareBatchesClick}
                        >
                          <Mail size={15} />
                          Open in Gmail
                        </button>
                      )}
                    </div>
                  </div>
                </SectionCard>
              </div>

              {/* Prepared Gmail BCC Batches Panel (shown when opened, split across multiple batches, or URL exceeds safe limit) */}
              {(showBatchesPanel || gmailBatches.length > 1 || gmailBatches.some(b => b.exceedsUrlLimit)) &&
              gmailBatches.length > 0 ? (
                <div ref={batchesSectionRef}>
                  <SectionCard
                    title={
                      gmailBatches.length === 1
                        ? 'Prepared Gmail BCC Draft'
                        : `Prepared Gmail BCC Drafts (${gmailBatches.length} Batches)`
                    }
                    subtitle="Every eligible address is placed in BCC with To left empty. Review inside Gmail and press Send manually."
                    actions={
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          className="vmp-btn is-secondary is-sm"
                          onClick={() => void copyText('subject', resolvedSubject, 'subject')}
                        >
                          {copiedKey === 'subject' ? <Check size={13} /> : <Copy size={13} />}
                          Copy Subject
                        </button>
                        <button
                          type="button"
                          className="vmp-btn is-secondary is-sm"
                          onClick={() => void copyText('body', resolvedBody, 'message body')}
                        >
                          {copiedKey === 'body' ? <Check size={13} /> : <Copy size={13} />}
                          Copy Body
                        </button>
                      </div>
                    }
                  >
                    <div className="space-y-3">
                      {gmailBatches.map((batch: GmailComposeBatch) => {
                        const wasOpened = openedBatchIndexes.includes(batch.batchIndex);
                        const copyId = `bcc-${batch.batchIndex}`;
                        return (
                          <div
                            key={batch.batchIndex}
                            className="flex flex-col justify-between gap-3 rounded-xl border border-black/8 bg-[#FBFBFD] p-4 sm:flex-row sm:items-center"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px] font-semibold text-[#1D1D1F]">
                                  Batch {batch.batchIndex} of {batch.totalBatches}
                                </span>
                                <StatusBadge
                                  label={`${batch.recipientCount} BCC recipient${batch.recipientCount === 1 ? '' : 's'}`}
                                  tone="accent"
                                />
                                {batch.exceedsUrlLimit ? (
                                  <StatusBadge
                                    label="URL too long — use Copy buttons"
                                    tone="warning"
                                    dot
                                  />
                                ) : null}
                                {wasOpened ? (
                                  <StatusBadge label="Draft opened" tone="success" dot />
                                ) : null}
                              </div>
                              <p className="m-0 truncate font-mono text-[11.5px] text-[#6E6E73]">
                                {batch.emails.join(', ')}
                              </p>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              <button
                                type="button"
                                className="vmp-btn is-secondary is-sm"
                                onClick={() =>
                                  void copyText(
                                    copyId,
                                    batch.emails.join(', '),
                                    `Batch ${batch.batchIndex} BCC list`
                                  )
                                }
                              >
                                {copiedKey === copyId ? <Check size={13} /> : <Copy size={13} />}
                                {copiedKey === copyId ? 'Copied BCC' : 'Copy BCC'}
                              </button>
                              <a
                                href={batch.gmailUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="vmp-btn is-sm"
                                onClick={() => markBatchOpened(batch.batchIndex)}
                              >
                                <ExternalLink size={13} />
                                {batch.totalBatches === 1
                                  ? 'Open in Gmail'
                                  : `Open Batch ${batch.batchIndex}`}
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </SectionCard>
                </div>
              ) : null}

              {/* Dynamic Database Recipient Preview */}
              <SectionCard
                title={`Selected Recipient Roster (${mergedRecipients.recipients.length})`}
                subtitle="Deduplicated, validated addresses from the selected authorized groups. Only visible to authorized portal staff."
                actions={
                  mergedRecipients.recipients.length > 0 ? (
                    <SearchInput
                      value={recipientQuery}
                      onChange={setRecipientQuery}
                      placeholder="Filter recipients..."
                      ariaLabel="Filter selected recipients"
                      className="min-w-[180px] sm:w-[220px]"
                    />
                  ) : undefined
                }
                padded={mergedRecipients.recipients.length === 0}
              >
                {mergedRecipients.recipients.length === 0 ? (
                  <EmptyState
                    icon={<Users size={20} />}
                    title={
                      selectedGroupIds.length === 0
                        ? 'No recipient groups selected'
                        : 'No eligible recipients found'
                    }
                    description={
                      selectedGroupIds.length === 0
                        ? 'Select one or more groups above to preview deduplicated BCC recipients.'
                        : 'No records in the selected groups matched the required status with a valid email address.'
                    }
                  />
                ) : (
                  <div className="vmp-table-wrap max-h-80 overflow-y-auto">
                    <table className="vmp-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Email (BCC)</th>
                          <th>Group</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPreviewRecipients.map(r => (
                          <tr key={r.id}>
                            <td className="font-medium text-[#1D1D1F]">{r.name}</td>
                            <td className="font-mono text-[12px] text-[#3A3A3C]">{r.email}</td>
                            <td className="text-[12.5px] text-[#6E6E73]">
                              {r.track ? `${r.track} · ${SOURCE_LABELS[r.source]}` : r.department || r.groupLabel}
                            </td>
                            <td>
                              <StatusBadge
                                label={r.status}
                                tone={
                                  r.status === 'accepted' || r.status === 'active'
                                    ? 'success'
                                    : r.status === 'rejected'
                                      ? 'danger'
                                      : r.status === 'waitlisted'
                                        ? 'info'
                                        : 'warning'
                                }
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>
            </>
          )}
        </StaggerItem>
      ) : null}

      {subTab === 'failed' ? (
        <StaggerItem>
          <SectionCard
            title="Failed & Recovery Queue"
            subtitle="Open any failed delivery in Gmail and confirm delivery manually to preserve the audit trail."
          >
            {failedOrQueuedDeliveries.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 size={20} />}
                title="No pending failed deliveries"
                description="All recorded email deliveries are confirmed."
              />
            ) : (
              <div className="space-y-3">
                {failedOrQueuedDeliveries.map(d => {
                  const gmailHref = buildGmailComposeUrl({
                    to: d.recipient_email,
                    subject: d.subject,
                    body: d.body_text
                  });
                  return (
                    <article
                      key={d.id}
                      className="rounded-xl border border-[#C62828]/20 bg-[#FBFBFD] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-[14px] text-[#1D1D1F]">
                              {d.recipient_name || d.recipient_email}
                            </strong>
                            <span className="text-[12.5px] text-[#6E6E73]">
                              ({d.recipient_email})
                            </span>
                            <StatusBadge label={d.status} tone="danger" dot />
                          </div>
                          <div className="mt-1 text-[13px] font-medium text-[#3A3A3C]">
                            {d.subject}
                          </div>
                        </div>
                        <span className="text-[11.5px] text-[#86868B] tabular-nums">
                          {new Date(d.created_at).toLocaleString()} · Attempts: {d.attempts}
                        </span>
                      </div>
                      {d.error_message ? (
                        <p className="m-0 flex items-start gap-1.5 text-[12.5px] text-[#B3261E]">
                          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                          <span>{d.error_message}</span>
                        </p>
                      ) : null}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <a
                          className="vmp-btn is-secondary is-sm"
                          href={gmailHref}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Mail size={13} />
                          Open in Gmail
                        </a>
                        <input
                          className="vmp-input min-w-[210px] flex-1"
                          placeholder="Manual confirmation note (optional)"
                          value={manualNoteById[d.id] || ''}
                          onChange={e =>
                            setManualNoteById(p => ({ ...p, [d.id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="vmp-btn is-sm"
                          disabled={busy}
                          onClick={() => void handleMarkManuallySent(d.id)}
                        >
                          <Check size={13} />
                          Mark as Sent
                        </button>
                        <button
                          type="button"
                          className="vmp-btn is-secondary is-sm"
                          disabled={busy}
                          onClick={() => void handleRetry(d.id)}
                        >
                          <RotateCcw size={13} />
                          Retry
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </StaggerItem>
      ) : null}

      {subTab === 'sent' ? (
        <StaggerItem className="space-y-4">
          <SectionCard
            title="Sent Deliveries"
            subtitle="Confirmed email deliveries and manual Gmail audit trail."
            padded={sentDeliveries.length === 0}
          >
            {sentDeliveries.length === 0 ? (
              <EmptyState
                icon={<FileText size={20} />}
                title="No sent deliveries recorded yet"
                description="Confirmed sends and manual Gmail confirmations will appear here."
              />
            ) : (
              <div className="vmp-table-wrap">
                <table className="vmp-table">
                  <thead>
                    <tr>
                      <th>Sent At</th>
                      <th>Recipient</th>
                      <th>Subject</th>
                      <th>Provider</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sentDeliveries.map(d => (
                      <tr key={d.id}>
                        <td className="whitespace-nowrap text-[12px] text-[#6E6E73] tabular-nums">
                          {d.sent_at ? new Date(d.sent_at).toLocaleString() : '—'}
                        </td>
                        <td>
                          <div className="font-medium text-[#1D1D1F]">
                            {d.recipient_name || d.recipient_email}
                          </div>
                          <div className="text-[12px] text-[#6E6E73]">{d.recipient_email}</div>
                        </td>
                        <td className="text-[13px] text-[#3A3A3C]">{d.subject}</td>
                        <td className="text-[12.5px] text-[#6E6E73]">{d.provider}</td>
                        <td>
                          <StatusBadge label="Sent" tone="success" dot />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {confirmations.length > 0 ? (
            <SectionCard title="Manual Gmail Confirmations" padded={false}>
              <div className="vmp-table-wrap">
                <table className="vmp-table">
                  <thead>
                    <tr>
                      <th>Confirmed At</th>
                      <th>Recipient</th>
                      <th>Confirmed By</th>
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {confirmations.map(c => (
                      <tr key={c.id}>
                        <td className="whitespace-nowrap text-[12px] text-[#6E6E73] tabular-nums">
                          {new Date(c.confirmed_at).toLocaleString()}
                        </td>
                        <td className="font-mono text-[12px] text-[#3A3A3C]">{c.recipient_email}</td>
                        <td className="text-[12.5px] text-[#6E6E73]">{c.confirmed_by_email}</td>
                        <td className="text-[12.5px] text-[#3A3A3C]">{c.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          ) : null}
        </StaggerItem>
      ) : null}

      {subTab === 'templates' ? (
        <StaggerItem>
          <SectionCard
            title="Saved Email Templates"
            subtitle="Load any saved template directly into the shared composer, or edit its wording here."
          >
            {editingTpl ? (
              <form
                onSubmit={handleSaveTemplate}
                className="mb-4 rounded-xl border border-[#6B1D2A]/30 bg-[#FBFBFD] p-4 space-y-3"
              >
                <div className="text-[14px] font-semibold text-[#1D1D1F]">
                  Editing Template: <code className="text-[#6B1D2A]">{editingTpl.template_key}</code>
                </div>
                <div className="vmp-field">
                  <label className="vmp-label" htmlFor="tpl-name">Template Name</label>
                  <input
                    id="tpl-name"
                    className="vmp-input w-full"
                    required
                    value={editingTpl.name}
                    onChange={e => setEditingTpl({ ...editingTpl, name: e.target.value })}
                  />
                </div>
                <div className="vmp-field">
                  <label className="vmp-label" htmlFor="tpl-subj">Subject</label>
                  <input
                    id="tpl-subj"
                    className="vmp-input w-full"
                    required
                    value={editingTpl.subject}
                    onChange={e => setEditingTpl({ ...editingTpl, subject: e.target.value })}
                  />
                </div>
                <div className="vmp-field">
                  <label className="vmp-label" htmlFor="tpl-body">Message Body</label>
                  <textarea
                    id="tpl-body"
                    className="vmp-textarea w-full"
                    rows={7}
                    required
                    value={editingTpl.body_text}
                    onChange={e => setEditingTpl({ ...editingTpl, body_text: e.target.value })}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="submit" className="vmp-btn is-sm" disabled={busy}>
                    Save template
                  </button>
                  <button
                    type="button"
                    className="vmp-btn is-secondary is-sm"
                    onClick={() => setEditingTpl(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : null}

            {templates.length === 0 ? (
              <EmptyState
                icon={<FileText size={20} />}
                title="No saved templates found"
                description="You can still edit and open emails directly inside the shared composer."
              />
            ) : (
              <div className="space-y-2.5">
                {templates.map(t => (
                  <article
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/8 bg-[#FBFBFD] p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-[14px] text-[#1D1D1F]">{t.name}</strong>
                        <code className="text-[11.5px] text-[#6E6E73]">{t.template_key}</code>
                      </div>
                      <div className="mt-1 truncate text-[12.5px] text-[#6E6E73]">
                        {interpolateEmailTemplate(t.subject, {
                          full_name: 'Recipient',
                          department: 'Veritas MUN'
                        })}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        className="vmp-btn is-sm"
                        onClick={() => {
                          applySavedTemplate(t.template_key);
                          setSubTab('compose');
                        }}
                      >
                        Use in Composer
                      </button>
                      <button
                        type="button"
                        className="vmp-btn is-secondary is-sm"
                        onClick={() => setEditingTpl({ ...t })}
                      >
                        Edit
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </SectionCard>
        </StaggerItem>
      ) : null}
    </StaggerGroup>
  );
};
