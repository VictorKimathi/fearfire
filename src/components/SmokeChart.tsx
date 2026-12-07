import { formatTime24 } from '../lib/format';
import { TEN_MINUTES_MS, type SmokeReading } from '../lib/stateMachine';

export interface SmokeChartProps {
  readings: SmokeReading[];
  baseline: number | null;
  trigger: number | null;
  now: number;
}

const WIDTH = 880;
const HEIGHT = 280;
const PAD_LEFT = 48;
const PAD_RIGHT = 18;
const PAD_TOP = 16;
const PAD_BOTTOM = 32;
const PLOT_W = WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_H = HEIGHT - PAD_TOP - PAD_BOTTOM;
const Y_MAX = 1023;
const Y_TICKS = [0, 256, 512, 768, 1023];

function yForValue(val: number): number {
  const clamped = Math.max(0, Math.min(Y_MAX, val));
  return PAD_TOP + PLOT_H - (clamped / Y_MAX) * PLOT_H;
}

export function SmokeChart({
  readings,
  baseline,
  trigger,
  now,
}: SmokeChartProps) {
  const windowEnd =
    readings.length > 0
      ? Math.max(now, readings[readings.length - 1].timestamp)
      : now;
  const windowStart = windowEnd - TEN_MINUTES_MS;

  const visible = readings.filter((r) => r.timestamp >= windowStart);

  const xForTime = (ts: number): number => {
    const ratio = (ts - windowStart) / TEN_MINUTES_MS;
    const clamped = Math.max(0, Math.min(1, ratio));
    return PAD_LEFT + clamped * PLOT_W;
  };

  // Build polyline path for live smoke reading
  const linePoints = visible
    .map((r) => `${xForTime(r.timestamp).toFixed(1)},${yForValue(r.smoke).toFixed(1)}`)
    .join(' ');

  // Build shaded rectangles for contiguous alarm periods
  const alarmBands: Array<{ x1: number; x2: number }> = [];
  let bandStart: number | null = null;
  let lastAlarmTs: number | null = null;

  for (const r of visible) {
    if (r.inAlarm) {
      if (bandStart === null) {
        bandStart = r.timestamp;
      }
      lastAlarmTs = r.timestamp;
    } else if (bandStart !== null && lastAlarmTs !== null) {
      alarmBands.push({
        x1: xForTime(bandStart),
        x2: Math.max(xForTime(r.timestamp), xForTime(bandStart) + 3),
      });
      bandStart = null;
      lastAlarmTs = null;
    }
  }
  if (bandStart !== null && lastAlarmTs !== null) {
    alarmBands.push({
      x1: xForTime(bandStart),
      x2: Math.max(xForTime(lastAlarmTs), xForTime(bandStart) + 3),
    });
  }

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({
    x: PAD_LEFT + fraction * PLOT_W,
    label: formatTime24(windowStart + fraction * TEN_MINUTES_MS),
  }));

  const baselineY = baseline !== null ? yForValue(baseline) : null;
  const triggerY = trigger !== null ? yForValue(trigger) : null;

  return (
    <section className="panel chart-panel" aria-label="Smoke reading chart">
      <div className="panel__header">
        <div>
          <h2 className="panel__title">Smoke reading (last 10 minutes)</h2>
          <p className="panel__subtitle">
            Updated every 500 ms, up to 1,200 readings.
          </p>
        </div>
        <div className="chart-legend" aria-label="Chart legend">
          <span className="chart-legend__item">
            <span className="swatch swatch--line" />
            Smoke reading
          </span>
          <span className="chart-legend__item">
            <span className="swatch swatch--baseline" />
            Baseline
          </span>
          <span className="chart-legend__item">
            <span className="swatch swatch--trigger" />
            Alarm threshold
          </span>
          <span className="chart-legend__item">
            <span className="swatch swatch--alarm" />
            Alarm active
          </span>
        </div>
      </div>

      <div className="chart-wrap">
        <svg
          className="chart-svg"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label="Line chart of smoke sensor readings from 0 to 1023 over the last 10 minutes"
        >
          {/* Plot area border */}
          <rect
            x={PAD_LEFT}
            y={PAD_TOP}
            width={PLOT_W}
            height={PLOT_H}
            fill="#FAFBFA"
            stroke="#D6DAD4"
            strokeWidth={1}
          />

          {/* Horizontal Y gridlines & labels */}
          {Y_TICKS.map((tick) => {
            const y = yForValue(tick);
            return (
              <g key={tick}>
                <line
                  x1={PAD_LEFT}
                  y1={y}
                  x2={PAD_LEFT + PLOT_W}
                  y2={y}
                  stroke="#E4E7E2"
                  strokeWidth={1}
                />
                <text
                  x={PAD_LEFT - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="chart-axis-text tabular"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Shaded alarm active periods */}
          {alarmBands.map((band, idx) => (
            <rect
              key={idx}
              x={band.x1}
              y={PAD_TOP}
              width={Math.max(2, band.x2 - band.x1)}
              height={PLOT_H}
              fill="rgba(200, 50, 30, 0.14)"
            />
          ))}

          {/* Baseline dashed green line */}
          {baselineY !== null && (
            <g>
              <line
                x1={PAD_LEFT}
                y1={baselineY}
                x2={PAD_LEFT + PLOT_W}
                y2={baselineY}
                stroke="#2F7D5B"
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
              <text
                x={PAD_LEFT + 6}
                y={Math.max(PAD_TOP + 12, baselineY - 5)}
                className="chart-ref-label chart-ref-label--baseline tabular"
              >
                Baseline {baseline}
              </text>
            </g>
          )}

          {/* Trigger dashed red line */}
          {triggerY !== null && (
            <g>
              <line
                x1={PAD_LEFT}
                y1={triggerY}
                x2={PAD_LEFT + PLOT_W}
                y2={triggerY}
                stroke="#C8321E"
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
              <text
                x={PAD_LEFT + 6}
                y={Math.max(PAD_TOP + 12, triggerY - 5)}
                className="chart-ref-label chart-ref-label--trigger tabular"
              >
                Trigger {trigger}
              </text>
            </g>
          )}

          {/* Live smoke polyline */}
          {visible.length > 1 && (
            <polyline
              fill="none"
              stroke="#1B2421"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={linePoints}
            />
          )}

          {/* Single point dot if only 1 reading */}
          {visible.length === 1 && (
            <circle
              cx={xForTime(visible[0].timestamp)}
              cy={yForValue(visible[0].smoke)}
              r={3}
              fill="#1B2421"
            />
          )}

          {/* X axis time labels */}
          {xTicks.map((tick, idx) => (
            <text
              key={idx}
              x={tick.x}
              y={HEIGHT - 8}
              textAnchor={
                idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'
              }
              className="chart-axis-text tabular"
            >
              {tick.label}
            </text>
          ))}
        </svg>

        {visible.length === 0 && (
          <p className="chart-empty">
            Waiting for smoke readings from the detector.
          </p>
        )}
      </div>
    </section>
  );
}
