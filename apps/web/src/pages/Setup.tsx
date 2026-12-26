import { useState, useEffect, useId, useRef } from 'react';
import * as api from '@/lib/api';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { TimezoneSelect } from '@/components/TimezoneSelect';
import { DEVICE_TIMEZONE } from '@/lib/timezone';
import type { IconName } from '@/lib/icons';

export function Setup() {
  const [step, setStep] = useState(1);
  const [zoneCount, setZoneCount] = useState(7);
  const [hasRainSensor, setHasRainSensor] = useState(true);
  const [perZoneFlow, setPerZoneFlow] = useState(false);
  const [budget, setBudget] = useState<api.GpioBudget | null>(null);
  const [result, setResult] = useState<api.SetupResult | null>(null);
  const [timezone, setTimezone] = useState(DEVICE_TIMEZONE);
  const rangeId = useId();
  const timezoneId = useId();
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Changing step removes the pressed button, so move focus to the new heading.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    headingRef.current?.focus();
  }, [step]);

  // Preview budget on parameter change
  useEffect(() => {
    if (step !== 2) return;
    let current = true;
    setBudgetError(null);
    api.getGpioBudget({ zoneCount, hasRainSensor, perZoneFlow })
      .then(b => { if (current) setBudget(b); })
      .catch(e => { if (current) { setBudget(null); setBudgetError(api.errorMessage(e)); } });
    return () => { current = false; };
  }, [step, zoneCount, hasRainSensor, perZoneFlow, attempt]);

  const maxZones = perZoneFlow ? 5 : 10; // server: MAX_ZONES_WITH_PER_ZONE_FLOW, MAX_ZONES

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.executeSetup({ zoneCount, hasRainSensor, perZoneFlow, timezone });
      setResult(res);
      setStep(3);
    } catch (e) {
      setError(`Setup didn’t finish. ${api.errorMessage(e)}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-surface">
      <div className="w-full max-w-2xl space-y-6 animate-fade-in">
        {/* Header */}
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
            <Icon name="water_drop" className="text-primary" size={36} />
          </div>
          <h1 className="font-headline text-display-sm text-on-surface">HYDRA Setup</h1>
          <p className="mt-2 text-sm text-on-surface-variant">
            Configure your irrigation controller
          </p>
        </div>

        {/* Progress */}
        <div className="flex items-center justify-center gap-2" role="img" aria-label={`Step ${step} of 3`}>
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-colors ${
                s <= step ? 'w-12 bg-primary' : 'w-8 bg-surface-container-high'
              }`}
            />
          ))}
        </div>

        {/* Step 1: Zone Count */}
        {step === 1 && (
          <Card className="p-5 sm:p-8 space-y-6">
            <h2 ref={headingRef} tabIndex={-1} className="outline-none font-headline text-headline-lg text-on-surface">How many zones?</h2>

            <div className="space-y-4">
              <div>
                <label htmlFor={rangeId} className="text-label-sm uppercase text-on-surface-variant block mb-2">
                  Zone Count
                </label>
                <div className="flex items-center gap-4">
                  <input
                    id={rangeId}
                    type="range"
                    min={1}
                    max={maxZones}
                    value={zoneCount}
                    onChange={(e) => setZoneCount(Number(e.target.value))}
                    className="min-w-0 flex-1 accent-primary coarse:h-11"
                  />
                  <span className="font-headline text-display-sm text-primary-light w-16 text-center">
                    {zoneCount}
                  </span>
                </div>
              </div>

              <ToggleOption
                label="Rain Sensor"
                description="Connect a hardware rain sensor to skip watering"
                icon="water_drop"
                checked={hasRainSensor}
                onChange={setHasRainSensor}
              />

              <ToggleOption
                label="Per-Zone Flow Sensors"
                description={`Individual flow sensors per zone (max 5 zones)`}
                icon="sensors"
                checked={perZoneFlow}
                onChange={(v) => {
                  setPerZoneFlow(v);
                  if (v && zoneCount > 5) setZoneCount(5);
                }}
              />

              <div>
                <label htmlFor={timezoneId} className="text-label-sm uppercase text-on-surface-variant block mb-2">
                  Time Zone
                </label>
                <TimezoneSelect id={timezoneId} value={timezone} onChange={setTimezone} describedBy={`${timezoneId}-hint`} />
                <p id={`${timezoneId}-hint`} className="mt-2 text-xs text-on-surface-variant">
                  {timezone === DEVICE_TIMEZONE ? 'Detected from this device. ' : ''}Schedules run on this clock, so choose where the controller is installed.
                </p>
              </div>
            </div>

            <button
              onClick={() => setStep(2)}
              className="btn-primary w-full py-3"
            >
              Preview GPIO Budget
            </button>
          </Card>
        )}

        {/* Step 2: GPIO Preview & Confirm */}
        {step === 2 && (
          <Card className="p-5 sm:p-8 space-y-6">
            <div className="flex items-center justify-between">
              <h2 ref={headingRef} tabIndex={-1} className="outline-none font-headline text-headline-lg text-on-surface">GPIO Budget</h2>
              <button
                onClick={() => setStep(1)}
                className="tap text-sm text-on-surface-variant hover:text-on-surface transition-colors"
              >
                Back
              </button>
            </div>

            {!budget && !budgetError && <p role="status" className="text-sm text-on-surface-variant">Checking available pins…</p>}
            {budgetError && (
              <Notice onRetry={() => setAttempt(a => a + 1)}>Couldn’t check the GPIO budget. {budgetError}</Notice>
            )}

            {budget && (
              <>
                {/* Budget Bar */}
                <div>
                  <div className="flex justify-between text-xs text-on-surface-variant mb-2">
                    <span>{budget.totalRequired} pins used</span>
                    <span>{budget.remaining} remaining</span>
                  </div>
                  <div className="h-3 rounded-full bg-surface-container-high overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-colors ${budget.valid ? 'bg-primary' : 'bg-critical'}`}
                      style={{ width: `${(budget.totalRequired / budget.totalAvailable) * 100}%` }}
                    />
                  </div>
                </div>

                {/* Assignment Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-label-sm uppercase text-on-surface-variant">
                        <th scope="col" className="text-left py-2 pr-4">Role</th>
                        <th scope="col" className="text-left py-2 pr-4">Pin</th>
                        <th scope="col" className="text-left py-2">Label</th>
                      </tr>
                    </thead>
                    <tbody>
                      {budget.assignments.map((a, i) => (
                        <tr key={i} className="border-t border-outline-variant">
                          <td className="py-2 pr-4 text-primary-light font-mono text-xs">{a.role}</td>
                          <td className="py-2 pr-4 font-headline text-on-surface">GPIO {a.pin}</td>
                          <td className="py-2 text-on-surface-variant">{a.label}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {!budget.valid && (
                  <div className="rounded-xl bg-surface-critical p-4 power-bar-critical">
                    <p className="text-sm text-critical">
                      Not enough GPIO pins. Reduce zone count or disable per-zone flow sensors.
                    </p>
                  </div>
                )}

                {error && (
                  <Notice>{error}</Notice>
                )}

                <button
                  onClick={handleSubmit}
                  disabled={!budget.valid || submitting}
                  className="btn-primary w-full py-3"
                >
                  {submitting ? 'Configuring…' : `Configure ${zoneCount} ${zoneCount === 1 ? 'Zone' : 'Zones'}`}
                </button>
              </>
            )}
          </Card>
        )}

        {/* Step 3: Success */}
        {step === 3 && result && (
          <Card className="p-5 sm:p-8 text-center space-y-6">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
              <Icon name="check_circle" className="text-primary" size={40} />
            </div>
            <div>
              <h2 ref={headingRef} tabIndex={-1} className="outline-none font-headline text-headline-lg text-on-surface">Setup Complete</h2>
              <p className="mt-2 text-sm text-on-surface-variant">
                {result.config.zoneCount} {result.config.zoneCount === 1 ? 'zone' : 'zones'} configured with {result.assignments.length} GPIO assignments.
              </p>
            </div>
            <div className="rounded-xl bg-surface-warning p-4 power-bar-amber">
              <p className="text-sm text-secondary">{result.message}</p>
            </div>
            <button
              type="button"
              onClick={() => { window.location.href = '/'; }}
              className="btn-primary w-full py-3"
            >
              Open Dashboard
            </button>
          </Card>
        )}
      </div>
    </div>
  );
}

function ToggleOption({
  label,
  description,
  icon,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  icon: IconName;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`w-full flex items-center gap-4 rounded-xl p-4 text-left transition-colors ${
        checked ? 'bg-primary/5 border-etched' : 'bg-surface-container-high'
      }`}
    >
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
        checked ? 'bg-primary/20 text-primary' : 'bg-surface-bright text-on-surface-variant'
      }`}>
        <Icon name={icon} size={20} />
      </div>
      <div className="flex-1">
        <span className="block text-sm font-medium text-on-surface">{label}</span>
        <span className="mt-0.5 block text-xs text-on-surface-variant">{description}</span>
      </div>
      {/* Same look as Switch; the whole row is the control here. */}
      <span className={`flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors ${checked ? 'bg-primary' : 'bg-surface-bright'}`}>
        <span className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  );
}
