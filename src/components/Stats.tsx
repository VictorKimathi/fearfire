export interface StatsProps {
  liveSmoke: number | null;
  baseline: number | null;
  trigger: number | null;
  peak10Min: number | null;
  isAlarm: boolean;
}

function displayValue(val: number | null): string {
  return val === null ? '—' : String(val);
}

export function Stats({
  liveSmoke,
  baseline,
  trigger,
  peak10Min,
  isAlarm,
}: StatsProps) {
  return (
    <section className="stats-grid" aria-label="Current sensor readings">
      <div className={`panel stat-card${isAlarm ? ' stat-card--alarm' : ''}`}>
        <div className="stat-card__label">Live smoke reading</div>
        <div className="stat-card__value tabular">{displayValue(liveSmoke)}</div>
        <div className="stat-card__hint">Scale 0 to 1023</div>
      </div>

      <div className="panel stat-card">
        <div className="stat-card__label">Baseline</div>
        <div className="stat-card__value tabular">{displayValue(baseline)}</div>
        <div className="stat-card__hint">Clean-air reference</div>
      </div>

      <div className="panel stat-card">
        <div className="stat-card__label">Alarm threshold</div>
        <div className="stat-card__value tabular">{displayValue(trigger)}</div>
        <div className="stat-card__hint">Triggers alarm above this</div>
      </div>

      <div className="panel stat-card">
        <div className="stat-card__label">Peak (last 10 min)</div>
        <div className="stat-card__value tabular">{displayValue(peak10Min)}</div>
        <div className="stat-card__hint">Highest recent reading</div>
      </div>
    </section>
  );
}
