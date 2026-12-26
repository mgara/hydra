import { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { NavBar, Sidebar } from './NavBar';
import { Icon } from './Icon';
import * as api from '@/lib/api';
import { useTheme, THEMES } from '@/lib/theme';
import { formatFullDate, formatTime, formatDateTime } from '@/lib/locale';
import { useConnection } from '@/lib/connection';
import { ErrorBoundary } from './ErrorBoundary';
import { Notice } from './Notice';

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function ThemeBackground({ theme }: { theme: string }) {
  const themeDef = THEMES.find(t => t.id === theme);
  if (!themeDef?.image) return null;

  return (
    <div
      className="fixed inset-0 -z-10 bg-cover bg-center bg-no-repeat pointer-events-none"
      style={{ backgroundImage: `url(${themeDef.image})` }}
    >
      {/* Dark overlay for readability */}
      <div className="absolute inset-0 bg-black/65" />
    </div>
  );
}

function ConnectionStatus({ dotClass, textClass }: { dotClass: string; textClass: string }) {
  const { status } = useConnection();
  const online = status === 'online';
  return (
    <>
      <div className={`${dotClass} rounded-full ${
        online ? 'bg-primary animate-pulse-glow' : status === 'offline' ? 'bg-critical' : 'bg-on-surface-variant'
      }`} />
      <span className={`${textClass} uppercase tracking-widest ${status === 'offline' ? 'text-critical' : 'text-on-surface-variant'}`}>
        {online ? 'Online' : status === 'offline' ? 'Offline' : 'Connecting'}
      </span>
    </>
  );
}

function OfflineBanner() {
  const { status, lastSeen } = useConnection();
  if (status !== 'offline') return null;
  return (
    <Notice className="mb-4" onRetry={() => { api.getSystemStatus().catch(() => {}); }}>
      <strong className="font-medium">Can’t reach the controller.</strong>{' '}
      {lastSeen
        ? `You’re seeing its state from ${formatDateTime(lastSeen)}, and valves may have changed since.`
        : 'Zone and valve states are unknown.'}
      {' '}Check that it has power and is on the same network.
    </Notice>
  );
}

export function Layout() {
  const now = useClock();
  const { theme } = useTheme();
  const { pathname } = useLocation();
  const [serverIp, setServerIp] = useState<string | null>(null);
  const [wifiRssi, setWifiRssi] = useState<number | null>(null);
  const [cpuTemp, setCpuTemp] = useState<number | null>(null);

  useEffect(() => {
    api.health().then(h => {
      if (h.ip) setServerIp(h.ip);
      if (h.wifiRssi != null) setWifiRssi(h.wifiRssi);
    }).catch(() => {});

    // Poll system status for CPU temp; doubles as the connection heartbeat
    const fetchTemp = () => api.getSystemStatus().then(s => setCpuTemp(s.cpuTempC)).catch(() => {});
    fetchTemp();
    const id = setInterval(fetchTemp, 10000);
    return () => clearInterval(id);
  }, []);

  const dateStr = formatFullDate(now);
  const timeStr = formatTime(now);

  return (
    <div className={`min-h-screen ${theme === 'none' ? 'bg-surface' : 'bg-transparent'}`} data-theme-bg={theme !== 'none' ? '' : undefined}>
      <ThemeBackground theme={theme} />
      <Sidebar />
      <div className="lg:pl-64">
        {/* Mobile top bar — sticky */}
        <header className={`sticky top-0 z-40 flex lg:hidden h-[calc(2.5rem+var(--safe-top))] items-center justify-between safe-x pt-[var(--safe-top)] border-b border-outline-variant/30 ${
          theme === 'none' ? 'bg-surface-container-lowest/90 backdrop-blur-sm' : 'glass'
        }`}>
          <div className="flex items-center gap-3">
            <span className="text-xs text-on-surface-variant tabular-nums">
              {dateStr}
            </span>
            <span className="text-xs text-primary tabular-nums font-medium">
              {timeStr}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="mr-3 hidden items-center gap-4 sm:flex short:flex">
              <DeviceInfo ip={serverIp} cpuTemp={cpuTemp} />
            </div>
            <ConnectionStatus dotClass="h-1.5 w-1.5" textClass="text-label-sm" />
          </div>
        </header>

        {/* Desktop top bar */}
        <header className={`hidden lg:flex h-16 items-center justify-between px-8 border-b border-outline-variant ${
          theme === 'none' ? 'bg-surface-container-lowest/80 backdrop-blur-sm' : 'glass'
        }`}>
          <div className="flex items-center gap-4">
            <Icon name="calendar_today" size={16} className="text-on-surface-variant" />
            <span className="text-xs text-on-surface-variant tabular-nums">
              {dateStr}
            </span>
            <span className="text-xs text-primary tabular-nums font-medium">
              {timeStr}
            </span>
          </div>
          <div className="flex items-center gap-5">
            {cpuTemp != null && (
              <span className={`flex items-center gap-1.5 text-xs tabular-nums ${
                cpuTemp > 70 ? 'text-critical' : cpuTemp > 55 ? 'text-secondary' : 'text-on-surface-variant'
              }`}>
                <Icon name="thermostat" size={14} />
                {cpuTemp.toFixed(0)}°C
              </span>
            )}
            {serverIp && (
              <span className="flex items-center gap-2 text-xs text-on-surface-variant tabular-nums">
                <Icon name="lan" size={14} className="text-on-surface-variant" />
                {serverIp}
              </span>
            )}
            {wifiRssi != null && (
              <span className={`flex items-center gap-2 text-xs tabular-nums ${
                wifiRssi >= -50 ? 'text-primary' : wifiRssi >= -70 ? 'text-on-surface-variant' : 'text-critical'
              }`}>
                <Icon name="wifi" size={14} />
                {wifiRssi} dBm · {wifiRssi >= -50 ? 'Excellent' : wifiRssi >= -70 ? 'Good' : 'Bad'}
              </span>
            )}
            <div className="flex items-center gap-2">
              <ConnectionStatus dotClass="h-2 w-2" textClass="text-label-sm" />
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="safe-x pt-4 pb-[calc(var(--bottom-bar)+2rem)] lg:pt-6">
          <OfflineBanner />
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      {/* Phone and tablet navigation, with the info strip above it on phones */}
      <div className="fixed inset-x-0 bottom-0 z-50 lg:hidden">
        <div className={`flex items-center justify-center gap-4 px-4 py-1.5 border-t border-outline-variant/20 sm:hidden short:hidden ${
          theme === 'none' ? 'bg-surface-container-lowest/90 backdrop-blur-sm' : 'glass'
        }`}>
          <DeviceInfo ip={serverIp} cpuTemp={cpuTemp} />
        </div>
        <NavBar />
      </div>
    </div>
  );
}

function DeviceInfo({ ip, cpuTemp }: { ip: string | null; cpuTemp: number | null }) {
  return (
    <>
      {ip && (
        <span className="flex items-center gap-1 text-xs text-on-surface-variant tabular-nums">
          <Icon name="lan" size={11} className="text-on-surface-muted" />
          {ip}
        </span>
      )}
      {cpuTemp != null && (
        <span className={`flex items-center gap-1 text-xs tabular-nums ${
          cpuTemp > 70 ? 'text-critical' : cpuTemp > 55 ? 'text-secondary' : 'text-on-surface-variant'
        }`}>
          <Icon name="thermostat" size={11} />
          {cpuTemp.toFixed(0)}°C
        </span>
      )}
    </>
  );
}
