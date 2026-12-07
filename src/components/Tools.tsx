export interface ToolsProps {
  connected: boolean;
  manualTestActive: boolean;
  hasReadings: boolean;
  soundEnabled: boolean;
  notificationSupported: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  onToggleTestAlarm: () => void;
  onDownloadCsv: () => void;
  onClearScreen: () => void;
  onToggleSound: () => void;
  onEnableNotifications: () => void;
}

export function Tools({
  connected,
  manualTestActive,
  hasReadings,
  soundEnabled,
  notificationSupported,
  notificationPermission,
  onToggleTestAlarm,
  onDownloadCsv,
  onClearScreen,
  onToggleSound,
  onEnableNotifications,
}: ToolsProps) {
  return (
    <section className="panel tools-panel" aria-label="Dashboard tools">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Tools and alerts</h2>
          <p className="panel__subtitle">
            Test the buzzer and LED on the Arduino, export readings, or enable local browser alerts.
          </p>
        </div>
        {manualTestActive && (
          <span className="tag tag--danger">Buzzer and LED test active</span>
        )}
      </div>

      <div className="tools-row">
        <button
          type="button"
          className={`btn ${manualTestActive ? 'btn--danger' : 'btn--secondary'}`}
          onClick={onToggleTestAlarm}
          disabled={!connected}
          aria-pressed={manualTestActive}
        >
          {manualTestActive ? 'Stop alarm test' : 'Test alarm (buzzer & LED)'}
        </button>

        <button
          type="button"
          className="btn btn--secondary"
          onClick={onDownloadCsv}
          disabled={!hasReadings}
        >
          Download readings as CSV
        </button>

        <button
          type="button"
          className="btn btn--secondary"
          onClick={onClearScreen}
        >
          Clear screen
        </button>

        <button
          type="button"
          className={`btn ${soundEnabled ? 'btn--active' : 'btn--secondary'}`}
          onClick={onToggleSound}
          aria-pressed={soundEnabled}
        >
          Alarm sound: {soundEnabled ? 'On' : 'Off'}
        </button>

        {notificationSupported && notificationPermission === 'default' && (
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onEnableNotifications}
          >
            Enable browser notifications
          </button>
        )}

        {notificationSupported && notificationPermission === 'granted' && (
          <span className="tag tag--ok">Browser notifications enabled</span>
        )}

        {notificationSupported && notificationPermission === 'denied' && (
          <span className="tag tag--muted">
            Browser notifications blocked in browser settings
          </span>
        )}
      </div>
    </section>
  );
}
