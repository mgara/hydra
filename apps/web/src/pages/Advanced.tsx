import { useState, useId } from 'react';
import * as api from '@/lib/api';
import { useApi } from '@/hooks/useApi';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Switch } from '@/components/Switch';
import { ActionNotice, Notice } from '@/components/Notice';
import { useAction } from '@/hooks/useAction';
import { ConfirmDialog } from '@/components/ConfirmDialog';

type ConfirmAction = 'shutdown' | 'reset' | null;

export function Advanced() {
  const { data: settings, error: loadError, refetch } = useApi(() => api.getSettings());
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');

  if (!unlocked) {
    return (
      <PinGate
        pin={pin}
        setPin={setPin}
        error={pinError}
        ready={!!settings}
        loadError={loadError}
        onReload={() => { void refetch(); }}
        onSubmit={() => {
          if (!settings) return;
          const correctPin = settings.admin_pin ?? '1234';
          if (pin === correctPin) {
            setUnlocked(true);
            setPinError('');
          } else {
            setPinError('Incorrect PIN');
          }
        }}
      />
    );
  }

  return <AdvancedContent settings={settings} refetch={refetch} />;
}

function PinGate({
  pin,
  setPin,
  error,
  ready,
  loadError,
  onReload,
  onSubmit,
}: {
  pin: string;
  setPin: (v: string) => void;
  error: string;
  ready: boolean;
  loadError: string | null;
  onReload: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center animate-fade-in">
      <Card className="p-8 w-full max-w-sm text-center">
        <div className="mb-6">
          <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
            <Icon name="lock" className="text-primary" size={24} />
          </div>
          <h1 className="font-headline text-headline-md text-on-surface mb-1">Advanced Access</h1>
          <p className="text-sm text-on-surface">Enter PIN to continue</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="space-y-4"
        >
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '');
              setPin(v);
            }}
            placeholder="PIN"
            aria-label="PIN"
            aria-invalid={!!error}
            autoFocus
            className="w-full rounded-lg bg-surface-container-lowest px-3 py-3 text-center text-lg tracking-[0.5em] text-on-surface border-etched focus:outline-none focus:ring-1 focus:ring-primary tabular-nums"
          />
          {!ready && loadError && <Notice onRetry={onReload}>Couldn’t check the PIN. {loadError}</Notice>}
          {error && <p role="alert" className="text-sm text-critical">{error}</p>}
          <button
            type="submit"
            disabled={pin.length < 4 || !ready}
            className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-medium text-on-primary hover:shadow-glow transition-all disabled:opacity-40"
          >
            Unlock
          </button>
        </form>
      </Card>
    </div>
  );
}

/** Edited, with validation, by a dedicated control here or in Settings. Listing them twice let a typo through. */
const MANAGED_ELSEWHERE = new Set([
  'flow_monitoring_enabled', 'flow_safety_enabled', 'flow_leak_detect_delay_seconds', 'flow_no_flow_timeout_seconds',
  'flow_max_gpm', 'flow_expected_gpm', 'flow_reading_interval_seconds',
  'timezone', 'temp_unit', 'length_unit', 'hardiness_zone',
  'moisture_skip_enabled', 'moisture_skip_threshold', 'heat_wave_boost_enabled', 'heat_wave_threshold_f',
]);

const settingLabel = (key: string) => key.replace(/_/g, ' ');

function AdvancedContent({
  settings,
  refetch,
}: {
  settings: Record<string, string> | null;
  refetch: () => void;
}) {
  const { data: configData } = useApi(() => api.getSystemConfig());
  const id = useId();
  const save = useAction();
  const saving = save.isPending('save');
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [confirmPending, setConfirmPending] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [shutDown, setShutDown] = useState(false);
  const [editValues, setEditValues] = useState<Record<string, string>>({});

  const handleChange = (key: string, value: string) => {
    setEditValues((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = () => save.run('save', 'Couldn’t save the settings. Your changes are still here.', async () => {
    await api.updateSettings(editValues);
    setEditValues({});
    refetch();
  });

  const closeConfirm = () => {
    setConfirmAction(null);
    setConfirmError(null);
  };

  const handleConfirm = async () => {
    setConfirmPending(true);
    setConfirmError(null);
    setShutDown(false);
    try {
      if (confirmAction === 'shutdown') {
        await api.forceShutdown();
        const status = await api.getSystemStatus();
        if (status.masterValve !== 'closed' || status.activeZones > 0) {
          throw new api.ApiError(0, 'The controller still reports open valves.');
        }
        setShutDown(true);
      } else if (confirmAction === 'reset') {
        await api.resetSetup();
        window.location.href = '/';
        return;
      }
    } catch (e) {
      // Keep the dialog open: closing it would look like success.
      setConfirmError(confirmAction === 'shutdown'
        ? `Shutdown isn’t confirmed, so water may still be running. ${api.errorMessage(e)} If this keeps failing, turn off the water supply by hand.`
        : `The configuration wasn’t confirmed as reset. ${api.errorMessage(e)}`);
      return;
    } finally {
      setConfirmPending(false);
    }
    closeConfirm();
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <h1 className="font-headline text-display-sm text-on-surface">Advanced</h1>

      {shutDown && (
        <Notice tone="success" onDismiss={() => setShutDown(false)}>All zones are stopped and the master valve is closed.</Notice>
      )}

      {/* GPIO Assignments */}
      {configData?.assignments && configData.assignments.length > 0 && (
        <Card className="p-4 sm:p-6">
          <div className="flex items-center gap-2 mb-4">
            <Icon name="developer_board" className="text-primary" size={20} />
            <h2 className="font-headline text-headline-md text-on-surface">GPIO Assignments</h2>
          </div>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="GPIO assignments table">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-label-sm uppercase text-on-surface-variant">
                  <th scope="col" className="text-left py-2 pr-4">Role</th>
                  <th scope="col" className="text-left py-2 pr-4">Pin (BCM)</th>
                  <th scope="col" className="text-left py-2 pr-4">Zone</th>
                  <th scope="col" className="text-left py-2">Label</th>
                </tr>
              </thead>
              <tbody>
                {configData.assignments.map((a) => (
                  <tr key={a.id} className="border-t border-outline-variant">
                    <td className="py-2 pr-4 text-primary-light font-mono">{a.role}</td>
                    <td className="py-2 pr-4 font-headline text-on-surface">GPIO {a.pin}</td>
                    <td className="py-2 pr-4 text-on-surface-variant">{a.zone ?? '—'}</td>
                    <td className="py-2 text-on-surface-variant">{a.label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Flow Safety Thresholds */}
      <FlowThresholds />

      {/* Controller Settings */}
      <Card className="p-4 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Icon name="tune" className="text-primary" size={20} />
            <h2 className="font-headline text-headline-md text-on-surface">Controller Settings</h2>
          </div>
        </div>

        <p className="mb-4 max-w-[60ch] text-xs text-on-surface-variant">Flow limits are above. Units, time zone, soil, heat wave and flow monitoring options are in Settings.</p>
        <div className="grid gap-4 sm:grid-cols-2 sm:gap-x-6">
          {settings &&
            Object.entries(settings).filter(([key]) => !MANAGED_ELSEWHERE.has(key)).map(([key, value]) => value === 'true' || value === 'false' ? (
              <div key={key} className="flex min-h-11 items-center justify-between gap-4 self-end">
                <span className="text-label-sm uppercase text-on-surface-variant">{settingLabel(key)}</span>
                <Switch label={settingLabel(key)} checked={(editValues[key] ?? value) === 'true'} onChange={(on) => handleChange(key, String(on))} />
              </div>
            ) : (
              <div key={key}>
                <label htmlFor={`${id}-${key}`} className="text-label-sm uppercase text-on-surface-variant block mb-1.5">
                  {settingLabel(key)}
                </label>
                <input
                  id={`${id}-${key}`}
                  type="text"
                  value={editValues[key] ?? value}
                  onChange={(e) => handleChange(key, e.target.value)}
                  className="w-full rounded-lg bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface border-etched focus:outline-none focus:ring-1 focus:ring-primary tabular-nums"
                />
              </div>
            ))}
        </div>

        {/* Stays in reach: this form is several screens long. */}
        {Object.keys(editValues).length > 0 && (
          <div className="sticky bottom-[calc(var(--bottom-bar)+0.75rem)] z-20 mt-4 space-y-3 rounded-xl border border-outline-variant/30 bg-surface-container-high p-3 shadow-lg">
            <ActionNotice action={save} />
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="min-h-11 w-full rounded-xl bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:shadow-glow transition-all disabled:opacity-50 sm:ml-auto sm:block sm:w-auto"
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        )}
      </Card>

      {/* Danger Zone */}
      <Card accent="critical" className="p-4 sm:p-6">
        <div className="flex items-center gap-2 mb-3">
          <Icon name="warning" className="text-critical" size={20} />
          <h2 className="font-headline text-headline-md text-critical">Danger Zone</h2>
        </div>
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-on-surface font-medium">Force Shutdown</p>
              <p className="text-xs text-on-surface-variant">Closes all valves and master valve immediately.</p>
            </div>
            <button
              onClick={() => setConfirmAction('shutdown')}
              className="tap shrink-0 rounded-xl bg-critical/10 px-4 py-2.5 text-sm font-medium text-critical hover:bg-critical/20 transition-colors"
            >
              Force Shutdown
            </button>
          </div>
          <div className="border-t border-outline-variant/15" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-on-surface font-medium">Reset Configuration</p>
              <p className="text-xs text-on-surface-variant">Clears zones, GPIO assignments, and schedules. Re-runs the setup wizard.</p>
            </div>
            <button
              onClick={() => setConfirmAction('reset')}
              className="tap shrink-0 rounded-xl bg-critical/10 px-4 py-2.5 text-sm font-medium text-critical hover:bg-critical/20 transition-colors"
            >
              Reset Setup
            </button>
          </div>
        </div>
      </Card>

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={confirmAction === 'shutdown'}
        title="Force Shutdown"
        message="This will immediately close all zone valves and the master valve. Any running schedules will be terminated."
        confirmLabel="Shutdown Now"
        pendingLabel="Shutting down…"
        variant="danger"
        onConfirm={handleConfirm}
        pending={confirmPending}
        error={confirmError}
        onCancel={closeConfirm}
      />
      <ConfirmDialog
        open={confirmAction === 'reset'}
        title="Reset Configuration"
        message="This will permanently delete all zones, GPIO assignments, and schedules. The setup wizard will run on next page load. This cannot be undone."
        confirmLabel="Reset Everything"
        pendingLabel="Resetting…"
        variant="danger"
        onConfirm={handleConfirm}
        pending={confirmPending}
        error={confirmError}
        onCancel={closeConfirm}
      />
    </div>
  );
}

function FlowThresholds() {
  const { data: flowSettings, error, refetch } = useApi(() => api.getFlowSettings());
  const id = useId();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const save = useAction();
  const saving = save.isPending('save');

  const hasEdits = Object.keys(edits).length > 0;

  const handleChange = (key: string, value: string) => {
    setEdits(prev => ({ ...prev, [key]: value }));
  };

  // Zero is only meaningful as "no delay"; elsewhere it would trip or disable a safety check.
  const allowsZero = (key: string) => key === 'flowLeakDetectDelaySeconds';
  const invalid = (key: string) => {
    const value = edits[key];
    if (value === undefined) return false;
    return value.trim() === '' || !(allowsZero(key) ? Number(value) >= 0 : Number(value) > 0);
  };
  const hasInvalid = Object.keys(edits).some(invalid);

  const handleSave = () => save.run('save', 'Couldn’t save the flow thresholds. The previous ones still apply.', async () => {
    await api.updateFlowSettings(Object.fromEntries(Object.entries(edits).map(([k, v]) => [k, Number(v)])));
    setEdits({});
    refetch();
  });

  if (!flowSettings) {
    return error ? <Notice onRetry={() => { void refetch(); }}>Couldn’t load the flow thresholds. {error}</Notice> : null;
  }

  type NumericKey = 'flowLeakDetectDelaySeconds' | 'flowNoFlowTimeoutSeconds' | 'flowMaxGpm' | 'flowExpectedGpm' | 'flowReadingIntervalSeconds';
  const fields: { key: NumericKey; label: string; unit: string }[] = [
    { key: 'flowLeakDetectDelaySeconds', label: 'Leak Detection Delay', unit: 'seconds' },
    { key: 'flowNoFlowTimeoutSeconds', label: 'No-Flow Timeout', unit: 'seconds' },
    { key: 'flowMaxGpm', label: 'Max Flow Rate', unit: 'GPM' },
    { key: 'flowExpectedGpm', label: 'Expected Flow Rate', unit: 'GPM' },
    { key: 'flowReadingIntervalSeconds', label: 'Sampling Interval', unit: 'seconds' },
  ];

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Icon name="sensors" className="text-primary" size={20} />
          <h2 className="font-headline text-headline-md text-on-surface">Flow Safety Thresholds</h2>
        </div>
        {hasEdits && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || hasInvalid}
            className="tap shrink-0 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:shadow-glow transition-all disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        )}
      </div>

      <ActionNotice action={save} className="mb-4" />

      {!flowSettings.flowSafetyEnabled && (
        <p className="text-sm text-on-surface-variant mb-4">
          Flow safety is currently disabled. Enable it in Settings to activate these thresholds.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 sm:gap-x-6">
        {fields.map(({ key, label, unit }) => (
          <div key={key}>
            <label htmlFor={`${id}-${key}`} className="text-label-sm uppercase text-on-surface-variant block mb-1.5">
              {label}
              <span className="ml-1 normal-case tracking-normal text-on-surface-muted">({unit})</span>
            </label>
            <input
              id={`${id}-${key}`}
              type="number"
              aria-invalid={invalid(key)}
              aria-describedby={invalid(key) ? `${id}-${key}-error` : undefined}
              step={key.includes('Gpm') ? '0.1' : '1'}
              min="0"
              value={edits[key] ?? flowSettings[key]}
              onChange={(e) => handleChange(key, e.target.value)}
              className="w-full rounded-lg bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface border-etched focus:outline-none focus:ring-1 focus:ring-primary tabular-nums"
            />
            {invalid(key) && (
              <p id={`${id}-${key}-error`} role="alert" className="mt-1.5 text-sm text-critical">{allowsZero(key) ? 'Enter 0 or more.' : 'Enter a number above 0.'}</p>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
