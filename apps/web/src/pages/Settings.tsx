import { useState, useCallback, useEffect, useId, useRef } from 'react';
import { useApi, usePolling } from '@/hooks/useApi';
import * as api from '@/lib/api';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { ActionNotice, Notice } from '@/components/Notice';
import { Switch } from '@/components/Switch';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useAction } from '@/hooks/useAction';
import { StatusChip } from '@/components/StatusChip';
import { LocationPicker } from '@/components/LocationPicker';
import { TimezoneSelect } from '@/components/TimezoneSelect';
import { DEVICE_TIMEZONE, sameClock, timezoneLabel } from '@/lib/timezone';
import { USER_LOCALE, formatClock } from '@/lib/locale';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { THEMES, useTheme, type ThemeId } from '@/lib/theme';
import { SOIL_PROFILES, PLANT_PROFILES, getSoilProfile, getPlantProfile, getPlantProfilesForZone, formatRate, formatLength } from '@/lib/zone-profiles';
import { getStoredAuth, storeAuth, clearAuth, type CloudUser } from '@/lib/auth';
import {
  cloudLogin, cloudRegister, listBackupKeys, getBackupData, putBackupData, CloudApiError,
  type SettingsBackup, type ZonesBackup, type SchedulesBackup, type FlowBackup, type SoilBackup,
} from '@/lib/cloudApi';

function useHasBg() {
  const { theme } = useTheme();
  return theme !== 'none';
}

export function Settings() {
  const { data: settings, error, refetch } = useApi(() => api.getSettings());
  const { data: configData } = useApi(() => api.getSystemConfig());
  const { data: matter } = useApi(() => api.getMatterStatus());
  const { data: zones } = useApi(() => api.getZones());
  const hasBg = useHasBg();

  const config = configData?.config;

  return (
    <div className="space-y-6 animate-fade-in">
      <h1 className="font-headline text-display-sm text-on-surface">Settings</h1>

      {error && (
        <Notice onRetry={() => { void refetch(); }}>
          Couldn’t load your settings{settings ? ', so these may be out of date' : '. The values below are defaults, not yours'}. {error}
        </Notice>
      )}

      {/* System Config (read-only) */}
      {config && (
        <Card className="p-4 sm:p-6">
          <div className="flex items-center gap-2 mb-4">
            <Icon name="memory" className="text-primary" size={20} />
            <h2 className="font-headline text-headline-md text-on-surface">System Configuration</h2>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <InfoField label="Zones" value={String(config.zoneCount)} />
            <InfoField label="Rain Sensor" value={config.hasRainSensor ? 'Enabled' : 'Disabled'} />
            <InfoField label="Per-Zone Flow" value={config.perZoneFlow ? 'Enabled' : 'Disabled'} />
            <InfoField label="Setup" value={config.setupComplete ? 'Complete' : 'Pending'} />
          </div>
        </Card>
      )}

      {/* Time zone */}
      <TimezoneCard />

      {/* Units */}
      <UnitsCard settings={settings} onUpdate={refetch} />

      {/* Hardiness Zone */}
      <HardinessZoneCard tempUnit={(settings?.temp_unit as 'F' | 'C') ?? 'F'} />

      {/* Zone Profiles — soil type + plant type */}
      <ZoneProfilesCard lengthUnit={(settings?.length_unit as 'in' | 'cm') || 'in'} />

      {/* Heat Wave Protection */}
      <HeatWaveCard settings={settings} onUpdate={refetch} />

      {/* Flow Monitoring & Safety */}
      <FlowSettingsCard />

      {/* Soil Moisture Sensors */}
      <SoilSettingsCard zones={zones} />

      {/* Matter Smart Home */}
      {matter && <MatterCard matter={matter} />}

      {/* Theme */}
      <ThemePickerCard />

      {/* Weather Location */}
      <Card className="p-4 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <Icon name="public" className="text-primary" size={20} />
          <h2 className="font-headline text-headline-md text-on-surface">Weather Location</h2>
        </div>
        <LocationPicker
          currentName={settings?.weather_location_name ?? ''}
          currentLat={settings?.weather_lat ?? '0'}
          currentLon={settings?.weather_lon ?? '0'}
          onUpdate={refetch}
        />
      </Card>

      {/* Soil & Plant Reference */}
      <IrrigationReferenceCard lengthUnit={(settings?.length_unit as 'in' | 'cm') || 'in'} />

      {/* Cloud Sync */}
      <CloudSyncCard settings={settings} refetch={refetch} />

      {/* Advanced link */}
      <Link
        to="/advanced"
        className={`flex items-center justify-between rounded-2xl border border-outline-variant/15 px-6 py-4 transition-colors group ${
          hasBg ? 'glass hover:brightness-125' : 'bg-surface-container-low hover:bg-surface-container-high'
        }`}
      >
        <div className="flex items-center gap-3">
          <Icon name="admin_panel_settings" className="text-on-surface-variant group-hover:text-primary transition-colors" size={20} />
          <div>
            <p className="text-sm font-medium text-on-surface">Advanced Settings</p>
            <p className="text-xs text-on-surface-variant">GPIO assignments, controller settings, and danger zone</p>
          </div>
        </div>
        <Icon name="chevron_right" className="text-on-surface-variant" size={20} />
      </Link>
    </div>
  );
}

function TimezoneCard() {
  const id = useId();
  const { data: status, refetch } = usePolling(() => api.getSystemStatus(), 30000);
  const action = useAction(() => { void refetch(); });
  const current = status?.timezone;
  if (!current) return null;

  const save = (timezone: string) => {
    void action.run('timezone', 'The time zone wasn’t changed.', () => api.updateSettings({ timezone }));
  };
  const localTime = new Intl.DateTimeFormat(USER_LOCALE, {
    timeZone: current, weekday: 'short', hour: '2-digit', minute: '2-digit',
  }).format(new Date());

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex items-center gap-2 mb-4">
        <Icon name="schedule" className="text-primary" size={20} />
        <h2 className="font-headline text-headline-md text-on-surface">Time Zone</h2>
      </div>
      <div className="space-y-4">
        <ActionNotice action={action} />
        {!sameClock(current, DEVICE_TIMEZONE) && (
          <Notice tone="warning">
            <p>The controller’s clock doesn’t match this device. Schedules run on the controller’s time.</p>
            <button
              type="button"
              onClick={() => save(DEVICE_TIMEZONE)}
              disabled={action.busy}
              className="mt-2 min-h-11 rounded-lg bg-on-surface/10 px-3 text-sm font-medium text-on-surface hover:bg-on-surface/20 transition-colors disabled:opacity-60"
            >
              Use {timezoneLabel(DEVICE_TIMEZONE)}
            </button>
          </Notice>
        )}
        <div>
          <label htmlFor={id} className="mb-2 block text-label-sm uppercase text-on-surface-variant">
            Controller time zone
          </label>
          <TimezoneSelect id={id} value={current} onChange={save} disabled={action.busy} describedBy={`${id}-hint`} />
          <p id={`${id}-hint`} className="mt-2 text-xs text-on-surface-variant">
            It’s {localTime} there now. Schedules run on this clock.
          </p>
        </div>
      </div>
    </Card>
  );
}

function ThemePickerCard() {
  const { theme, setTheme } = useTheme();

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex items-center gap-2 mb-4">
        <Icon name="palette" className="text-primary" size={20} />
        <h2 className="font-headline text-headline-md text-on-surface">Background</h2>
      </div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={theme === t.id}
            onClick={() => setTheme(t.id)}
            className={`flex flex-col items-center gap-2 rounded-xl p-2 transition-all ${
              theme === t.id
                ? 'ring-2 ring-primary bg-surface-container-high'
                : 'hover:bg-surface-container-low'
            }`}
          >
            {t.image ? (
              <div
                className="w-full aspect-video rounded-lg bg-cover bg-center border border-outline-variant/20"
                style={{ backgroundImage: `url(${t.image})` }}
              />
            ) : (
              <div className="w-full aspect-video rounded-lg border border-outline-variant/20 bg-surface flex items-center justify-center">
                <Icon name="block" size={20} className="text-on-surface-muted" />
              </div>
            )}
            <span className={`text-xs font-medium ${
              theme === t.id ? 'text-primary' : 'text-on-surface-variant'
            }`}>
              {t.name}
            </span>
          </button>
        ))}
      </div>
    </Card>
  );
}

function FlowSettingsCard() {
  const [flowSettings, setFlowSettings] = useState<api.FlowSettings | null>(null);
  const action = useAction();
  const { run } = action;
  const settingsRef = useRef(flowSettings);
  settingsRef.current = flowSettings;

  useEffect(() => {
    void run('load', 'Couldn’t load the flow sensor settings.', async () => setFlowSettings(await api.getFlowSettings()));
  }, [run]);

  const toggle = useCallback(async (key: 'flowMonitoringEnabled' | 'flowSafetyEnabled') => {
    const current = settingsRef.current;
    if (!current) return;
    const newValue = !current[key];
    // Optimistic update
    setFlowSettings(prev => prev ? { ...prev, [key]: newValue } : prev);
    const name = key === 'flowSafetyEnabled' ? 'Flow Safety' : 'Flow Monitoring';
    const saved = await run(key, `Couldn’t turn ${name} ${newValue ? 'on' : 'off'}.`, async () => {
      setFlowSettings(await api.updateFlowSettings({ [key]: newValue }));
    });
    // Revert on failure
    if (!saved) setFlowSettings(prev => prev ? { ...prev, [key]: !newValue } : prev);
  }, [run]);

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex items-center gap-2 mb-4">
        <Icon name="sensors" className="text-primary" size={20} />
        <h2 className="font-headline text-headline-md text-on-surface">Flow Sensor</h2>
      </div>

      <ActionNotice action={action} className="mb-4" />

      <div className="space-y-4">
        {/* Flow Monitoring Toggle */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-on-surface">Flow Monitoring</p>
            <p className="text-xs text-on-surface-variant">
              Track real-time flow rate and record usage history
            </p>
          </div>
          <Switch label="Flow Monitoring" checked={!!(flowSettings?.flowMonitoringEnabled)} onChange={() => toggle('flowMonitoringEnabled')} disabled={!flowSettings} />
        </div>

        <div className="border-t border-outline-variant/15" />

        {/* Flow Safety Toggle */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-on-surface">Flow Safety</p>
            <p className="text-xs text-on-surface-variant">
              Leak detection, no-flow alerts, and excessive flow protection
            </p>
          </div>
          <Switch label="Flow Safety" checked={!!(flowSettings?.flowSafetyEnabled && flowSettings?.flowMonitoringEnabled)} onChange={() => toggle('flowSafetyEnabled')} disabled={!flowSettings?.flowMonitoringEnabled} />
        </div>

        {!flowSettings?.flowMonitoringEnabled && flowSettings?.flowSafetyEnabled && (
          <p className="text-xs text-secondary">
            Flow monitoring must be enabled for safety features to work.
          </p>
        )}
      </div>
    </Card>
  );
}

function MatterCard({ matter }: { matter: api.MatterStatus }) {
  const [showCode, setShowCode] = useState(false);

  return (
    <Card className="p-4 sm:p-6" accent={matter.running ? 'cyan' : 'none'}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <MatterLogo className="w-5 h-5 text-primary" />
          <h2 className="font-headline text-headline-md text-on-surface">Matter Smart Home</h2>
        </div>
        {matter.enabled ? (
          <StatusChip
            label={matter.running ? (matter.commissioned ? 'Paired' : 'Ready') : 'Starting'}
            color={matter.running ? 'cyan' : 'amber'}
            pulse={matter.running && !matter.commissioned}
          />
        ) : (
          <StatusChip label="Disabled" color="neutral" />
        )}
      </div>

      {!matter.enabled && (
        <p className="text-sm text-on-surface-variant max-w-[60ch]">
          Matter is not enabled. Set <code className="text-primary bg-surface-container-high px-1.5 py-0.5 rounded text-xs font-mono">MATTER_ENABLED=true</code> in your environment to enable smart home integration.
        </p>
      )}

      {matter.enabled && matter.running && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <InfoField label="Protocol" value="Matter" />
            <InfoField label="Port" value={String(matter.port)} />
            <InfoField label="Status" value={matter.commissioned ? 'Commissioned' : 'Awaiting Pairing'} />
          </div>

          {/* Compatible platforms */}
          <div className="flex items-center gap-2 pt-2">
            <span className="text-label-sm uppercase text-on-surface-variant">Works with</span>
            <div className="flex items-center gap-3 text-on-surface-variant">
              <span title="Apple Home"><Icon name="home" size={16} /><span className="sr-only">Apple Home</span></span>
              <span title="Google Home"><Icon name="nest_cam_wired_stand" size={16} /><span className="sr-only">Google Home</span></span>
              <span title="Amazon Alexa"><Icon name="speaker" size={16} /><span className="sr-only">Amazon Alexa</span></span>
            </div>
          </div>

          {/* Pairing code section */}
          {!matter.commissioned && matter.manualPairingCode && (
            <div className="rounded-lg bg-surface-container-low border border-outline-variant/15 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-on-surface">Pairing Code</span>
                <button
                  type="button"
                  aria-expanded={showCode}
                  aria-label={showCode ? 'Hide pairing code' : 'Show pairing code'}
                  onClick={() => setShowCode(!showCode)}
                  className="text-xs text-primary hover:text-primary-light transition-colors flex items-center gap-1"
                >
                  <Icon name={showCode ? 'visibility_off' : 'visibility'} size={14} />
                  {showCode ? 'Hide' : 'Show'}
                </button>
              </div>
              {showCode ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-label-sm uppercase text-on-surface-variant w-16">Manual</span>
                    <code className="font-mono text-lg tracking-[0.3em] text-primary select-all">
                      {matter.manualPairingCode}
                    </code>
                  </div>
                  {matter.qrPairingCode && (
                    <div className="flex flex-col items-center gap-3 pt-2">
                      <div className="bg-white p-3 rounded-lg">
                        <QRCodeSVG
                          value={matter.qrPairingCode}
                          size={180}
                          level="M"
                          bgColor="#ffffff"
                          fgColor="#000000"
                        />
                      </div>
                      <code className="font-mono text-xs text-on-surface-muted break-all select-all max-w-[220px] text-center">
                        {matter.qrPairingCode}
                      </code>
                    </div>
                  )}
                  <p className="text-xs text-on-surface-variant pt-1 text-center">
                    Scan with Apple Home, Google Home, or Alexa to pair.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-on-surface-variant">
                  Tap "Show" to reveal the pairing code for your smart home app.
                </p>
              )}
            </div>
          )}

          {matter.commissioned && (
            <p className="text-sm text-on-surface-variant">
              Your HYDRA controller is paired and visible in your smart home app. Each zone appears as a water valve.
            </p>
          )}
        </div>
      )}

      {matter.enabled && !matter.running && (
        <p className="text-sm text-on-surface-variant">
          Matter server is starting up. This may take a moment...
        </p>
      )}
    </Card>
  );
}

function SoilSettingsCard({ zones }: { zones?: api.ZoneState[] | null }) {
  const [soilSettings, setSoilSettings] = useState<api.SoilSettings | null>(null);
  const [devices, setDevices] = useState<api.SoilDevice[]>([]);
  const [mqttStatus, setMqttStatus] = useState<api.MqttStatus | null>(null);
  const thresholdId = useId();
  const [unavailable, setUnavailable] = useState(false);
  const [thresholdError, setThresholdError] = useState<string | null>(null);
  const action = useAction();
  const { run } = action;
  const saving = action.isPending('threshold');
  const [threshold, setThreshold] = useState('60');
  const settingsRef = useRef(soilSettings);
  settingsRef.current = soilSettings;

  useEffect(() => {
    void run('load', 'Couldn’t load the soil sensor settings.', async () => {
      try {
        const [loaded, found, mqtt] = await Promise.all([api.getSoilSettings(), api.getSoilDevices(), api.getMqttStatus()]);
        setSoilSettings(loaded);
        setThreshold(String(loaded.moistureSkipThreshold));
        setDevices(found);
        setMqttStatus(mqtt);
      } catch (e) {
        // Controllers without an MQTT broker don't have these routes at all.
        if (!(e instanceof api.ApiError && e.status === 404)) throw e;
        setUnavailable(true);
      }
    });
  }, [run]);

  const toggleEnabled = useCallback(async () => {
    const current = settingsRef.current;
    if (!current) return;
    const newValue = !current.moistureSkipEnabled;
    setSoilSettings(prev => prev ? { ...prev, moistureSkipEnabled: newValue } : prev);
    const saved = await run('toggle', `Couldn’t turn Moisture-Based Skip ${newValue ? 'on' : 'off'}.`, async () => {
      setSoilSettings(await api.updateSoilSettings({ moistureSkipEnabled: newValue }));
    });
    if (!saved) setSoilSettings(prev => prev ? { ...prev, moistureSkipEnabled: !newValue } : prev);
  }, [run]);

  const saveThreshold = useCallback(async () => {
    const val = parseFloat(threshold);
    if (isNaN(val) || val < 1 || val > 100) {
      setThresholdError('Enter a percentage from 1 to 100.');
      return;
    }
    setThresholdError(null);
    if (val === settingsRef.current?.moistureSkipThreshold) return;
    await run('threshold', 'Couldn’t save the skip threshold.', async () => {
      setSoilSettings(await api.updateSoilSettings({ moistureSkipThreshold: val }));
    });
  }, [run, threshold]);

  const handleZoneMapping = useCallback(async (device: string, zone: number | null) => {
    await run(`map-${device}`, `Couldn’t change the zone for ${device}.`, async () => {
      await api.setSoilZoneMapping(device, zone);
      setDevices(await api.getSoilDevices());
    });
  }, [run]);

  const isOn = soilSettings?.moistureSkipEnabled ?? false;

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Icon name="grass" className="text-primary" size={20} />
          <h2 className="font-headline text-headline-md text-on-surface">Soil Sensors</h2>
        </div>
        {mqttStatus && (
          <StatusChip
            label={mqttStatus.connected ? `${mqttStatus.devices} sensor${mqttStatus.devices !== 1 ? 's' : ''}` : 'Disconnected'}
            color={mqttStatus.connected ? 'cyan' : 'neutral'}
            pulse={mqttStatus.connected && mqttStatus.devices > 0}
          />
        )}
      </div>

      <ActionNotice action={action} className="mb-4" />

      {/* MQTT Status */}
      {(unavailable || (mqttStatus && !mqttStatus.connected)) && (
        <div className="rounded-lg bg-surface-container-low border border-outline-variant/15 p-3 mb-4">
          <p className="text-sm text-on-surface-variant">
            MQTT broker not connected. Set <code className="text-primary bg-surface-container-high px-1.5 py-0.5 rounded text-xs font-mono">MQTT_BROKER</code> in your environment (e.g. <code className="text-primary bg-surface-container-high px-1.5 py-0.5 rounded text-xs font-mono">mqtt://localhost:1883</code>).
          </p>
        </div>
      )}

      <div className="space-y-4">
        {/* Moisture Skip Toggle */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-on-surface">Moisture-Based Skip</p>
            <p className="text-xs text-on-surface-variant">
              Skip irrigation when soil moisture exceeds threshold
            </p>
          </div>
          <Switch label="Moisture-Based Skip" checked={!!(isOn)} onChange={() => { void toggleEnabled(); }} disabled={!soilSettings} />
        </div>

        {/* Threshold */}
        {isOn && (
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <label htmlFor={thresholdId} className="text-label-sm uppercase text-on-surface-variant block mb-1">
                Skip Threshold
              </label>
              <div className="flex items-center gap-2">
                <input
                  id={thresholdId}
                  type="number"
                  aria-invalid={!!thresholdError}
                  aria-describedby={thresholdError ? `${thresholdId}-error` : undefined}
                  min="1"
                  max="100"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  onBlur={saveThreshold}
                  onKeyDown={(e) => e.key === 'Enter' && saveThreshold()}
                  className="w-20 rounded-lg border border-outline-variant/20 bg-surface-container-low px-3 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <span className="text-sm text-on-surface-variant">% moisture</span>
                {saving && <span role="status" className="text-xs text-primary">Saving…</span>}
              </div>
              {thresholdError && <p id={`${thresholdId}-error`} role="alert" className="mt-1.5 text-sm text-critical">{thresholdError}</p>}
            </div>
          </div>
        )}

        <div className="border-t border-outline-variant/15" />

        {/* Device → Zone Mapping */}
        <div>
          <p className="text-sm font-medium text-on-surface mb-1">Device Mapping</p>
          <p className="text-xs text-on-surface-variant mb-3">
            Assign each sensor to a zone for per-zone skip, or leave as "General" for rain detection.
          </p>

          {devices.length === 0 ? (
            <div className="rounded-lg bg-surface-container-low border border-outline-variant/15 p-4 text-center">
              <Icon name="sensors_off" className="text-on-surface-muted mx-auto mb-2" size={28} />
              <p className="text-sm text-on-surface-variant">
                No sensors discovered yet. Sensors appear here once they send their first reading.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {devices.map((d) => (
                <div key={d.device} className="flex flex-col gap-2 rounded-lg bg-surface-container-low border border-outline-variant/10 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon
                      name={d.discovered ? 'sensors_off' : 'sensors'}
                      className={d.discovered ? 'text-on-surface-muted shrink-0' : 'text-on-surface-variant shrink-0'}
                      size={16}
                    />
                    <div className="min-w-0">
                      <p className="text-sm text-on-surface truncate">{d.device}</p>
                      <p className="text-xs text-on-surface-variant">
                        {d.model && <span className="text-primary">{d.model}</span>}
                        {d.model && ' · '}
                        {d.discovered
                          ? <span className="text-secondary">Awaiting first reading</span>
                          : <>Last seen: {formatAge(d.lastSeen)}</>
                        }
                      </p>
                    </div>
                  </div>
                  <select
                    aria-label={`Zone for sensor ${d.device}`}
                    disabled={action.isPending(`map-${d.device}`)}
                    value={d.zone ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      handleZoneMapping(d.device, val ? parseInt(val, 10) : null);
                    }}
                    className="min-w-0 rounded-lg border border-outline-variant/20 bg-surface-container px-2.5 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="">General</option>
                    {zones?.map((z) => (
                      <option key={z.zone} value={z.zone}>
                        Zone {z.zone} — {z.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function formatAge(timestamp: string): string {
  const diff = Date.now() - new Date(timestamp).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function UnitsCard({ settings, onUpdate }: { settings?: Record<string, string> | null; onUpdate: () => void }) {
  const lengthUnit = (settings?.length_unit as 'in' | 'cm') || 'in';
  const tempUnit = (settings?.temp_unit as 'F' | 'C') || 'F';

  const action = useAction(onUpdate);
  const { run } = action;

  const setLength = useCallback(async (unit: 'in' | 'cm') => {
    await run('length', 'Couldn’t save the length unit.', () => api.updateSettings({ length_unit: unit }));
  }, [run]);

  const setTemp = useCallback(async (unit: 'F' | 'C') => {
    await run('temp', 'Couldn’t save the temperature unit.', () => api.updateSettings({ temp_unit: unit }));
  }, [run]);

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex items-center gap-2 mb-4">
        <Icon name="straighten" className="text-primary" size={20} />
        <h2 className="font-headline text-headline-md text-on-surface">Units</h2>
      </div>
      <ActionNotice action={action} className="mb-4" />
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-on-surface">Temperature</p>
            <p className="text-xs text-on-surface-variant">Weather, heat wave threshold, and sensor readings</p>
          </div>
          <div role="group" aria-label="Temperature unit" className="flex shrink-0 rounded-lg overflow-hidden border border-outline-variant/20">
            <button
              type="button"
              aria-pressed={tempUnit === 'F'}
              onClick={() => setTemp('F')}
              className={`tap px-4 py-1.5 text-sm font-medium transition-colors ${
                tempUnit === 'F' ? 'bg-primary text-black' : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              °F
            </button>
            <button
              type="button"
              aria-pressed={tempUnit === 'C'}
              onClick={() => setTemp('C')}
              className={`tap px-4 py-1.5 text-sm font-medium transition-colors ${
                tempUnit === 'C' ? 'bg-primary text-black' : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              °C
            </button>
          </div>
        </div>

        <div className="border-t border-outline-variant/15" />

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-on-surface">Length</p>
            <p className="text-xs text-on-surface-variant">Soil intake rates, root depths, and precipitation</p>
          </div>
          <div role="group" aria-label="Length unit" className="flex shrink-0 rounded-lg overflow-hidden border border-outline-variant/20">
            <button
              type="button"
              aria-pressed={lengthUnit === 'in'}
              onClick={() => setLength('in')}
              className={`tap px-4 py-1.5 text-sm font-medium transition-colors ${
                lengthUnit === 'in' ? 'bg-primary text-black' : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              Inches
            </button>
            <button
              type="button"
              aria-pressed={lengthUnit === 'cm'}
              onClick={() => setLength('cm')}
              className={`tap px-4 py-1.5 text-sm font-medium transition-colors ${
                lengthUnit === 'cm' ? 'bg-primary text-black' : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              cm
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
}

function ZoneNameEditor({ zone, name, onRename }: { zone: number; name: string; onRename: () => void }) {
  const id = useId();
  const [draft, setDraft] = useState(name);
  const action = useAction(onRename);
  const { run } = action;
  const saving = action.isPending('save');

  useEffect(() => { setDraft(name); }, [name]);

  const save = useCallback(async () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === name) { setDraft(name); return; }
    await run('save', 'Couldn’t save the zone name.', () => api.updateZone(zone, { name: trimmed }));
  }, [run, draft, name, zone]);

  return (
    <div>
      <label htmlFor={id} className="text-label-sm uppercase text-on-surface-variant block mb-1.5">Zone Name</label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          maxLength={32}
          className="min-w-0 flex-1 rounded-lg border border-outline-variant/20 bg-surface-container-low px-3 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        {saving && <span role="status" className="text-xs text-primary">Saving…</span>}
      </div>
      <ActionNotice action={action} className="mt-2" />
    </div>
  );
}

function ZoneProfilesCard({ lengthUnit }: { lengthUnit: 'in' | 'cm' }) {
  const { data: profiles, error, refetch } = useApi(() => api.getZoneProfiles());
  const action = useAction(() => { void refetch(); });
  const { run } = action;
  const { data: hardiness } = useApi(() => api.getHardinessZone());
  const [expandedZone, setExpandedZone] = useState<number | null>(null);

  // Parse hardiness zone number for filtering (e.g. "5a" → 5)
  const zoneNumber = hardiness?.zone ? parseInt(hardiness.zone) : null;

  const handleUpdate = useCallback(async (zone: number, field: 'soilType' | 'plantType', value: string | null) => {
    await run(`profile-${zone}`, `Couldn’t change the ${field === 'soilType' ? 'soil' : 'plant'} type for zone ${zone}.`, () =>
      api.updateZoneProfile(zone, { [field]: value || null }));
  }, [run]);

  const handleSmartToggle = useCallback(async (zone: number, enabled: boolean) => {
    await run(`profile-${zone}`, `Couldn’t turn Smart Irrigation ${enabled ? 'on' : 'off'} for zone ${zone}.`, () =>
      api.updateZoneProfile(zone, { smartEnabled: enabled }));
  }, [run]);

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex items-center gap-2 mb-4">
        <Icon name="landscape" className="text-primary" size={20} />
        <h2 className="font-headline text-headline-md text-on-surface">Zone Profiles</h2>
      </div>
      <p className="text-xs text-on-surface-variant mb-4">
        Set soil and plant type per zone for smarter irrigation calculations.
      </p>

      <ActionNotice action={action} className="mb-4" />

      {!profiles ? (
        error
          ? <Notice onRetry={() => { void refetch(); }}>Couldn’t load the zone profiles. {error}</Notice>
          : <p className="text-sm text-on-surface-variant">Loading zone profiles…</p>
      ) : profiles.length === 0 ? (
        <p className="text-sm text-on-surface-variant">No zones configured.</p>
      ) : (
        <div className="space-y-2">
          {profiles.map((p) => {
            const soil = getSoilProfile(p.soilType);
            const plant = getPlantProfile(p.plantType);
            const isExpanded = expandedZone === p.zone;

            return (
              <div key={p.zone} className="rounded-lg bg-surface-container-low border border-outline-variant/10 overflow-hidden">
                {/* Summary row */}
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedZone(isExpanded ? null : p.zone)}
                  className="tap flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-surface-container transition-colors sm:px-4"
                >
                  <span className="text-xs tabular-nums text-on-surface-variant w-6 shrink-0">
                    {String(p.zone).padStart(2, '0')}
                  </span>
                  {/* Phones: name first, details on their own line below it */}
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <span className="min-w-0 break-words text-sm font-medium text-on-surface">{p.name}</span>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:shrink-0">
                      {soil && (
                        <span className="flex items-center gap-1.5">
                          <span className={`h-3 w-3 rounded-full ${soil.color}`} />
                          <span className="text-xs text-on-surface-variant">{soil.label}</span>
                        </span>
                      )}
                      {plant && (
                        <span className="flex items-center gap-1.5">
                          <Icon name={plant.icon} size={14} className="text-on-surface-variant" />
                          <span className="text-xs text-on-surface-variant">{plant.label}</span>
                        </span>
                      )}
                      {p.smartEnabled && soil && plant && (
                        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-label-sm font-bold uppercase text-primary">
                          Smart
                        </span>
                      )}
                      {!soil && !plant && (
                        <span className="text-xs text-on-surface-muted">Not configured</span>
                      )}
                    </div>
                  </div>
                  <Icon name={isExpanded ? 'expand_less' : 'expand_more'} size={18} className="shrink-0 text-on-surface-variant" />
                </button>

                {/* Expanded config */}
                {isExpanded && (
                  <div className="px-3 pb-4 space-y-4 border-t sm:px-4 border-outline-variant/10 pt-3">
                    {/* Zone Name */}
                    <ZoneNameEditor zone={p.zone} name={p.name} onRename={refetch} />

                    {/* Soil Type */}
                    <div>
                      <p className="text-label-sm uppercase text-on-surface-variant mb-2">Soil Type</p>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-9">
                        {SOIL_PROFILES.map((s) => (
                          <button
                            key={s.key}
                            type="button"
                            aria-pressed={p.soilType === s.key}
                            onClick={() => handleUpdate(p.zone, 'soilType', p.soilType === s.key ? null : s.key)}
                            className="flex flex-col items-center gap-1.5 rounded-lg p-2 transition-all hover:bg-surface-container"
                          >
                            <div className={`h-10 w-10 rounded-full ${s.color} ${
                              p.soilType === s.key ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface-container-low' : ''
                            }`} />
                            <span className="text-xs text-on-surface-variant text-center leading-tight">{s.label}</span>
                          </button>
                        ))}
                        {p.soilType && (
                          <button
                            type="button"
                            aria-label="Clear soil type"
                            onClick={() => handleUpdate(p.zone, 'soilType', null)}
                            className="flex flex-col items-center gap-1.5 rounded-lg p-2 transition-all hover:bg-surface-container"
                          >
                            <div className="h-10 w-10 rounded-full bg-surface-container-high flex items-center justify-center border border-outline-variant/20">
                              <Icon name="close" size={16} className="text-on-surface-muted" />
                            </div>
                            <span className="text-xs text-on-surface-variant text-center leading-tight">Clear</span>
                          </button>
                        )}
                      </div>
                      {soil && (
                        <p className="mt-2 text-xs text-on-surface-variant">
                          Intake rate: <span className="text-on-surface font-medium">{formatRate(soil.intakeRate, lengthUnit)}</span>
                        </p>
                      )}
                    </div>

                    {/* Plant Type */}
                    <div>
                      <p className="text-label-sm uppercase text-on-surface-variant mb-2">
                        Plant Type
                        {zoneNumber && <span className="normal-case tracking-normal ml-1 text-primary">(Zone {hardiness?.zone?.toUpperCase()})</span>}
                      </p>
                      {(() => {
                        const { recommended, other } = getPlantProfilesForZone(zoneNumber);
                        return (
                          <>
                            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-9">
                              {recommended.map((pl) => (
                                <button
                                  key={pl.key}
                                  type="button"
                                  aria-pressed={p.plantType === pl.key}
                                  onClick={() => handleUpdate(p.zone, 'plantType', p.plantType === pl.key ? null : pl.key)}
                                  className="flex flex-col items-center gap-1.5 rounded-lg p-2 transition-all hover:bg-surface-container"
                                >
                                  <div className={`h-10 w-10 rounded-full flex items-center justify-center ${
                                    p.plantType === pl.key ? 'bg-primary/20' : 'bg-surface-container-high'
                                  }`}>
                                    <Icon name={pl.icon} size={20} className={p.plantType === pl.key ? 'text-primary' : 'text-on-surface-variant'} />
                                  </div>
                                  <span className="text-xs text-on-surface-variant text-center leading-tight">{pl.label}</span>
                                </button>
                              ))}
                              {p.plantType && (
                                <button
                                  type="button"
                                  aria-label="Clear plant type"
                                  onClick={() => handleUpdate(p.zone, 'plantType', null)}
                                  className="flex flex-col items-center gap-1.5 rounded-lg p-2 transition-all hover:bg-surface-container"
                                >
                                  <div className="h-10 w-10 rounded-full bg-surface-container-high flex items-center justify-center border border-outline-variant/20">
                                    <Icon name="close" size={16} className="text-on-surface-muted" />
                                  </div>
                                  <span className="text-xs text-on-surface-variant text-center leading-tight">Clear</span>
                                </button>
                              )}
                            </div>
                            {other.length > 0 && (
                              <details className="mt-2">
                                <summary className="coarse:py-3.5 text-xs text-on-surface-muted cursor-pointer hover:text-on-surface-variant transition-colors">
                                  {other.length} more (not recommended for your zone)
                                </summary>
                                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-9 mt-2">
                                  {other.map((pl) => (
                                    <button
                                      key={pl.key}
                                      type="button"
                                      aria-pressed={p.plantType === pl.key}
                                      onClick={() => handleUpdate(p.zone, 'plantType', p.plantType === pl.key ? null : pl.key)}
                                      className="flex flex-col items-center gap-1.5 rounded-lg p-2 transition-all hover:bg-surface-container"
                                    >
                                      <div className={`h-10 w-10 rounded-full flex items-center justify-center ${
                                        p.plantType === pl.key ? 'bg-primary/20' : 'bg-surface-container-high'
                                      }`}>
                                        <Icon name={pl.icon} size={20} className={p.plantType === pl.key ? 'text-primary' : 'text-on-surface-variant'} />
                                      </div>
                                      <span className="text-xs text-on-surface-variant text-center leading-tight">{pl.label}</span>
                                    </button>
                                  ))}
                                </div>
                              </details>
                            )}
                          </>
                        );
                      })()}
                      {plant && (
                        <p className="mt-2 text-xs text-on-surface-variant">
                          Root depth: <span className="text-on-surface font-medium">{formatLength(plant.rootDepth, lengthUnit)}</span>
                          {' · '}Crop coeff: <span className="text-on-surface font-medium">{plant.kc}</span>
                        </p>
                      )}
                    </div>

                    {/* Smart Irrigation Toggle */}
                    <div className="border-t border-outline-variant/10 pt-3">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-on-surface">Smart Irrigation</p>
                          <p className="text-xs text-on-surface-variant">
                            {soil && plant
                              ? 'Auto-generate a weekly schedule with smart duration based on your zone profile'
                              : 'Set both soil and plant type to enable'}
                          </p>
                        </div>
                        <Switch label={`Smart Irrigation for ${p.name}`} checked={!!(p.smartEnabled && soil && plant)} onChange={() => handleSmartToggle(p.zone, !p.smartEnabled)} disabled={!soil || !plant} />
                      </div>
                      {p.smartEnabled && soil && plant && (
                        <SmartPreview zone={p.zone} lengthUnit={lengthUnit} soilType={p.soilType} plantType={p.plantType} />
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function HardinessZoneCard({ tempUnit }: { tempUnit: 'F' | 'C' }) {
  const { data: hardiness, error, refetch } = useApi(() => api.getHardinessZone());
  const action = useAction();
  const detecting = action.isPending('detect');
  const [showOverride, setShowOverride] = useState(false);

  const handleDetect = () => action.run('detect', 'Couldn’t detect your hardiness zone. Detection needs an internet connection.', async () => {
    await api.detectHardinessZone();
    refetch();
  });

  const handleOverride = async (code: string) => {
    await action.run('override', `Couldn’t set the hardiness zone to ${code.toUpperCase()}.`, async () => {
      await api.setHardinessZone(code);
      setShowOverride(false);
      refetch();
    });
  };

  const formatTemp = (f: number) => {
    if (tempUnit === 'C') return `${fToC(f).toFixed(0)}°C`;
    return `${f.toFixed(0)}°F`;
  };

  /** Format the zone's temp range label respecting the user's temp unit */
  const formatZoneLabel = (label: string) => {
    if (tempUnit !== 'C') return label;
    // label is like "-30°F to -25°F" — parse and convert
    const match = label.match(/(-?\d+)°F to (-?\d+)°F/);
    if (!match) return label;
    return `${fToC(Number(match[1])).toFixed(0)}°C to ${fToC(Number(match[2])).toFixed(0)}°C`;
  };

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex items-center gap-2 mb-4">
        <Icon name="thermostat" className="text-primary" size={20} />
        <h2 className="font-headline text-headline-md text-on-surface">Hardiness Zone</h2>
      </div>
      <p className="text-xs text-on-surface-variant mb-4 max-w-[60ch]">
        USDA Plant Hardiness Zone based on your location's historical winter temperatures. Used to recommend appropriate plant types.
      </p>

      <ActionNotice action={action} className="mb-4" />
      {!hardiness && error && (
        <Notice className="mb-4" onRetry={() => { void refetch(); }}>Couldn’t load your hardiness zone. {error}</Notice>
      )}

      {hardiness?.zone ? (
        <div className="space-y-4">
          {/* Zone display */}
          <div className="flex items-center gap-4 p-4 rounded-lg bg-surface-container-lowest border border-outline-variant/10">
            <div className="h-14 w-14 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
              <span className="font-headline text-xl text-primary font-bold">{hardiness.zone.toUpperCase()}</span>
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-label-sm uppercase text-on-surface-variant block">
                {hardiness.auto ? 'Auto-detected' : 'Manual override'}
              </span>
              <span className="text-sm font-medium text-on-surface block">
                {hardiness.label ? formatZoneLabel(hardiness.label) : ''}
                {hardiness.minTempF != null && ` (observed min: ${formatTemp(hardiness.minTempF)})`}
              </span>
              {hardiness.growingSeasonStart && hardiness.growingSeasonEnd && (
                <span className="text-xs text-on-surface-variant">
                  Growing season: {hardiness.growingSeasonStart} to {hardiness.growingSeasonEnd}
                </span>
              )}
            </div>
          </div>

          {/* Recommended plant types */}
          {hardiness.recommendedPlantTypes.length > 0 && (
            <div>
              <p className="text-label-sm uppercase text-on-surface-variant mb-2">Recommended for your zone</p>
              <div className="flex flex-wrap gap-2">
                {hardiness.recommendedPlantTypes.slice(0, 6).map((key) => {
                  const plant = PLANT_PROFILES.find(p => p.key === key);
                  if (!plant) return null;
                  return (
                    <span key={key} className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1">
                      <Icon name={plant.icon} size={14} className="text-primary" />
                      <span className="text-xs text-primary font-medium">{plant.label}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleDetect}
              disabled={detecting}
              className="tap flex items-center gap-2 rounded-lg bg-primary/10 px-4 py-2 text-sm text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
            >
              <Icon name={detecting ? 'sync' : 'autorenew'} size={16} className={detecting ? 'animate-spin' : ''} />
              {detecting ? 'Detecting…' : 'Re-detect'}
            </button>
            <button
              type="button"
              aria-expanded={showOverride}
              onClick={() => setShowOverride(!showOverride)}
              className="tap flex items-center gap-2 rounded-lg bg-surface-container-high px-4 py-2 text-sm text-on-surface-variant hover:bg-surface-container-highest transition-colors"
            >
              <Icon name="edit" size={16} />
              Override
            </button>
          </div>

          {/* Override selector */}
          {showOverride && hardiness.allZones && (
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5 p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/10 [@media(pointer:fine)]:max-h-48 [@media(pointer:fine)]:overflow-y-auto">
              {hardiness.allZones.map((z) => (
                <button
                  key={z.code}
                  type="button"
                  aria-pressed={z.code === hardiness.zone}
                  aria-label={`${z.code.toUpperCase()}, ${formatZoneLabel(z.label)}`}
                  onClick={() => handleOverride(z.code)}
                  className={`tap rounded-md px-2 py-1.5 text-xs tabular-nums transition-colors ${
                    z.code === hardiness.zone
                      ? 'bg-primary/20 text-primary font-bold'
                      : 'hover:bg-surface-container-high text-on-surface-variant'
                  }`}
                  title={formatZoneLabel(z.label)}
                >
                  {z.code.toUpperCase()}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-on-surface-variant">
            No hardiness zone detected yet. Click below to auto-detect from your weather location.
          </p>
          <button
            onClick={handleDetect}
            disabled={detecting}
            className="tap flex items-center gap-2 rounded-lg bg-primary/10 px-4 py-2.5 text-sm text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
          >
            <Icon name={detecting ? 'sync' : 'search'} size={18} className={detecting ? 'animate-spin' : ''} />
            {detecting ? 'Detecting…' : 'Detect Hardiness Zone'}
          </button>
        </div>
      )}
    </Card>
  );
}

function fToC(f: number): number { return (f - 32) * 5 / 9; }
function cToF(c: number): number { return c * 9 / 5 + 32; }

function HeatWaveCard({ settings, onUpdate }: { settings?: Record<string, string> | null; onUpdate: () => void }) {
  const enabled = settings?.heat_wave_boost_enabled !== 'false';
  const tempUnit = (settings?.temp_unit as 'F' | 'C') || 'F';
  const storedF = parseFloat(settings?.heat_wave_threshold_f ?? '95');
  const displayVal = tempUnit === 'C' ? Math.round(fToC(storedF)) : storedF;
  const id = useId();
  const [threshold, setThreshold] = useState(String(displayVal));
  const [invalid, setInvalid] = useState<string | null>(null);
  const action = useAction(onUpdate);
  const { run } = action;
  const saving = action.isPending('threshold');
  const [minAllowed, maxAllowed] = tempUnit === 'C' ? [21, 54] : [70, 130];

  useEffect(() => {
    const f = parseFloat(settings?.heat_wave_threshold_f ?? '95');
    setThreshold(String(tempUnit === 'C' ? Math.round(fToC(f)) : f));
  }, [settings?.heat_wave_threshold_f, tempUnit]);

  const toggleEnabled = useCallback(async () => {
    await run('toggle', `Couldn’t turn Auto-Boost Watering ${enabled ? 'off' : 'on'}.`, () =>
      api.updateSettings({ heat_wave_boost_enabled: enabled ? 'false' : 'true' }));
  }, [run, enabled]);

  const saveThreshold = useCallback(async () => {
    const val = parseFloat(threshold);
    if (isNaN(val) || val < minAllowed || val > maxAllowed) {
      setInvalid(`Enter a temperature from ${minAllowed} to ${maxAllowed}°${tempUnit}.`);
      return;
    }
    setInvalid(null);
    if (val === displayVal) return;
    const valF = tempUnit === 'C' ? Math.round(cToF(val)) : val;
    await run('threshold', 'Couldn’t save the temperature threshold.', () =>
      api.updateSettings({ heat_wave_threshold_f: String(valF) }));
  }, [run, threshold, tempUnit, displayVal, minAllowed, maxAllowed]);

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex items-center gap-2 mb-4">
        <Icon name="local_fire_department" className="text-primary" size={20} />
        <h2 className="font-headline text-headline-md text-on-surface">Heat Wave Protection</h2>
      </div>

      <ActionNotice action={action} className="mb-4" />

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-on-surface">Auto-Boost Watering</p>
            <p className="text-xs text-on-surface-variant">
              Increase smart irrigation duration during heat waves
            </p>
          </div>
          <Switch label="Auto-Boost Watering" checked={!!(enabled)} onChange={() => { void toggleEnabled(); }} />
        </div>

        {enabled && (
          <>
            <div className="border-t border-outline-variant/15" />
            <div className="flex items-center gap-3">
              <div>
                <label htmlFor={id} className="text-label-sm uppercase text-on-surface-variant block mb-1">
                  Temperature Threshold
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id={id}
                    type="number"
                    aria-invalid={!!invalid}
                    aria-describedby={invalid ? `${id}-error` : undefined}
                    min={minAllowed}
                    max={maxAllowed}
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                    onBlur={saveThreshold}
                    onKeyDown={(e) => e.key === 'Enter' && saveThreshold()}
                    className="w-20 rounded-lg border border-outline-variant/20 bg-surface-container-low px-3 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  <span className="text-sm text-on-surface-variant">°{tempUnit}</span>
                  {saving && <span role="status" className="text-xs text-primary">Saving…</span>}
                </div>
                {invalid && <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-critical">{invalid}</p>}
              </div>
            </div>
            <div className="rounded-lg bg-surface-container-low border border-outline-variant/10 p-3">
              <p className="text-xs text-on-surface-variant leading-relaxed">
                <span className="text-secondary font-medium">Warning</span> — 2+ days above {displayVal}°{tempUnit} → +25% water.
                <br />
                <span className="text-critical font-medium">Extreme</span> — 3+ days or peak above {Math.round(displayVal) + 10}°{tempUnit} → +50% water.
              </p>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

function SmartPreview({ zone, lengthUnit, soilType, plantType }: { zone: number; lengthUnit: 'in' | 'cm'; soilType: string | null; plantType: string | null }) {
  const { data } = useApi(() => api.getSmartDuration(zone), [soilType, plantType]);
  const { data: schedules } = useApi(() => api.getSchedules(zone), [soilType, plantType]);
  if (!data) return null;

  const smartSchedule = schedules?.find(s => s.smart);

  const dayLabels: Record<string, string> = { mon: 'M', tue: 'T', wed: 'W', thu: 'T', fri: 'F', sat: 'S', sun: 'S' };
  const dayOrder = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

  return (
    <div className="mt-2 rounded-lg bg-surface-container-high/50 p-3 space-y-1">
      {smartSchedule && (
        <>
          <div className="flex justify-between text-xs">
            <span className="text-on-surface-variant">Schedule</span>
            <div className="flex gap-0.5">
              {dayOrder.map(d => {
                const active = smartSchedule.days.split(',').includes(d);
                return (
                  <span key={d} className={`w-5 h-5 rounded-full text-xs flex items-center justify-center font-bold ${
                    active ? 'bg-primary/20 text-primary' : 'text-on-surface-muted'
                  }`}>
                    {dayLabels[d]}
                  </span>
                );
              })}
            </div>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-on-surface-variant">Start</span>
            <span className="text-on-surface">
              {smartSchedule.startMode === 'fixed'
                ? formatClock(smartSchedule.startTime)
                : `${smartSchedule.startMode} ${smartSchedule.startOffset >= 0 ? '+' : ''}${smartSchedule.startOffset}min`}
            </span>
          </div>
        </>
      )}
      <div className="flex justify-between text-xs">
        <span className="text-on-surface-variant">Calculated runtime</span>
        <span className="text-primary font-medium tabular-nums">{data.minutes} min</span>
      </div>
      <div className="flex justify-between text-xs">
        <span className="text-on-surface-variant">Water needed</span>
        <span className="text-on-surface tabular-nums">{formatLength(data.waterNeededIn, lengthUnit)}</span>
      </div>
      <div className="flex justify-between text-xs">
        <span className="text-on-surface-variant">Method</span>
        <span className="text-on-surface">{data.et0In != null ? <>Weather-based ({(data.et0In * 25.4).toFixed(1)} mm/day ET<sub>0</sub>)</> : 'Soil budget (no weather data)'}</span>
      </div>
      {data.heatWaveBoost > 1 && (
        <div className="flex justify-between text-xs">
          <span className="text-critical">Heat wave boost</span>
          <span className="text-critical font-medium">+{Math.round((data.heatWaveBoost - 1) * 100)}%</span>
        </div>
      )}
    </div>
  );
}

function IrrigationReferenceCard({ lengthUnit }: { lengthUnit: 'in' | 'cm' }) {
  const [open, setOpen] = useState(false);

  return (
    <Card className="p-4 sm:p-6">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="tap w-full flex items-center justify-between gap-3 text-left">
        <div className="flex items-center gap-2">
          <Icon name="menu_book" className="text-primary" size={20} />
          <h2 className="font-headline text-headline-md text-on-surface">Irrigation Reference</h2>
        </div>
        <Icon name={open ? 'expand_less' : 'expand_more'} size={20} className="text-on-surface-variant" />
      </button>

      {open && (
        <div className="mt-4 space-y-5">
          {/* Soil types table */}
          <div>
            <p className="text-label-sm uppercase text-on-surface-variant mb-2">Soil Types</p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-outline-variant/15">
                    <th className="text-left py-1.5 text-on-surface-variant font-normal">Type</th>
                    <th className="text-right py-1.5 text-on-surface-variant font-normal">Intake Rate</th>
                    <th className="text-right py-1.5 text-on-surface-variant font-normal">AWC</th>
                  </tr>
                </thead>
                <tbody>
                  {SOIL_PROFILES.map(s => (
                    <tr key={s.key} className="border-b border-outline-variant/5">
                      <td className="py-1.5 text-on-surface flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full ${s.color} shrink-0`} />
                        {s.label}
                      </td>
                      <td className="py-1.5 text-on-surface text-right tabular-nums">{formatRate(s.intakeRate, lengthUnit)}</td>
                      <td className="py-1.5 text-on-surface text-right tabular-nums">{formatLength(s.awc, lengthUnit)}/ft</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Plant types table */}
          <div>
            <p className="text-label-sm uppercase text-on-surface-variant mb-2">Plant Types</p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-outline-variant/15">
                    <th className="text-left py-1.5 text-on-surface-variant font-normal">Type</th>
                    <th className="text-right py-1.5 text-on-surface-variant font-normal">Root Depth</th>
                    <th className="text-right py-1.5 text-on-surface-variant font-normal">Kc</th>
                    <th className="text-right py-1.5 text-on-surface-variant font-normal">MAD</th>
                  </tr>
                </thead>
                <tbody>
                  {PLANT_PROFILES.map(p => (
                    <tr key={p.key} className="border-b border-outline-variant/5">
                      <td className="py-1.5 text-on-surface flex items-center gap-2">
                        <Icon name={p.icon} size={14} className="text-on-surface-variant shrink-0" />
                        {p.label}
                      </td>
                      <td className="py-1.5 text-on-surface text-right tabular-nums">{formatLength(p.rootDepth, lengthUnit)}</td>
                      <td className="py-1.5 text-on-surface text-right tabular-nums">{p.kc}</td>
                      <td className="py-1.5 text-on-surface text-right tabular-nums">{Math.round(p.mad * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-xs text-on-surface-muted leading-relaxed">
            Sources: USDA NRCS Soil Survey, FAO-56 (Allen et al.), EPA WaterSense.
            Kc = crop coefficient (× daily evaporation). MAD = management allowed depletion.
            AWC = available water capacity per foot of soil.
          </p>
        </div>
      )}
    </Card>
  );
}

interface RestorePlan {
  settings: SettingsBackup | null;
  zones: ZonesBackup | null;
  schedules: SchedulesBackup | null;
  flow: FlowBackup | null;
  soil: SoilBackup | null;
  replacing: number;
  skippedSchedules: number;
}

/** A 404 means "doesn't exist", which is fine here; anything else is a real failure. */
function ifMissing(e: unknown): null {
  if ((e instanceof CloudApiError || e instanceof api.ApiError) && e.status === 404) return null;
  throw e;
}

function cloudReason(e: unknown): string {
  if (e instanceof CloudApiError) return e.status === 401 ? 'Your sign-in was refused. Sign in and try again.' : e.message;
  if (e instanceof api.ApiError) return api.errorMessage(e);
  return 'The cloud service can’t be reached. Check your internet connection.';
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function CloudSyncCard({
  settings,
  refetch,
}: {
  settings: Record<string, string> | null | undefined;
  refetch: () => void;
}) {
  const [auth, setAuth] = useState<CloudUser | null>(() => getStoredAuth());
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [restore, setRestore] = useState<RestorePlan | null>(null);
  const { theme, setTheme } = useTheme();
  const hasBg = useHasBg();

  // Load last backup timestamp on sign-in
  useEffect(() => {
    if (!auth) return;
    listBackupKeys(auth.token)
      .then((keys) => {
        const latest = keys.reduce<string | null>((max, k) =>
          !max || k.updatedAt > max ? k.updatedAt : max, null);
        setLastBackup(latest);
      })
      .catch(() => {});
  }, [auth]);

  const handleAuth = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const res = tab === 'login'
        ? await cloudLogin(username, password)
        : await cloudRegister(username, password);
      storeAuth(res);
      setAuth(res);
      setUsername('');
      setPassword('');
      setStatus({ type: 'success', msg: tab === 'login' ? 'Signed in' : 'Account created' });
    } catch (err) {
      setStatus({ type: 'error', msg: cloudReason(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleBackup = async () => {
    if (!auth) return;
    if (!settings) {
      // Backing up now would overwrite good cloud values with blanks.
      setStatus({ type: 'error', msg: 'Your settings haven’t loaded yet, so nothing was backed up. Try again once they appear.' });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      setProgress('Backing up settings…');
      const settingsBackup: SettingsBackup = {
        theme,
        temp_unit: settings?.temp_unit,
        length_unit: settings?.length_unit,
        weather_lat: settings?.weather_lat,
        weather_lon: settings?.weather_lon,
        weather_location_name: settings?.weather_location_name,
      };
      const hardiness = await api.getHardinessZone();
      if (hardiness?.zone) settingsBackup.hardinessZone = hardiness.zone;
      await putBackupData(auth.token, 'settings', settingsBackup);

      setProgress('Backing up zones…');
      const profiles = await api.getZoneProfiles();
      await putBackupData(auth.token, 'zones', profiles satisfies ZonesBackup);

      setProgress('Backing up schedules…');
      const schedules = await api.getSchedules();
      const schedulesBackup: SchedulesBackup = schedules.map(
        ({ zone, name, startTime, startMode, startOffset, durationMinutes, days, enabled, rainSkip, priority, smart, expiresAt }) =>
          ({ zone, name, startTime, startMode, startOffset, durationMinutes, days, enabled, rainSkip, priority, smart, expiresAt })
      );
      await putBackupData(auth.token, 'schedules', schedulesBackup);

      setProgress('Backing up flow settings…');
      const flow = await api.getFlowSettings();
      await putBackupData(auth.token, 'flowSettings', flow satisfies FlowBackup);

      setProgress('Backing up soil settings…');
      const soil = await api.getSoilSettings().catch(ifMissing);
      if (soil) await putBackupData(auth.token, 'soilSettings', soil satisfies SoilBackup);

      setProgress('Backing up irrigation history…');
      const { logs } = await api.getLogs({ limit: 1000 });
      await putBackupData(auth.token, 'logs', logs);

      const now = new Date().toISOString();
      setLastBackup(now);
      setStatus({ type: 'success', msg: 'Full backup saved to cloud' });
    } catch (err) {
      setStatus({ type: 'error', msg: `Backup didn’t finish. ${cloudReason(err)}` });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  // Step 1: download and check the whole backup before touching the controller.
  const prepareRestore = async () => {
    if (!auth) return;
    setBusy(true);
    setStatus(null);
    setProgress('Checking your backup…');
    try {
      const load = <T,>(key: string) => getBackupData<T>(auth.token, key).then(r => r.data).catch(ifMissing);
      const [settingsData, zonesData, schedulesData, flow, soil, currentZones, currentSchedules] = await Promise.all([
        load<SettingsBackup>('settings'),
        load<ZonesBackup>('zones'),
        load<SchedulesBackup>('schedules'),
        load<FlowBackup>('flowSettings'),
        load<SoilBackup>('soilSettings'),
        api.getZones(),
        api.getSchedules(),
      ]);
      if (!settingsData && !zonesData && !schedulesData && !flow && !soil) {
        setStatus({ type: 'error', msg: 'There’s no backup to restore yet.' });
        return;
      }
      const known = new Set(currentZones.map(z => z.zone));
      setRestore({
        settings: settingsData,
        zones: zonesData?.filter(z => known.has(z.zone)) ?? null,
        schedules: schedulesData?.filter(x => known.has(x.zone)) ?? null,
        flow,
        soil,
        replacing: currentSchedules.length,
        skippedSchedules: schedulesData?.filter(x => !known.has(x.zone)).length ?? 0,
      });
    } catch (err) {
      setStatus({ type: 'error', msg: `Couldn’t read the backup, so nothing was changed. ${cloudReason(err)}` });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  // Step 2: apply it, and say exactly which parts didn't make it.
  const applyRestore = async (plan: RestorePlan) => {
    setRestore(null);
    setBusy(true);
    setStatus(null);
    const failed: string[] = [];
    const attempt = async (part: string, action: () => Promise<unknown>) => {
      setProgress(`Restoring ${part}…`);
      try {
        await action();
      } catch (err) {
        failed.push(`${part} (${cloudReason(err).replace(/\.$/, '')})`);
      }
    };

    const { settings: s, zones, schedules, flow, soil } = plan;
    if (s) {
      if (s.theme && THEMES.some(t => t.id === s.theme)) setTheme(s.theme as ThemeId);
      const updates: Record<string, string> = {};
      if (s.temp_unit) updates.temp_unit = s.temp_unit;
      if (s.length_unit) updates.length_unit = s.length_unit;
      if (s.weather_lat) updates.weather_lat = s.weather_lat;
      if (s.weather_lon) updates.weather_lon = s.weather_lon;
      if (s.weather_location_name) updates.weather_location_name = s.weather_location_name;
      if (Object.keys(updates).length) await attempt('settings', () => api.updateSettings(updates));
      const { hardinessZone } = s;
      if (hardinessZone) await attempt('hardiness zone', () => api.setHardinessZone(hardinessZone));
    }
    for (const z of zones ?? []) {
      await attempt(`zone ${z.zone}`, async () => {
        await api.updateZone(z.zone, { name: z.name });
        await api.updateZoneProfile(z.zone, { soilType: z.soilType, plantType: z.plantType, smartEnabled: z.smartEnabled });
      });
    }
    // After the zone profiles: turning smart irrigation on generates schedules,
    // and this replaces them with the backed-up set.
    if (schedules) await attempt('schedules', () => api.replaceSchedules(schedules));
    if (flow) await attempt('flow settings', () => api.updateFlowSettings(flow));
    if (soil) await attempt('soil settings', () => api.updateSoilSettings(soil));

    refetch();
    setProgress(null);
    setBusy(false);
    setStatus(failed.length === 0
      ? { type: 'success', msg: 'Config restored from cloud' }
      : { type: 'error', msg: `Some parts weren’t restored: ${failed.join(', ')}. Everything else was. You can run the restore again.` });
  };

  const handleLogout = () => {
    clearAuth();
    setAuth(null);
    setStatus(null);
    setLastBackup(null);
  };

  const inputCls = `w-full rounded-xl border border-outline-variant/30 px-4 py-2.5 text-sm text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary ${hasBg ? 'glass bg-transparent' : 'bg-surface-container-low'}`;

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex items-center gap-2 mb-4">
        <Icon name="cloud_sync" className="text-primary" size={20} />
        <h2 className="font-headline text-headline-md text-on-surface">Cloud Sync</h2>
        {auth && (
          <span className="ml-auto text-xs text-on-surface-variant">
            Signed in as <span className="text-on-surface font-medium">{auth.username}</span>
          </span>
        )}
      </div>

      {!auth ? (
        <div className="space-y-4">
          <div className="flex rounded-xl overflow-hidden border border-outline-variant/20 w-fit">
            {(['login', 'register'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                onClick={() => { setTab(t); setStatus(null); }}
                className={`tap px-5 py-1.5 text-sm font-medium transition-colors ${tab === t ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:text-on-surface'}`}
              >
                {t === 'login' ? 'Sign In' : 'Register'}
              </button>
            ))}
          </div>
          <div className="space-y-3 max-w-sm">
            <input type="text" placeholder="Username" aria-label="Username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} className={inputCls} />
            <input
              type="password" placeholder="Password (min 8 chars)" aria-label="Password, at least 8 characters"
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'} value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !busy && username && password.length >= 8 && handleAuth()}
              className={inputCls}
            />
            <button onClick={handleAuth} disabled={busy || !username || password.length < 8}
              className="tap rounded-xl bg-primary px-6 py-2.5 text-sm font-medium text-on-primary transition-opacity disabled:opacity-40">
              {busy ? 'Please wait…' : tab === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-on-surface-variant">
            Back up zones, schedules, settings, and irrigation history to the cloud. Restore config to any controller.
          </p>
          {lastBackup && (
            <p className="text-xs text-on-surface-variant">
              Last backup: {new Date(lastBackup).toLocaleString()}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={handleBackup} disabled={busy}
              className="tap flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-on-primary transition-opacity disabled:opacity-40">
              <Icon name="cloud_upload" size={16} />
              Backup All
            </button>
            <button type="button" onClick={prepareRestore} disabled={busy}
              className="tap flex items-center gap-2 rounded-xl border border-primary/40 px-5 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-40">
              <Icon name="cloud_download" size={16} />
              Restore Config
            </button>
            <button onClick={handleLogout}
              className="tap ml-auto flex items-center gap-1.5 text-xs text-on-surface-variant hover:text-on-surface transition-colors">
              <Icon name="logout" size={14} />
              Sign out
            </button>
          </div>
          <p className="text-xs text-on-surface-muted">
            Restore applies zones, schedules, and settings. Irrigation history is archived to cloud only.
          </p>
        </div>
      )}

      {progress && (
        <p role="status" className="mt-3 text-sm text-on-surface-variant flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-primary animate-pulse" />
          {progress}
        </p>
      )}

      {!progress && status && (
        <p role={status.type === 'success' ? 'status' : 'alert'} className={`mt-3 text-sm flex items-start gap-1.5 ${status.type === 'success' ? 'text-primary' : 'text-critical'}`}>
          <Icon name={status.type === 'success' ? 'check_circle' : 'error'} size={14} className="mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">{status.msg}</span>
        </p>
      )}

      {restore && (
        <ConfirmDialog
          open
          title="Restore Config"
          variant="danger"
          confirmLabel="Restore"
          message={
            <>
              {restore.schedules ? (
                <p>
                  {plural(restore.replacing, 'schedule')} on this controller will be replaced by {plural(restore.schedules.length, 'schedule')} from the backup. This can’t be undone.
                </p>
              ) : (
                <p>The backup has no schedules, so your current ones stay as they are.</p>
              )}
              <p className="mt-2">Zone names, zone profiles and settings in the backup will overwrite the current ones.</p>
              {restore.skippedSchedules > 0 && (
                <p className="mt-2 text-secondary">
                  {plural(restore.skippedSchedules, 'schedule')} in the backup {restore.skippedSchedules === 1 ? 'is' : 'are'} for zones this controller doesn’t have and won’t be restored.
                </p>
              )}
            </>
          }
          onConfirm={() => { void applyRestore(restore); }}
          onCancel={() => setRestore(null)}
        />
      )}
    </Card>
  );
}

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-label-sm uppercase text-on-surface-variant block">{label}</span>
      <span className="font-headline text-headline-sm text-on-surface">{value}</span>
    </div>
  );
}

/** Matter protocol logo — simplified M-in-circle mark */
function MatterLogo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="11" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M6.5 16V10.5L9.5 14.5L12 10.5L14.5 14.5L17.5 10.5V16"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="6.5" cy="8.5" r="1" fill="currentColor" />
      <circle cx="12" cy="8.5" r="1" fill="currentColor" />
      <circle cx="17.5" cy="8.5" r="1" fill="currentColor" />
    </svg>
  );
}
