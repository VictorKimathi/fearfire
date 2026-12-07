import { formatDurationSeconds } from './format';
import type { ParsedEvent, SignalStrength } from './parser';

export type DetectorState =
  | 'disconnected'
  | 'warming_up'
  | 'normal'
  | 'alarm'
  | 'no_signal';

export type EventLogKind =
  | 'info'
  | 'warmup'
  | 'alarm'
  | 'cleared'
  | 'sms_sent'
  | 'sms_failed'
  | 'warning';

export interface SmokeReading {
  timestamp: number;
  smoke: number;
  baseline: number | null;
  trigger: number;
  state: DetectorState;
  inAlarm: boolean;
}

export interface SmsRecord {
  id: number;
  timestamp: number;
  status: 'sent' | 'failed';
  reason?: string;
}

export interface EventLogEntry {
  id: number;
  timestamp: number;
  kind: EventLogKind;
  message: string;
}

export interface RawSerialEntry {
  id: number;
  timestamp: number;
  line: string;
}

export interface ModemState {
  registered: boolean | null;
  signal: SignalStrength;
  csq: number | null;
}

export interface DashboardState {
  connected: boolean;
  isDemo: boolean;
  detectorState: DetectorState;
  liveSmoke: number | null;
  baseline: number | null;
  trigger: number | null;
  warmupStartedAt: number | null;
  warmupDurationMs: number;
  aboveTriggerSince: number | null;
  alarmStartedAt: number | null;
  alarmPeak: number | null;
  lastSmokeAt: number | null;
  readings: SmokeReading[];
  modem: ModemState;
  smsHistory: SmsRecord[];
  eventLog: EventLogEntry[];
  rawSerial: RawSerialEntry[];
  manualTestActive: boolean;
  disconnectNotice: string | null;
  nextId: number;
}

export interface TransitionResult {
  state: DashboardState;
  alarmJustStarted: boolean;
}

export const WARMUP_DEFAULT_MS = 30_000;
export const ALARM_CONFIRM_MS = 1_000;
export const NO_SIGNAL_TIMEOUT_MS = 5_000;
export const MAX_READINGS = 1200;
export const TEN_MINUTES_MS = 10 * 60 * 1000;
export const MAX_EVENT_LOG = 200;
export const MAX_RAW_SERIAL = 200;

export function createInitialState(): DashboardState {
  return {
    connected: false,
    isDemo: false,
    detectorState: 'disconnected',
    liveSmoke: null,
    baseline: null,
    trigger: null,
    warmupStartedAt: null,
    warmupDurationMs: WARMUP_DEFAULT_MS,
    aboveTriggerSince: null,
    alarmStartedAt: null,
    alarmPeak: null,
    lastSmokeAt: null,
    readings: [],
    modem: {
      registered: null,
      signal: 'unknown',
      csq: null,
    },
    smsHistory: [],
    eventLog: [],
    rawSerial: [],
    manualTestActive: false,
    disconnectNotice: null,
    nextId: 1,
  };
}

function appendLog(
  state: DashboardState,
  timestamp: number,
  kind: EventLogKind,
  message: string,
): DashboardState {
  const entry: EventLogEntry = {
    id: state.nextId,
    timestamp,
    kind,
    message,
  };
  return {
    ...state,
    nextId: state.nextId + 1,
    eventLog: [entry, ...state.eventLog].slice(0, MAX_EVENT_LOG),
  };
}

export function onConnected(
  state: DashboardState,
  now: number,
  isDemo: boolean,
): DashboardState {
  const next: DashboardState = {
    ...state,
    connected: true,
    isDemo,
    detectorState: 'warming_up',
    warmupStartedAt: null,
    warmupDurationMs: WARMUP_DEFAULT_MS,
    aboveTriggerSince: null,
    alarmStartedAt: null,
    alarmPeak: null,
    lastSmokeAt: null,
    disconnectNotice: null,
  };
  return appendLog(
    next,
    now,
    'info',
    isDemo ? 'Demo mode started' : 'Connected to Arduino',
  );
}

export function onDisconnected(
  state: DashboardState,
  now: number,
  reason: 'user' | 'unplugged',
): DashboardState {
  const notice =
    reason === 'unplugged' ? 'The Arduino was unplugged.' : null;
  const next: DashboardState = {
    ...state,
    connected: false,
    isDemo: false,
    detectorState: 'disconnected',
    warmupStartedAt: null,
    aboveTriggerSince: null,
    alarmStartedAt: null,
    alarmPeak: null,
    lastSmokeAt: null,
    manualTestActive: false,
    disconnectNotice: notice,
  };
  return appendLog(
    next,
    now,
    reason === 'unplugged' ? 'warning' : 'info',
    reason === 'unplugged'
      ? 'Connection lost: Arduino unplugged'
      : 'Disconnected',
  );
}

export function clearScreenData(state: DashboardState): DashboardState {
  return {
    ...state,
    readings: [],
    eventLog: [],
    smsHistory: [],
    rawSerial: [],
    disconnectNotice: null,
  };
}

export function applyParsedEvent(
  state: DashboardState,
  event: ParsedEvent,
  now: number,
): TransitionResult {
  if (!state.connected) {
    return { state, alarmJustStarted: false };
  }

  switch (event.type) {
    case 'warmup': {
      const next: DashboardState = {
        ...state,
        detectorState: 'warming_up',
        warmupStartedAt: now,
        warmupDurationMs: event.durationSeconds * 1000,
        aboveTriggerSince: null,
        alarmStartedAt: null,
        alarmPeak: null,
        lastSmokeAt: null,
      };
      return {
        state: appendLog(
          next,
          now,
          'warmup',
          `Sensor warm-up started (${event.durationSeconds} s)`,
        ),
        alarmJustStarted: false,
      };
    }

    case 'baseline': {
      const next: DashboardState = {
        ...state,
        baseline: event.value,
        trigger: state.trigger ?? event.value + 150,
      };
      return {
        state: appendLog(next, now, 'info', `Clean-air baseline set to ${event.value}`),
        alarmJustStarted: false,
      };
    }

    case 'ready': {
      const next: DashboardState = {
        ...state,
        detectorState: 'normal',
        warmupStartedAt: null,
        lastSmokeAt: now,
      };
      return {
        state: appendLog(next, now, 'warmup', 'Warm-up finished, detector armed'),
        alarmJustStarted: false,
      };
    }

    case 'reading': {
      let next: DashboardState = {
        ...state,
        liveSmoke: event.smoke,
        trigger: event.trigger,
        lastSmokeAt: now,
      };
      let alarmJustStarted = false;

      if (next.detectorState === 'no_signal') {
        next = { ...next, detectorState: 'normal' };
        next = appendLog(next, now, 'info', 'Detector signal restored');
      } else if (next.detectorState === 'warming_up') {
        next = { ...next, detectorState: 'normal', warmupStartedAt: null };
      }

      if (event.smoke > event.trigger) {
        const since = next.aboveTriggerSince ?? now;
        next = { ...next, aboveTriggerSince: since };

        if (next.detectorState !== 'alarm' && now - since >= ALARM_CONFIRM_MS) {
          next = {
            ...next,
            detectorState: 'alarm',
            alarmStartedAt: now,
            alarmPeak: event.smoke,
          };
          alarmJustStarted = true;
          next = appendLog(
            next,
            now,
            'alarm',
            `Alarm started (reading ${event.smoke}, threshold ${event.trigger})`,
          );
        } else if (next.detectorState === 'alarm') {
          next = {
            ...next,
            alarmPeak: Math.max(next.alarmPeak ?? event.smoke, event.smoke),
          };
        }
      } else {
        const wasAlarm = next.detectorState === 'alarm';
        const durationSec =
          wasAlarm && next.alarmStartedAt !== null
            ? Math.max(1, Math.round((now - next.alarmStartedAt) / 1000))
            : 0;
        const peak = next.alarmPeak ?? event.smoke;

        next = {
          ...next,
          detectorState: 'normal',
          aboveTriggerSince: null,
          alarmStartedAt: null,
          alarmPeak: null,
        };

        if (wasAlarm) {
          next = appendLog(
            next,
            now,
            'cleared',
            `Alarm cleared (${formatDurationSeconds(durationSec)}, peak ${peak})`,
          );
        }
      }

      const point: SmokeReading = {
        timestamp: now,
        smoke: event.smoke,
        baseline: next.baseline,
        trigger: event.trigger,
        state: next.detectorState,
        inAlarm: next.detectorState === 'alarm',
      };

      const readings = [...next.readings, point];
      if (readings.length > MAX_READINGS) {
        readings.splice(0, readings.length - MAX_READINGS);
      }

      return {
        state: { ...next, readings },
        alarmJustStarted,
      };
    }

    case 'sms_sent': {
      const smsRecord: SmsRecord = {
        id: state.nextId,
        timestamp: now,
        status: 'sent',
      };
      const next: DashboardState = {
        ...state,
        nextId: state.nextId + 1,
        smsHistory: [smsRecord, ...state.smsHistory].slice(0, 50),
      };
      return {
        state: appendLog(next, now, 'sms_sent', 'SMS alert sent'),
        alarmJustStarted: false,
      };
    }

    case 'sms_failed': {
      const smsRecord: SmsRecord = {
        id: state.nextId,
        timestamp: now,
        status: 'failed',
        reason: event.reason,
      };
      const next: DashboardState = {
        ...state,
        nextId: state.nextId + 1,
        smsHistory: [smsRecord, ...state.smsHistory].slice(0, 50),
      };
      const msg = event.reason
        ? `SMS alert failed (${event.reason})`
        : 'SMS alert failed';
      return {
        state: appendLog(next, now, 'sms_failed', msg),
        alarmJustStarted: false,
      };
    }

    case 'signal': {
      return {
        state: {
          ...state,
          modem: {
            ...state.modem,
            csq: event.csq,
            signal: event.strength,
          },
        },
        alarmJustStarted: false,
      };
    }

    case 'network': {
      return {
        state: {
          ...state,
          modem: {
            ...state.modem,
            registered: event.registered,
          },
        },
        alarmJustStarted: false,
      };
    }

    case 'test_alarm': {
      const next: DashboardState = {
        ...state,
        manualTestActive: event.active,
      };
      return {
        state: appendLog(
          next,
          now,
          event.active ? 'warning' : 'info',
          event.active
            ? 'Manual alarm test started (buzzer and LED)'
            : 'Manual alarm test stopped',
        ),
        alarmJustStarted: false,
      };
    }

    case 'raw_modem': {
      const rawEntry: RawSerialEntry = {
        id: state.nextId,
        timestamp: now,
        line: event.line,
      };
      return {
        state: {
          ...state,
          nextId: state.nextId + 1,
          rawSerial: [rawEntry, ...state.rawSerial].slice(0, MAX_RAW_SERIAL),
        },
        alarmJustStarted: false,
      };
    }
  }
}

/**
 * Time-based state updates (no-signal watchdog & alarm confirmation completion).
 */
export function tickState(
  state: DashboardState,
  now: number,
): TransitionResult {
  if (!state.connected) {
    return { state, alarmJustStarted: false };
  }

  // Check 5-second no-signal timeout once armed (normal or alarm)
  if (
    (state.detectorState === 'normal' || state.detectorState === 'alarm') &&
    state.lastSmokeAt !== null &&
    now - state.lastSmokeAt >= NO_SIGNAL_TIMEOUT_MS
  ) {
    const next: DashboardState = {
      ...state,
      detectorState: 'no_signal',
      aboveTriggerSince: null,
    };
    return {
      state: appendLog(
        next,
        now,
        'warning',
        'Connection lost: detector stopped responding',
      ),
      alarmJustStarted: false,
    };
  }

  // Complete 1-second alarm confirmation if smoke is still above threshold
  if (
    state.detectorState === 'normal' &&
    state.aboveTriggerSince !== null &&
    state.liveSmoke !== null &&
    state.trigger !== null &&
    state.liveSmoke > state.trigger &&
    now - state.aboveTriggerSince >= ALARM_CONFIRM_MS
  ) {
    const next: DashboardState = {
      ...state,
      detectorState: 'alarm',
      alarmStartedAt: now,
      alarmPeak: state.liveSmoke,
    };
    return {
      state: appendLog(
        next,
        now,
        'alarm',
        `Alarm started (reading ${state.liveSmoke}, threshold ${state.trigger})`,
      ),
      alarmJustStarted: true,
    };
  }

  return { state, alarmJustStarted: false };
}

export function getPeakLast10Minutes(
  readings: SmokeReading[],
  now: number,
): number | null {
  const cutoff = now - TEN_MINUTES_MS;
  let peak: number | null = null;
  for (let i = readings.length - 1; i >= 0; i -= 1) {
    const r = readings[i];
    if (r.timestamp < cutoff) {
      break;
    }
    if (peak === null || r.smoke > peak) {
      peak = r.smoke;
    }
  }
  return peak;
}

export function getWarmupProgress(
  state: DashboardState,
  now: number,
): { remainingSeconds: number; fraction: number } {
  if (state.detectorState !== 'warming_up') {
    return { remainingSeconds: 0, fraction: 1 };
  }
  if (state.warmupStartedAt === null) {
    return {
      remainingSeconds: Math.round(state.warmupDurationMs / 1000),
      fraction: 0,
    };
  }
  const elapsed = Math.max(0, now - state.warmupStartedAt);
  const remainingMs = Math.max(0, state.warmupDurationMs - elapsed);
  return {
    remainingSeconds: Math.ceil(remainingMs / 1000),
    fraction: Math.min(1, elapsed / state.warmupDurationMs),
  };
}

export function getSmokeConfirmProgress(
  state: DashboardState,
  now: number,
): { active: boolean; fraction: number; elapsedMs: number } {
  if (state.detectorState === 'alarm') {
    return { active: true, fraction: 1, elapsedMs: ALARM_CONFIRM_MS };
  }
  if (state.aboveTriggerSince === null || state.detectorState !== 'normal') {
    return { active: false, fraction: 0, elapsedMs: 0 };
  }
  const elapsedMs = Math.max(0, now - state.aboveTriggerSince);
  return {
    active: true,
    fraction: Math.min(1, elapsedMs / ALARM_CONFIRM_MS),
    elapsedMs,
  };
}
