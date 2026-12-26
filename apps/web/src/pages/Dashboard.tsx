import { useCallback, useState, useEffect } from 'react';
import * as api from '@/lib/api';
import { usePolling, useApi } from '@/hooks/useApi';
import { ZoneCard } from '@/components/ZoneCard';
import { TelemetryCard } from '@/components/TelemetryCard';
import { FlowCard } from '@/components/FlowCard';
import { AlertBanner } from '@/components/AlertBanner';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { ActionNotice, Notice } from '@/components/Notice';
import { useAction } from '@/hooks/useAction';
import { useConnection } from '@/lib/connection';
import type { IconName } from '@/lib/icons';
import { WeatherWidget } from '@/components/WeatherWidget';
import { formatDateTime } from '@/lib/locale';
import { ActivityFeed } from '@/components/ActivityFeed';
import { RecentLogs } from '@/components/RecentLogs';
import { SoilSensorCard } from '@/components/SoilSensorCard';


/** The server answers 409 when the zone isn't running, which is what we wanted. */
async function stopZone(zone: number): Promise<void> {
  try {
    await api.stopZone(zone);
  } catch (e) {
    if (!(e instanceof api.ApiError && e.status === 409)) throw e;
  }
}

export function Dashboard() {
  const { data: zones, error: zonesError, refetch: refetchZones } = usePolling(() => api.getZones(), 2000);
  const { data: status, refetch: refetchStatus } = usePolling(() => api.getSystemStatus(), 3000);
  const { data: alerts, refetch: refetchAlerts } = usePolling(() => api.getAlerts(), 10000);
  const { data: weather } = usePolling(() => api.getWeather().catch(() => null), 60000);
  const { data: logsData } = usePolling(() => api.getLogs({ limit: 50 }), 15000);
  const { data: rainSkips } = usePolling(() => api.getRainSkips().catch(() => []), 10000);
  const { data: schedules, error: schedulesError } = usePolling(() => api.getSchedules(), 30000);
  const { data: settings } = useApi(() => api.getSettings());
  const { data: soilSettings } = usePolling(() => api.getSoilSettings().catch(() => null), 10000);
  const soilEnabled = soilSettings?.moistureSkipEnabled ?? false;
  const { data: soilDevices } = usePolling(() => api.getSoilDevices().catch(() => []), 10000);
  const { data: soilCurrent } = usePolling(() => api.getSoilCurrent().catch(() => []), 10000);
  const { data: zoneProfiles } = useApi(() => api.getZoneProfiles());
  const [tempUnit, setTempUnit] = useState<'F' | 'C'>('F');
  const [allStopped, setAllStopped] = useState(false);
  const action = useAction(() => {
    void refetchZones();
    void refetchStatus();
    void refetchAlerts();
  });
  const offline = useConnection().status === 'offline';
  const { run } = action;

  useEffect(() => {
    if (settings?.temp_unit === 'C' || settings?.temp_unit === 'F') {
      setTempUnit(settings.temp_unit);
    }
  }, [settings]);

  const handleStart = useCallback(async (zone: number) => {
    setAllStopped(false);
    await run(`zone-${zone}`, `Couldn’t confirm that zone ${zone} started.`, () => api.startZone(zone));
  }, [run]);

  const handleStop = useCallback(async (zone: number) => {
    await run(`zone-${zone}`, `Couldn’t confirm that zone ${zone} stopped. Water may still be running.`, () => stopZone(zone));
  }, [run]);

  const handleRename = useCallback(async (zone: number, name: string) => {
    await run(`rename-${zone}`, `Couldn’t rename zone ${zone}.`, () => api.updateZone(zone, { name }));
  }, [run]);

  const handleStopAll = async () => {
    setAllStopped(false);
    await run('stop-all', 'Couldn’t confirm that all zones stopped. Water may still be running.', async () => {
      const { zones: after } = await api.stopAllZones();
      const stillRunning = after.filter(z => z.status === 'running').map(z => z.name);
      if (stillRunning.length > 0) throw new api.ApiError(0, `Still running: ${stillRunning.join(', ')}.`);
      setAllStopped(true);
    });
  };

  const handleUnitChange = (next: 'F' | 'C') => run('temp-unit', 'Couldn’t save the temperature unit.', async () => {
    await api.updateSettings({ temp_unit: next });
    setTempUnit(next);
  });

  const handleDismiss = useCallback(async (id: number) => {
    await run(`alert-${id}`, 'Couldn’t dismiss the alert.', () => api.dismissAlert(id));
  }, [run]);

  const handleMasterToggle = useCallback(async () => {
    if (!status) return;
    const newState = status.masterValve === 'open' ? 'closed' : 'open';
    await run(
      'master-valve',
      newState === 'closed'
        ? 'Couldn’t confirm that the master valve closed. Water may still be running.'
        : 'Couldn’t confirm that the master valve opened.',
      () => api.setMasterValve(newState),
    );
  }, [run, status]);

  const runningCount = zones?.filter(z => z.status === 'running').length ?? 0;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-end justify-between">
        <div>
          {/* Mobile: Hydra logo, Desktop: "Dashboard" */}
          <h1 className="font-headline text-display-sm text-on-surface">
            <span className="hidden lg:inline">Dashboard</span>
            <span className="flex lg:hidden items-center gap-2">
              <Icon name="water_drop" size={24} className="text-primary" filled />
              Hydra
            </span>
          </h1>
          <p className="mt-1 text-sm text-on-surface">
            {offline && zones && 'Last known: '}
            {!zones
              ? (zonesError ? 'Zone status unknown' : 'Loading zones…')
              : runningCount > 0
              ? `${runningCount} zone${runningCount > 1 ? 's' : ''} active`
              : 'All zones idle'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleStopAll}
          disabled={action.isPending('stop-all')}
          aria-label="Stop all zones"
          // Opaque in both states so it reads over any background; solid red once water is running.
          className={`flex min-h-11 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 ${
            runningCount > 0
              ? 'bg-critical-container text-on-critical hover:brightness-125'
              : 'bg-surface-critical text-critical hover:brightness-150'
          }`}
        >
          <Icon name="power_settings_new" size={18} />
          <span>{action.isPending('stop-all') ? 'Stopping…' : 'Stop All'}</span>
        </button>
      </div>

      <ActionNotice action={action} sticky />
      {allStopped && runningCount === 0 && !action.failure && !offline && (
        <Notice tone="success" onDismiss={() => setAllStopped(false)}>All zones are stopped.</Notice>
      )}

      {/* Alerts */}
      {alerts && alerts.length > 0 && (
        <div className="space-y-2" aria-live="polite" aria-relevant="additions">
          {alerts.slice(0, 3).map((a) => (
            <AlertBanner key={a.id} alert={a} onDismiss={handleDismiss} dismissing={action.isPending(`alert-${a.id}`)} />
          ))}
        </div>
      )}

      {/* Telemetry Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Card className="overflow-hidden" accent={status?.masterValve === 'open' ? 'cyan' : 'none'}>
          <button
            type="button"
            onClick={handleMasterToggle}
            disabled={!status || action.isPending('master-valve')}
            aria-label={status ? `Master valve is ${status.masterValve}. ${status.masterValve === 'open' ? 'Close' : 'Open'} it` : 'Master valve state unknown'}
            className="flex h-full w-full flex-col items-start p-4 text-left transition-colors hover:bg-surface-container-high disabled:opacity-50"
          >
            <span className="mb-2 flex items-center gap-2">
              <Icon
                name={status?.masterValve === 'open' ? 'lock_open' : 'lock'}
                className={status?.masterValve === 'open' ? 'text-primary' : 'text-on-surface-variant'}
                size={18}
              />
              <span className="text-label-sm uppercase text-on-surface-variant">Master Valve</span>
            </span>
              <span className={`font-headline text-display-sm ${
                status?.masterValve === 'open' ? 'text-primary-light' : 'text-on-surface-variant'
              }`}>
                {!status ? '--' : status.masterValve === 'open' ? 'OPEN' : 'CLOSED'}
              </span>
          </button>
        </Card>

        <FlowCard
          flowGpm={status?.flowGpm ?? null}
          dailyTotalGallons={status?.dailyTotalGallons ?? null}
        />

        {weather ? (
          <WeatherSnap weather={weather} tempUnit={tempUnit} onUnitChange={handleUnitChange} />
        ) : (
          <TelemetryCard icon="cloud" label="Weather" value="--" />
        )}
      </div>

      {/* Rain Delay — single consolidated card */}
      {status?.rainDelayActive && (
        <Card accent="amber" className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Icon name="water_drop" className="text-secondary" size={20} />
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">Rain Delay Active</h2>
                <p className="text-sm text-on-surface-variant">
                  Smart delay has paused all non-priority schedules.
                  {status.rainDelayUntil && <> Until {formatDateTime(status.rainDelayUntil)}</>}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={action.isPending('rain-delay')}
              aria-label="Clear rain delay"
              onClick={async () => {
                await run('rain-delay', 'Couldn’t clear the rain delay.', () => api.setRainDelay(undefined, true));
              }}
              className="min-h-11 disabled:opacity-50 rounded-lg bg-secondary/10 px-3 py-1.5 text-sm text-secondary hover:bg-secondary/20 transition-colors"
            >
              Clear
            </button>
          </div>
        </Card>
      )}

      {/* Heat Wave Alert */}
      {weather?.heatWave?.active && (
        <Card accent="critical" className="p-4">
          <div className="flex items-center gap-3">
            <Icon name="local_fire_department" className="text-critical" size={22} />
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">
                Heat Wave {weather.heatWave.severity === 'extreme' ? '— Extreme' : 'Warning'}
              </h2>
              <p className="text-sm text-on-surface-variant">
                {weather.heatWave.consecutiveDays} day{weather.heatWave.consecutiveDays > 1 ? 's' : ''} above threshold
                {weather.heatWave.peakTempF != null && (
                  <> (peak {tempUnit === 'C' ? Math.round((weather.heatWave.peakTempF - 32) * 5 / 9) : Math.round(weather.heatWave.peakTempF)}°{tempUnit})</>
                )}
                . Smart zones boosted {Math.round((weather.heatWave.boostMultiplier - 1) * 100)}% to compensate.
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Main 2-Column Layout: Zones + Activity (left) | Weather + Logs (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Column (8/12) */}
        <div className="xl:col-span-8 space-y-6">
          {/* Zone Irrigation Matrix */}
          <div>
            <div className="border-b border-outline-variant/10 pb-3 mb-4">
              <h2 className="font-headline text-headline-md text-on-surface">Zone Irrigation Matrix</h2>
            </div>
            {!zones && zonesError && (
              <Notice onRetry={() => { void refetchZones(); }}>Couldn’t load your zones. {zonesError}</Notice>
            )}
            {zones?.length === 0 && (
              <p className="text-sm text-on-surface-variant">No zones configured.</p>
            )}
            {zones && !schedules && schedulesError && (
              <p className="mb-3 text-sm text-secondary">Schedules couldn’t be loaded, so next runs aren’t shown.</p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy={!zones && !zonesError}>
              {!zones && !zonesError && Array.from({ length: 6 }, (_, i) => (
                <div key={i} aria-hidden="true" className="h-44 rounded-xl border-etched bg-surface-container-low animate-pulse" />
              ))}
              {zones?.map((zone) => (
                <ZoneCard
                  key={zone.zone}
                  zone={zone}
                  schedules={schedules?.filter(s => s.zone === zone.zone)}
                  profile={zoneProfiles?.find(p => p.zone === zone.zone)}
                  soilMoisture={soilEnabled ? soilCurrent?.find(s => s.zone === zone.zone) : null}
                  heatWave={weather?.heatWave}
                  sunrise={weather?.sunrise}
                  sunset={weather?.sunset}
                  pending={action.isPending(`zone-${zone.zone}`)}
                  onStart={handleStart}
                  onStop={handleStop}
                  onRename={handleRename}
                />
              ))}
            </div>
          </div>

          {/* 24-Hour Activity Feed */}
          <ActivityFeed logs={logsData?.logs ?? []} />
        </div>

        {/* Right Column (4/12) */}
        <div className="xl:col-span-4 space-y-6">
          {/* Soil Moisture Sensors */}
          {soilEnabled && soilDevices && soilDevices.length > 0 && (
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface mb-3">Soil Sensors</h2>
              <div className="space-y-3">
                {soilDevices.map((d) => {
                  const live = soilCurrent?.find(s => s.friendlyName === d.device);
                  return (
                    <SoilSensorCard
                      key={d.device}
                      device={d}
                      liveReading={live}
                      zoneName={d.zone != null ? zones?.find(z => z.zone === d.zone)?.name : null}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Weather Widget */}
          {weather && (
            <WeatherWidget
              weather={weather}
              tempUnit={tempUnit}
              onUnitChange={handleUnitChange}
              rainDelayActive={status?.rainDelayActive}
              rainSkips={rainSkips ?? undefined}
            />
          )}

          {/* Recent Log Entries */}
          <RecentLogs logs={logsData?.logs ?? null} />
        </div>
      </div>
    </div>
  );
}

// ── Compact weather card for telemetry row ──────────────

const WMO_ICONS: Record<number, IconName> = {
  0: 'sunny', 1: 'partly_cloudy_day', 2: 'partly_cloudy_day', 3: 'cloud',
  45: 'foggy', 48: 'foggy', 51: 'grain', 53: 'grain', 55: 'grain',
  61: 'rainy', 63: 'rainy', 65: 'rainy', 71: 'ac_unit', 73: 'ac_unit', 75: 'ac_unit',
  80: 'rainy', 81: 'rainy', 82: 'rainy', 95: 'thunderstorm', 96: 'thunderstorm', 99: 'thunderstorm',
};

function toC(f: number): number { return (f - 32) * 5 / 9; }

function WeatherSnap({ weather, tempUnit, onUnitChange }: {
  weather: api.WeatherData;
  tempUnit: 'F' | 'C';
  onUnitChange: (u: 'F' | 'C') => void;
}) {
  const temp = tempUnit === 'C' ? toC(weather.temperatureF) : weather.temperatureF;
  const iconName = WMO_ICONS[weather.weatherCode] ?? 'cloud';
  const precip = weather.precipitationProbability;

  const nextUnit = tempUnit === 'F' ? 'C' : 'F';

  return (
    <Card accent={precip >= 40 ? 'amber' : 'none'} className="col-span-2 p-4 lg:col-span-1">
      <div className="flex items-center gap-2 mb-2">
        <Icon name={iconName} className="text-primary" size={18} />
        <span className="text-label-sm uppercase text-on-surface-variant">
          Weather
        </span>
      </div>
      <div className="flex items-baseline gap-1">
        <button type="button" onClick={() => onUnitChange(nextUnit)} aria-label={`${Math.round(temp)}°${tempUnit}. Show in °${nextUnit}`} className="tap-area font-headline text-display-sm text-on-surface hover:text-primary transition-colors">
          {Math.round(temp)}°
        </button>
        <span className="text-label-md text-on-surface-variant">{tempUnit}</span>
      </div>
      <p className="mt-1 text-xs text-on-surface-muted">
        {weather.description} · {precip}% rain
      </p>
    </Card>
  );
}
