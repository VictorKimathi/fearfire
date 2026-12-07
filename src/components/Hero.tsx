import type { DetectorState } from '../lib/stateMachine';

export interface HeroProps {
  detectorState: DetectorState;
  connected: boolean;
  isConnecting: boolean;
  isDemo: boolean;
  isSerialSupported: boolean;
  warmupRemainingSeconds: number;
  warmupFraction: number;
  confirmActive: boolean;
  confirmFraction: number;
  errorMessage: string | null;
  disconnectNotice: string | null;
  demoUnplugged: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onStartDemo: () => void;
  onStopDemo: () => void;
  onDemoSimulateSmoke: () => void;
  onDemoSimulateSmsFailure: () => void;
  onDemoToggleUnplug: () => void;
  onDemoSkipWarmup: () => void;
}

function getHeroCopy(
  state: DetectorState,
  warmupRemainingSeconds: number,
  isSerialSupported: boolean,
  disconnectNotice: string | null,
): { label: string; headline: string; explanation: string } {
  switch (state) {
    case 'warming_up':
      return {
        label: 'Status: Warming up',
        headline:
          warmupRemainingSeconds > 0
            ? `Sensor warming up, ready in ${warmupRemainingSeconds} s`
            : 'Sensor warming up',
        explanation:
          'Connecting resets the Arduino Mega, so the 30-second warm-up runs after every connection.',
      };
    case 'normal':
      return {
        label: 'Status: Normal',
        headline: 'All clear',
        explanation:
          'Smoke readings are below the alarm threshold. Use Tools below to manually test the buzzer and LED.',
      };
    case 'alarm':
      return {
        label: 'Status: Alarm',
        headline: 'Smoke detected',
        explanation:
          'Smoke has stayed above the alarm threshold for at least 1 second. Check the monitored area immediately.',
      };
    case 'no_signal':
      return {
        label: 'Status: No signal',
        headline: 'No signal from detector',
        explanation:
          'Detector stopped responding. Check the cable and power.',
      };
    case 'disconnected':
    default:
      if (!isSerialSupported) {
        return {
          label: 'Status: Disconnected',
          headline: 'Detector disconnected',
          explanation: 'Open this page in Chrome or Edge on a computer.',
        };
      }
      if (disconnectNotice) {
        return {
          label: 'Status: Disconnected',
          headline: 'Detector disconnected',
          explanation: `${disconnectNotice} Reconnect the USB cable to resume; the 30-second warm-up begins again after every connect.`,
        };
      }
      return {
        label: 'Status: Disconnected',
        headline: 'Detector disconnected',
        explanation:
          'Connect the Arduino Mega by USB cable to monitor live readings. The Mega resets on connect and runs a 30-second warm-up.',
      };
  }
}

export function Hero({
  detectorState,
  connected,
  isConnecting,
  isDemo,
  isSerialSupported,
  warmupRemainingSeconds,
  warmupFraction,
  confirmActive,
  confirmFraction,
  errorMessage,
  disconnectNotice,
  demoUnplugged,
  onConnect,
  onDisconnect,
  onStartDemo,
  onStopDemo,
  onDemoSimulateSmoke,
  onDemoSimulateSmsFailure,
  onDemoToggleUnplug,
  onDemoSkipWarmup,
}: HeroProps) {
  const copy = getHeroCopy(
    detectorState,
    warmupRemainingSeconds,
    isSerialSupported,
    disconnectNotice,
  );

  return (
    <header className={`hero hero--${detectorState}`} role="banner">
      <div className="hero__inner">
        <div className="hero__top">
          <div className="hero__meta">
            <span className="hero__status-label">{copy.label}</span>
            {isDemo && <span className="badge-demo">Demo mode</span>}
          </div>

          <div className="hero__actions">
            {!connected ? (
              <>
                <button
                  type="button"
                  className="btn btn--hero-primary"
                  onClick={onConnect}
                  disabled={!isSerialSupported || isConnecting}
                >
                  {isConnecting ? 'Connecting...' : 'Connect Arduino'}
                </button>
                <button
                  type="button"
                  className="btn btn--hero-secondary"
                  onClick={onStartDemo}
                >
                  Try demo
                </button>
              </>
            ) : isDemo ? (
              <button
                type="button"
                className="btn btn--hero-primary"
                onClick={onStopDemo}
              >
                Stop demo
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--hero-primary"
                onClick={onDisconnect}
              >
                Disconnect
              </button>
            )}
          </div>
        </div>

        <h1 className="hero__headline">{copy.headline}</h1>
        <p className="hero__explanation">{copy.explanation}</p>

        {errorMessage && (
          <div className="hero__notice" role="alert">
            {errorMessage}
          </div>
        )}

        {detectorState === 'warming_up' && (
          <div className="progress-block" aria-label="Sensor warm-up progress">
            <div className="progress-block__header">
              <span>Warm-up progress</span>
              <span className="tabular">
                {Math.round(warmupFraction * 100)}% ({warmupRemainingSeconds} s
                remaining)
              </span>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(warmupFraction * 100)}
            >
              <div
                className="progress-fill"
                style={{ width: `${Math.round(warmupFraction * 100)}%` }}
              />
            </div>
          </div>
        )}

        {confirmActive && (
          <div
            className="progress-block"
            aria-label="1-second smoke confirmation progress"
          >
            <div className="progress-block__header">
              <span>
                {detectorState === 'alarm'
                  ? 'Smoke confirmed (1 s threshold met)'
                  : 'Confirming smoke reading (1 s required)'}
              </span>
              <span className="tabular">
                {Math.round(confirmFraction * 100)}%
              </span>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(confirmFraction * 100)}
            >
              <div
                className="progress-fill"
                style={{ width: `${Math.round(confirmFraction * 100)}%` }}
              />
            </div>
          </div>
        )}

        {isDemo && (
          <div className="demo-bar" aria-label="Demo mode controls">
            <span className="demo-bar__label">Demo controls:</span>
            <div className="demo-bar__buttons">
              <button
                type="button"
                className="btn btn--demo"
                onClick={onDemoSimulateSmoke}
              >
                Simulate smoke
              </button>
              <button
                type="button"
                className="btn btn--demo"
                onClick={onDemoSimulateSmsFailure}
              >
                Simulate SMS failure
              </button>
              <button
                type="button"
                className="btn btn--demo"
                onClick={onDemoToggleUnplug}
              >
                {demoUnplugged ? 'Reconnect cable' : 'Unplug cable'}
              </button>
              {detectorState === 'warming_up' && (
                <button
                  type="button"
                  className="btn btn--demo"
                  onClick={onDemoSkipWarmup}
                >
                  Skip warm-up
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
