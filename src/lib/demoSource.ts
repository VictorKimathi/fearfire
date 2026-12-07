/**
 * Simulated Arduino Mega 2560 + SIM900 serial text stream.
 * Emits raw plain-text lines into the exact same line callback used by Web Serial.
 */
export interface DemoController {
  stop: () => void;
  simulateSmoke: () => void;
  simulateSmsFailure: () => void;
  toggleUnplugCable: () => void;
  skipWarmup: () => void;
  setTestAlarm: (active: boolean) => void;
  isUnplugged: () => boolean;
}

export interface DemoOptions {
  warmupDurationMs?: number;
  onLine: (line: string) => void;
  onUnplugChange?: (unplugged: boolean) => void;
}

export function startDemoSource(options: DemoOptions): DemoController {
  const { onLine, onUnplugChange, warmupDurationMs = 30_000 } = options;
  const baseline = 312;
  const trigger = 500;

  let stopped = false;
  let armed = false;
  let unplugged = false;
  let smokeUntil = 0;
  let smsPendingAt: number | null = null;
  let lastSmsSentAt = 0;
  let warmupTimer: number | null = null;
  let readingInterval: number | null = null;
  const timeouts: number[] = [];

  const emit = (line: string) => {
    if (stopped || unplugged) return;
    onLine(line);
  };

  const scheduleTimeout = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (!stopped) fn();
    }, ms);
    timeouts.push(id);
    return id;
  };

  const finishWarmup = () => {
    if (stopped || armed) return;
    armed = true;
    if (warmupTimer !== null) {
      window.clearTimeout(warmupTimer);
      warmupTimer = null;
    }
    emit(`Baseline = ${baseline}`);
    scheduleTimeout(() => emit('Ready.'), 250);

    readingInterval = window.setInterval(() => {
      if (stopped || unplugged) return;
      const now = Date.now();
      const inSmoke = now < smokeUntil;
      const noise = Math.round((Math.random() - 0.5) * 14);
      const smoke = inSmoke
        ? Math.min(1023, trigger + 115 + noise)
        : Math.max(0, baseline + 12 + noise);

      emit(`smoke=${smoke}  trigger at ${trigger}`);

      if (smsPendingAt !== null && now >= smsPendingAt) {
        smsPendingAt = null;
        if (now - lastSmsSentAt >= 60_000) {
          lastSmsSentAt = now;
          emit('OK');
          emit('[SMS sent]');
        }
      }
    }, 500);
  };

  // Boot sequence matching Arduino Mega + SIM900 firmware
  scheduleTimeout(() => emit('Warming up smoke sensor (30 s)...'), 150);
  scheduleTimeout(() => emit('OK'), 900);
  scheduleTimeout(() => emit('+CREG: 0,1'), 1200);
  scheduleTimeout(() => emit('+CSQ: 18,0'), 1500);

  warmupTimer = scheduleTimeout(finishWarmup, warmupDurationMs);

  return {
    stop: () => {
      stopped = true;
      if (warmupTimer !== null) window.clearTimeout(warmupTimer);
      if (readingInterval !== null) window.clearInterval(readingInterval);
      for (const id of timeouts) {
        window.clearTimeout(id);
      }
    },
    simulateSmoke: () => {
      if (stopped) return;
      if (!armed) {
        finishWarmup();
      }
      if (unplugged) {
        unplugged = false;
        onUnplugChange?.(false);
      }
      const now = Date.now();
      smokeUntil = now + 5000;
      smsPendingAt = now + 1800;
    },
    simulateSmsFailure: () => {
      if (stopped || unplugged) return;
      emit('ERROR');
      emit('[SMS failed: no prompt from SIM900]');
    },
    toggleUnplugCable: () => {
      if (stopped) return;
      unplugged = !unplugged;
      onUnplugChange?.(unplugged);
    },
    skipWarmup: () => {
      if (stopped || armed) return;
      finishWarmup();
    },
    setTestAlarm: (active: boolean) => {
      if (stopped || unplugged) return;
      emit(active ? '[Test alarm ON]' : '[Test alarm OFF]');
    },
    isUnplugged: () => unplugged,
  };
}
