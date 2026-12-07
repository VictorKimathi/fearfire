import { useCallback, useEffect, useRef, useState } from 'react';
import { EventLog } from './components/EventLog';
import { Hero } from './components/Hero';
import { SmokeChart } from './components/SmokeChart';
import { SmsPanel } from './components/SmsPanel';
import { Stats } from './components/Stats';
import { Tools } from './components/Tools';
import { useSerial } from './hooks/useSerial';
import { playAlarmTone, unlockAudio } from './lib/audio';
import { startDemoSource, type DemoController } from './lib/demoSource';
import { formatTime24 } from './lib/format';
import { parseLine } from './lib/parser';
import {
  applyParsedEvent,
  clearScreenData,
  createInitialState,
  getPeakLast10Minutes,
  getSmokeConfirmProgress,
  getWarmupProgress,
  onConnected,
  onDisconnected,
  tickState,
  type DashboardState,
} from './lib/stateMachine';

function buildCsv(state: DashboardState): string {
  const header = 'time,smoke,baseline,trigger,state';
  const rows = state.readings.map((r) => {
    const time = formatTime24(r.timestamp);
    const baseline = r.baseline === null ? '' : String(r.baseline);
    return `${time},${r.smoke},${baseline},${r.trigger},${r.state}`;
  });
  return [header, ...rows].join('\n') + '\n';
}

export function App() {
  const [state, setState] = useState<DashboardState>(() => createInitialState());
  const [now, setNow] = useState<number>(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [demoUnplugged, setDemoUnplugged] = useState(false);

  const notificationSupported =
    typeof window !== 'undefined' && 'Notification' in window;
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    notificationSupported ? Notification.permission : 'unsupported',
  );

  const demoRef = useRef<DemoController | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const triggerAlarmAlerts = useCallback(() => {
    if (soundEnabledRef.current) {
      playAlarmTone();
    }
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification('Smoke detected', {
          body: 'Smoke reading stayed above the alarm threshold for 1 second. Check the monitored area.',
        });
      } catch {
        // Ignore notification errors in restricted contexts
      }
    }
  }, []);

  // Single unified text-line handler used by both Web Serial and Demo mode
  const handleSerialLine = useCallback(
    (line: string) => {
      const event = parseLine(line);
      if (!event) return;

      const ts = Date.now();
      let alarmStarted = false;
      setState((prev) => {
        const res = applyParsedEvent(prev, event, ts);
        alarmStarted = res.alarmJustStarted;
        return res.state;
      });
      setNow(ts);
      if (alarmStarted) {
        triggerAlarmAlerts();
      }
    },
    [triggerAlarmAlerts],
  );

  const serial = useSerial({
    onLine: handleSerialLine,
    onConnect: () => {
      const ts = Date.now();
      setState((prev) => onConnected(prev, ts, false));
      setNow(ts);
    },
    onDisconnect: (reason) => {
      const ts = Date.now();
      setState((prev) => onDisconnected(prev, ts, reason));
      setNow(ts);
    },
  });

  // Periodic tick while connected for warm-up countdown, 1 s confirmation, and 5 s no-signal watchdog
  useEffect(() => {
    if (!state.connected) return;
    const interval = window.setInterval(() => {
      const ts = Date.now();
      let alarmStarted = false;
      setState((prev) => {
        const res = tickState(prev, ts);
        alarmStarted = res.alarmJustStarted;
        return res.state;
      });
      setNow(ts);
      if (alarmStarted) {
        triggerAlarmAlerts();
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [state.connected, triggerAlarmAlerts]);

  // Clean up demo on unmount
  useEffect(() => {
    return () => {
      demoRef.current?.stop();
    };
  }, []);

  const handleStartDemo = useCallback(() => {
    serial.clearError();
    demoRef.current?.stop();
    setDemoUnplugged(false);
    const ts = Date.now();
    setState((prev) => onConnected(prev, ts, true));
    setNow(ts);

    demoRef.current = startDemoSource({
      onLine: handleSerialLine,
      onUnplugChange: (unplugged) => setDemoUnplugged(unplugged),
    });
  }, [handleSerialLine, serial]);

  const handleStopDemo = useCallback(() => {
    demoRef.current?.stop();
    demoRef.current = null;
    setDemoUnplugged(false);
    const ts = Date.now();
    setState((prev) => onDisconnected(prev, ts, 'user'));
    setNow(ts);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        unlockAudio();
      }
      return next;
    });
  }, []);

  const handleEnableNotifications = useCallback(async () => {
    if (!notificationSupported) return;
    try {
      const perm = await Notification.requestPermission();
      setNotificationPermission(perm);
    } catch {
      // Ignore permission request failure
    }
  }, [notificationSupported]);

  const handleDownloadCsv = useCallback(() => {
    if (state.readings.length === 0) return;
    const csv = buildCsv(state);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `smoke-readings-${formatTime24(Date.now()).replace(/:/g, '-')}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, [state]);

  const handleClearScreen = useCallback(() => {
    setState((prev) => clearScreenData(prev));
  }, []);

  const handleToggleTestAlarm = useCallback(() => {
    const nextActive = !state.manualTestActive;
    if (state.isDemo) {
      demoRef.current?.setTestAlarm(nextActive);
      return;
    }
    if (serial.isConnected) {
      void serial.sendCommand(nextActive ? 'TEST_ALARM_ON' : 'TEST_ALARM_OFF');
    }
  }, [serial, state.isDemo, state.manualTestActive]);

  const warmup = getWarmupProgress(state, now);
  const confirm = getSmokeConfirmProgress(state, now);
  const peak10Min = getPeakLast10Minutes(state.readings, now);

  return (
    <div className="app-shell">
      <Hero
        detectorState={state.detectorState}
        connected={state.connected}
        isConnecting={serial.isConnecting}
        isDemo={state.isDemo}
        isSerialSupported={serial.isSupported}
        warmupRemainingSeconds={warmup.remainingSeconds}
        warmupFraction={warmup.fraction}
        confirmActive={confirm.active}
        confirmFraction={confirm.fraction}
        errorMessage={serial.error}
        disconnectNotice={state.disconnectNotice}
        demoUnplugged={demoUnplugged}
        onConnect={() => void serial.connect()}
        onDisconnect={() => void serial.disconnect()}
        onStartDemo={handleStartDemo}
        onStopDemo={handleStopDemo}
        onDemoSimulateSmoke={() => demoRef.current?.simulateSmoke()}
        onDemoSimulateSmsFailure={() => demoRef.current?.simulateSmsFailure()}
        onDemoToggleUnplug={() => demoRef.current?.toggleUnplugCable()}
        onDemoSkipWarmup={() => demoRef.current?.skipWarmup()}
      />

      <main className="main-content">
        <Stats
          liveSmoke={state.liveSmoke}
          baseline={state.baseline}
          trigger={state.trigger}
          peak10Min={peak10Min}
          isAlarm={state.detectorState === 'alarm'}
        />

        <SmokeChart
          readings={state.readings}
          baseline={state.baseline}
          trigger={state.trigger}
          now={now}
        />

        <div className="two-col">
          <SmsPanel
            modem={state.modem}
            smsHistory={state.smsHistory}
            rawSerial={state.rawSerial}
          />
          <EventLog entries={state.eventLog} />
        </div>

        <Tools
          connected={state.connected}
          manualTestActive={state.manualTestActive}
          hasReadings={state.readings.length > 0}
          soundEnabled={soundEnabled}
          notificationSupported={notificationSupported}
          notificationPermission={notificationPermission}
          onToggleTestAlarm={handleToggleTestAlarm}
          onDownloadCsv={handleDownloadCsv}
          onClearScreen={handleClearScreen}
          onToggleSound={handleToggleSound}
          onEnableNotifications={() => void handleEnableNotifications()}
        />
      </main>
    </div>
  );
}

export default App;
