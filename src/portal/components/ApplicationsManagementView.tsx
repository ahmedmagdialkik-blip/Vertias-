import React, { useCallback, useEffect, useState } from 'react';
import { Camera, Check, RefreshCw, Shield, Users } from 'lucide-react';
import {
  DEFAULT_APPLICATION_SETTINGS,
  formatTrackStatusLabel,
  getVisiblePublicTracks,
  normalizeApplicationSettings,
  validateApplicationSettings,
  type ApplicationSettings
} from '../../utils/committeesAndSettingsLogic';
import {
  LoadingSkeleton,
  PageHeader,
  SectionCard,
  StatusBadge
} from './ui/UiPrimitives';
import {
  AnimatedNotice,
  AnimatedSwitch,
  StaggerGroup,
  StaggerItem
} from './ui/motion';

interface ApplicationsManagementViewProps {
  sb: any;
  log: (action: string, details?: Record<string, unknown>) => Promise<unknown> | unknown;
}

type TrackKey = 'volunteer' | 'security' | 'press';

const TRACK_META: { key: TrackKey; title: string; placeholder: string; icon: any }[] = [
  { key: 'volunteer', title: 'Volunteer Track', placeholder: 'Apply as Volunteer', icon: Users },
  { key: 'security', title: 'Security Track', placeholder: 'Apply as Security', icon: Shield },
  { key: 'press', title: 'Press Track', placeholder: 'Apply as Press', icon: Camera }
];

export const ApplicationsManagementView: React.FC<ApplicationsManagementViewProps> = ({ sb, log }) => {
  const [settings, setSettings] = useState<ApplicationSettings>(DEFAULT_APPLICATION_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setErr('');
    const { data, error } = await sb
      .from('site_content')
      .select('key, value')
      .eq('key', 'application_settings')
      .maybeSingle();

    if (error) {
      setErr(error.message || 'Could not load application settings.');
    } else {
      setSettings(normalizeApplicationSettings(data?.value));
    }
    setLoading(false);
  }, [sb]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');

    const issue = validateApplicationSettings(settings);
    if (issue) {
      setErr(issue);
      return;
    }

    const clean: ApplicationSettings = {
      description: settings.description.trim(),
      volunteer: {
        open: Boolean(settings.volunteer.open),
        visible: Boolean(settings.volunteer.visible),
        button_text:
          settings.volunteer.button_text.trim() ||
          DEFAULT_APPLICATION_SETTINGS.volunteer.button_text
      },
      security: {
        open: Boolean(settings.security.open),
        visible: Boolean(settings.security.visible),
        button_text:
          settings.security.button_text.trim() ||
          DEFAULT_APPLICATION_SETTINGS.security.button_text
      },
      press: {
        open: Boolean(settings.press.open),
        visible: Boolean(settings.press.visible),
        button_text:
          settings.press.button_text.trim() || DEFAULT_APPLICATION_SETTINGS.press.button_text
      }
    };

    setSaving(true);
    try {
      const { error } = await sb.from('site_content').upsert({
        key: 'application_settings',
        value: clean,
        updated_at: new Date().toISOString()
      });
      if (error) {
        setErr(error.message || 'Could not save application settings.');
        return;
      }
      setSettings(clean);
      await log('update application_settings', {
        volunteer_open: clean.volunteer.open,
        volunteer_visible: clean.volunteer.visible,
        security_open: clean.security.open,
        security_visible: clean.security.visible,
        press_open: clean.press.open,
        press_visible: clean.press.visible
      });
      setMsg('Application settings saved and published.');
    } finally {
      setSaving(false);
    }
  };

  const previewTracks = getVisiblePublicTracks(settings);

  return (
    <StaggerGroup className="vmp-page">
      <StaggerItem>
        <PageHeader
          kicker="Applications & HR"
          title="Applications Management"
          subtitle="Open or close Volunteer, Security, and Press tracks independently and customize their public homepage buttons."
          actions={
            <button type="button" className="vmp-btn is-secondary" onClick={() => void loadSettings()}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          }
        />
      </StaggerItem>

      <AnimatedNotice
        notice={err ? { kind: 'danger', text: err } : msg ? { kind: 'success', text: msg } : null}
        onDismiss={() => {
          setErr('');
          setMsg('');
        }}
      />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <form onSubmit={handleSave} className="space-y-5">
          <StaggerItem>
            <SectionCard title="Public Section Copy" subtitle="Shown above the application buttons on the homepage.">
              <textarea
                id="app-settings-desc"
                className="vmp-textarea w-full"
                required
                rows={3}
                value={settings.description}
                onChange={(e) => setSettings((prev) => ({ ...prev, description: e.target.value }))}
              />
            </SectionCard>
          </StaggerItem>

          <StaggerItem>
            <div className="grid gap-4 lg:grid-cols-3">
              {TRACK_META.map(({ key, title, placeholder, icon: Icon }) => {
                const track = settings[key];
                return (
                  <SectionCard key={key}>
                    <div className="flex items-start justify-between gap-2 mb-4">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5F5F7] text-[#1D1D1F] border border-black/8">
                          <Icon size={16} />
                        </span>
                        <h2 className="text-[15px] font-semibold text-[#1D1D1F]">{title}</h2>
                      </div>
                      <StatusBadge
                        label={formatTrackStatusLabel(track.open)}
                        tone={track.open ? 'success' : 'danger'}
                        dot
                      />
                    </div>

                    <div className="space-y-3 mb-4 rounded-xl border border-black/8 bg-[#FBFBFD] p-3">
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor={`${key}-open-switch`} className="text-[13px] font-medium text-[#1D1D1F]">
                          Accepting applications
                        </label>
                        <AnimatedSwitch
                          id={`${key}-open-switch`}
                          label={`Toggle ${title} open status`}
                          checked={track.open}
                          onChange={(checked) =>
                            setSettings((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], open: checked }
                            }))
                          }
                        />
                      </div>
                      <div className="h-px bg-black/6" />
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor={`${key}-vis-switch`} className="text-[13px] font-medium text-[#1D1D1F]">
                          Visible on homepage
                        </label>
                        <AnimatedSwitch
                          id={`${key}-vis-switch`}
                          label={`Toggle ${title} homepage visibility`}
                          checked={track.visible}
                          onChange={(checked) =>
                            setSettings((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], visible: checked }
                            }))
                          }
                        />
                      </div>
                    </div>

                    <div className="vmp-field">
                      <label className="vmp-label" htmlFor={`${key}-button-text`}>
                        Button label
                      </label>
                      <input
                        id={`${key}-button-text`}
                        className="vmp-input w-full"
                        value={track.button_text}
                        placeholder={placeholder}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], button_text: e.target.value }
                          }))
                        }
                      />
                    </div>
                  </SectionCard>
                );
              })}
            </div>
          </StaggerItem>

          <StaggerItem>
            <SectionCard title="Homepage Preview" subtitle="Preview of currently visible tracks.">
              <div className="flex flex-wrap gap-2 mb-3">
                {previewTracks.length === 0 ? (
                  <StatusBadge label="No tracks visible on homepage" />
                ) : (
                  previewTracks.map((track) => (
                    <StatusBadge
                      key={track.key}
                      label={`${track.title} — ${track.statusLabel}`}
                      tone={track.open ? 'success' : 'danger'}
                      dot
                    />
                  ))
                )}
              </div>
              <p className="m-0 mb-3 max-w-[65ch] text-[13px] text-[#6E6E73]">{settings.description}</p>
              <div className="flex flex-wrap gap-2">
                {previewTracks.map((track) => (
                  <span
                    key={track.key}
                    className={`vmp-btn is-sm pointer-events-none ${track.open ? '' : 'is-secondary opacity-60'}`}
                  >
                    {track.buttonText}
                  </span>
                ))}
              </div>
            </SectionCard>
          </StaggerItem>

          <div className="flex justify-end">
            <button type="submit" className="vmp-btn is-lg" disabled={saving} aria-busy={saving}>
              <Check size={15} />
              {saving ? 'Saving...' : 'Save Application Settings'}
            </button>
          </div>
        </form>
      )}
    </StaggerGroup>
  );
};
