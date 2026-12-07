import { describe, expect, it } from 'vitest';
import { parseLine } from './parser';
import {
  applyParsedEvent,
  createInitialState,
  getPeakLast10Minutes,
  getSmokeConfirmProgress,
  getWarmupProgress,
  onConnected,
  onDisconnected,
  tickState,
} from './stateMachine';

function feedLine(
  state: ReturnType<typeof createInitialState>,
  line: string,
  now: number,
) {
  const event = parseLine(line);
  if (!event) {
    return { state, alarmJustStarted: false };
  }
  return applyParsedEvent(state, event, now);
}

describe('stateMachine', () => {
  it('walks through connect, warm-up, baseline, ready, and normal readings', () => {
    let state = createInitialState();
    expect(state.detectorState).toBe('disconnected');

    state = onConnected(state, 1000, false);
    expect(state.detectorState).toBe('warming_up');

    state = feedLine(state, 'Warming up smoke sensor (30 s)...', 1200).state;
    expect(state.detectorState).toBe('warming_up');
    expect(getWarmupProgress(state, 13_200).remainingSeconds).toBe(18);

    state = feedLine(state, 'Baseline = 312', 31_000).state;
    expect(state.baseline).toBe(312);
    expect(state.trigger).toBe(462);

    state = feedLine(state, 'Ready.', 31_200).state;
    expect(state.detectorState).toBe('normal');

    state = feedLine(state, 'smoke=340  trigger at 462', 31_700).state;
    expect(state.detectorState).toBe('normal');
    expect(state.liveSmoke).toBe(340);
    expect(state.readings).toHaveLength(1);
  });

  it('requires 1 continuous second above trigger before entering alarm, and clears immediately when smoke <= trigger', () => {
    let state = onConnected(createInitialState(), 0, false);
    state = feedLine(state, 'Baseline = 312', 100).state;
    state = feedLine(state, 'Ready.', 200).state;

    // Brief spike (< 1 s) does not trigger alarm
    state = feedLine(state, 'smoke=500  trigger at 462', 1000).state;
    expect(state.detectorState).toBe('normal');
    expect(getSmokeConfirmProgress(state, 1500).fraction).toBeCloseTo(0.5);

    // Drops back before 1 s
    state = feedLine(state, 'smoke=462  trigger at 462', 1500).state;
    expect(state.detectorState).toBe('normal');
    expect(getSmokeConfirmProgress(state, 1600).active).toBe(false);

    // Sustained smoke >= 1 s triggers alarm
    let res = feedLine(state, 'smoke=510  trigger at 462', 2000);
    state = res.state;
    expect(res.alarmJustStarted).toBe(false);
    expect(state.detectorState).toBe('normal');

    res = feedLine(state, 'smoke=540  trigger at 462', 2500);
    state = res.state;
    expect(res.alarmJustStarted).toBe(false);
    expect(state.detectorState).toBe('normal');

    res = feedLine(state, 'smoke=590  trigger at 462', 3000);
    state = res.state;
    expect(res.alarmJustStarted).toBe(true);
    expect(state.detectorState).toBe('alarm');

    // Higher peak during alarm
    res = feedLine(state, 'smoke=620  trigger at 462', 4500);
    state = res.state;
    expect(res.alarmJustStarted).toBe(false);
    expect(state.detectorState).toBe('alarm');

    // Drops to <= trigger: returns immediately to normal and logs duration + peak
    res = feedLine(state, 'smoke=340  trigger at 462', 7000);
    state = res.state;
    expect(state.detectorState).toBe('normal');
    expect(state.eventLog[0].message).toContain('Alarm cleared');
    expect(state.eventLog[0].message).toContain('4 s');
    expect(state.eventLog[0].message).toContain('peak 620');
  });

  it('enters no_signal after 5 seconds without a smoke reading and recovers on next reading', () => {
    let state = onConnected(createInitialState(), 0, false);
    state = feedLine(state, 'Ready.', 1000).state;
    state = feedLine(state, 'smoke=320  trigger at 462', 1500).state;

    // 4.9 s later: still normal
    state = tickState(state, 6400).state;
    expect(state.detectorState).toBe('normal');

    // 5.0 s later: no_signal
    state = tickState(state, 6500).state;
    expect(state.detectorState).toBe('no_signal');
    expect(state.eventLog[0].message).toContain('stopped responding');

    // Next reading restores normal
    state = feedLine(state, 'smoke=325  trigger at 462', 8000).state;
    expect(state.detectorState).toBe('normal');
  });

  it('tracks SIM900 network, signal, SMS history, and raw modem lines without affecting detector state', () => {
    let state = onConnected(createInitialState(), 0, false);
    state = feedLine(state, 'Ready.', 500).state;
    state = feedLine(state, '+CREG: 0,1', 600).state;
    state = feedLine(state, '+CSQ: 18,0', 700).state;
    state = feedLine(state, 'OK', 800).state;
    state = feedLine(state, '[SMS sent]', 900).state;
    state = feedLine(state, '[SMS failed: no prompt from SIM900]', 1000).state;

    expect(state.detectorState).toBe('normal');
    expect(state.modem.registered).toBe(true);
    expect(state.modem.signal).toBe('good');
    expect(state.smsHistory).toHaveLength(2);
    expect(state.smsHistory[0].status).toBe('failed');
    expect(state.smsHistory[0].reason).toBe('no prompt from SIM900');
    expect(state.smsHistory[1].status).toBe('sent');
    expect(state.rawSerial).toHaveLength(1);
    expect(state.rawSerial[0].line).toBe('OK');
  });

  it('preserves chart readings and logs when cable is unplugged', () => {
    let state = onConnected(createInitialState(), 0, false);
    state = feedLine(state, 'Ready.', 500).state;
    state = feedLine(state, 'smoke=350  trigger at 462', 1000).state;

    state = onDisconnected(state, 2000, 'unplugged');
    expect(state.detectorState).toBe('disconnected');
    expect(state.disconnectNotice).toBe('The Arduino was unplugged.');
    expect(state.readings).toHaveLength(1);
    expect(state.eventLog.length).toBeGreaterThan(0);
  });

  it('tracks manual alarm test state and logs start/stop', () => {
    let state = onConnected(createInitialState(), 0, false);
    state = feedLine(state, '[Test alarm ON]', 500).state;
    expect(state.manualTestActive).toBe(true);
    expect(state.eventLog[0].message).toContain('Manual alarm test started');

    state = feedLine(state, '[Test alarm OFF]', 1500).state;
    expect(state.manualTestActive).toBe(false);
    expect(state.eventLog[0].message).toContain('Manual alarm test stopped');
  });

  it('computes peak reading over the last 10 minutes', () => {
    let state = onConnected(createInitialState(), 0, false);
    state = feedLine(state, 'Ready.', 100).state;
    state = feedLine(state, 'smoke=700  trigger at 462', 1000).state;
    state = feedLine(state, 'smoke=350  trigger at 462', 700_000).state;

    expect(getPeakLast10Minutes(state.readings, 700_000)).toBe(350);
    expect(getPeakLast10Minutes(state.readings, 50_000)).toBe(700);
  });
});
