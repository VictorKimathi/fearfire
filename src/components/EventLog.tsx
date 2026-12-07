import { formatTime24 } from '../lib/format';
import type { EventLogEntry, EventLogKind } from '../lib/stateMachine';

export interface EventLogProps {
  entries: EventLogEntry[];
}

function labelForKind(kind: EventLogKind): { text: string; className: string } {
  switch (kind) {
    case 'alarm':
      return { text: 'Alarm', className: 'tag--danger' };
    case 'cleared':
      return { text: 'Cleared', className: 'tag--ok' };
    case 'sms_sent':
      return { text: 'SMS', className: 'tag--ok' };
    case 'sms_failed':
      return { text: 'SMS failed', className: 'tag--danger' };
    case 'warning':
      return { text: 'Warning', className: 'tag--warn' };
    case 'warmup':
      return { text: 'Warm-up', className: 'tag--warn' };
    case 'info':
    default:
      return { text: 'Info', className: 'tag--muted' };
  }
}

export function EventLog({ entries }: EventLogProps) {
  return (
    <section className="panel" aria-label="Event log">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Event log</h2>
          <p className="panel__subtitle">
            Newest first, up to 200 entries.
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <p className="empty-text">No events recorded yet.</p>
      ) : (
        <ol className="event-log">
          {entries.map((entry) => {
            const badge = labelForKind(entry.kind);
            return (
              <li key={entry.id} className="event-log__item">
                <span className="event-log__time tabular">
                  {formatTime24(entry.timestamp)}
                </span>
                <span className={`tag ${badge.className}`}>{badge.text}</span>
                <span className="event-log__message">{entry.message}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
