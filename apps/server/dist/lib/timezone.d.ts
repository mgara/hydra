/** Accepts IANA names ("America/Toronto"). Bare offsets are refused: they ignore daylight saving. */
export declare function isValidTimezone(value: unknown): value is string;
export declare function getTimezone(): string;
/**
 * Point this process's local clock at the given zone. Node re-reads TZ on assignment,
 * so cron schedules, the display and "today" totals all follow without a restart.
 */
export declare function applyTimezone(timezone: string | undefined): void;
export declare function loadTimezone(): Promise<void>;
//# sourceMappingURL=timezone.d.ts.map