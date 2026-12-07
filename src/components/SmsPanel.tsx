import { formatTime24 } from '../lib/format';
import type { ModemState, RawSerialEntry, SmsRecord } from '../lib/stateMachine';

export interface SmsPanelProps {
  modem: ModemState;
  smsHistory: SmsRecord[];
  rawSerial: RawSerialEntry[];
}

function formatSignal(signal: ModemState['signal']): string {
  switch (signal) {
    case 'good':
      return 'Good';
    case 'fair':
      return 'Fair';
    case 'weak':
      return 'Weak';
    case 'unknown':
    default:
      return 'Unknown';
  }
}

export function SmsPanel({ modem, smsHistory, rawSerial }: SmsPanelProps) {
  const registeredText =
    modem.registered === null
      ? 'Unknown'
      : modem.registered
        ? 'Yes'
        : 'No';

  const registeredTone =
    modem.registered === true
      ? 'tag--ok'
      : modem.registered === false
        ? 'tag--danger'
        : 'tag--muted';

  const signalTone =
    modem.signal === 'good'
      ? 'tag--ok'
      : modem.signal === 'fair'
        ? 'tag--warn'
        : modem.signal === 'weak'
          ? 'tag--danger'
          : 'tag--muted';

  return (
    <section className="panel" aria-label="SMS and mobile network status">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">SMS and network</h2>
          <p className="panel__subtitle">
            The Arduino sends at most one SMS per minute.
          </p>
        </div>
      </div>

      <dl className="modem-grid">
        <div className="modem-metric">
          <dt className="modem-metric__label">Modem registered</dt>
          <dd className="modem-metric__value">
            <span className={`tag ${registeredTone}`}>{registeredText}</span>
          </dd>
        </div>

        <div className="modem-metric">
          <dt className="modem-metric__label">Signal strength</dt>
          <dd className="modem-metric__value">
            <span className={`tag ${signalTone}`}>
              {formatSignal(modem.signal)}
              {modem.csq !== null && modem.csq !== 99 ? ` (${modem.csq})` : ''}
            </span>
          </dd>
        </div>
      </dl>

      <div className="subsection">
        <h3 className="subsection__title">SMS history</h3>
        {smsHistory.length === 0 ? (
          <p className="empty-text">No SMS activity recorded yet.</p>
        ) : (
          <ul className="sms-list">
            {smsHistory.map((item) => (
              <li key={item.id} className="sms-list__item">
                <span
                  className={`tag ${
                    item.status === 'sent' ? 'tag--ok' : 'tag--danger'
                  }`}
                >
                  {item.status === 'sent' ? 'SMS sent' : 'SMS failed'}
                </span>
                <span className="sms-list__time tabular">
                  {formatTime24(item.timestamp)}
                </span>
                {item.reason && (
                  <span className="sms-list__reason">{item.reason}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <details className="raw-serial">
        <summary className="raw-serial__summary">
          Raw serial ({rawSerial.length})
        </summary>
        {rawSerial.length === 0 ? (
          <p className="empty-text">No unrecognised modem lines received.</p>
        ) : (
          <ul className="raw-serial__list">
            {rawSerial.map((entry) => (
              <li key={entry.id} className="raw-serial__item tabular">
                <span className="raw-serial__time">
                  {formatTime24(entry.timestamp)}
                </span>
                <code className="raw-serial__code">{entry.line}</code>
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}
