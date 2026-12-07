export type SignalStrength = 'weak' | 'fair' | 'good' | 'unknown';

export type ParsedEvent =
  | { type: 'warmup'; durationSeconds: number }
  | { type: 'baseline'; value: number }
  | { type: 'ready' }
  | { type: 'reading'; smoke: number; trigger: number }
  | { type: 'sms_sent' }
  | { type: 'sms_failed'; reason?: string }
  | { type: 'signal'; csq: number; ber: number; strength: SignalStrength }
  | { type: 'network'; mode: number; status: number; registered: boolean }
  | { type: 'test_alarm'; active: boolean }
  | { type: 'raw_modem'; line: string };

const WARMUP_RE = /^Warming up smoke sensor \((\d+)\s*s\)\.\.\.$/;
const BASELINE_RE = /^Baseline\s*=\s*(\d+)$/;
const READY_RE = /^Ready\.$/;
const READING_RE = /^smoke=(\d+)\s+trigger at\s+(\d+)$/;
const SMS_SENT_RE = /^\[SMS sent\]$/;
const SMS_FAILED_RE = /^\[SMS failed(?::\s*(.+))?\]$/;
const CSQ_RE = /^\+CSQ:\s*(\d+),\s*(\d+)$/;
const CREG_RE = /^\+CREG:\s*(\d+),\s*(\d+)$/;
const TEST_ALARM_ON_RE = /^\[Test alarm ON\]$/;
const TEST_ALARM_OFF_RE = /^\[Test alarm OFF\]$/;

// Printable ASCII modem/AT lines that aren't one of the structured events
const PRINTABLE_MODEM_RE = /^[\x20-\x7E]+$/;

/**
 * Classifies a SIM900 CSQ value (0-31 or 99) into signal strength.
 * 0-9 weak, 10-14 fair, 15-31 good, 99 (or out of range) unknown.
 */
export function classifySignalStrength(csq: number): SignalStrength {
  if (csq === 99 || csq < 0 || csq > 31) {
    return 'unknown';
  }
  if (csq <= 9) {
    return 'weak';
  }
  if (csq <= 14) {
    return 'fair';
  }
  return 'good';
}

/**
 * Splits an incoming serial text chunk using a carried-over partial-line buffer.
 * Returns complete lines (without CR/LF) and the remaining incomplete buffer.
 */
export function splitSerialLines(
  buffer: string,
  chunk: string,
): { lines: string[]; remainder: string } {
  const combined = buffer + chunk;
  const parts = combined.split(/\r?\n/);
  const remainder = parts.pop() ?? '';
  const lines = parts.map((line) => line.replace(/\r/g, ''));
  return { lines, remainder };
}

/**
 * Pure parser: converts a single serial text line into a typed event.
 * Returns null for empty or garbled/non-printable lines.
 * Unrecognised printable modem lines return { type: 'raw_modem', line }
 * so the caller can show them only in the collapsible "Raw serial" panel.
 */
export function parseLine(rawLine: string): ParsedEvent | null {
  const line = rawLine.replace(/\r/g, '').trim();
  if (line.length === 0) {
    return null;
  }

  const warmupMatch = WARMUP_RE.exec(line);
  if (warmupMatch) {
    const durationSeconds = Number.parseInt(warmupMatch[1], 10);
    if (Number.isFinite(durationSeconds) && durationSeconds > 0) {
      return { type: 'warmup', durationSeconds };
    }
    return null;
  }

  const baselineMatch = BASELINE_RE.exec(line);
  if (baselineMatch) {
    const value = Number.parseInt(baselineMatch[1], 10);
    if (Number.isInteger(value) && value >= 0 && value <= 1023) {
      return { type: 'baseline', value };
    }
    return null;
  }

  if (READY_RE.test(line)) {
    return { type: 'ready' };
  }

  const readingMatch = READING_RE.exec(line);
  if (readingMatch) {
    const smoke = Number.parseInt(readingMatch[1], 10);
    const trigger = Number.parseInt(readingMatch[2], 10);
    if (
      Number.isInteger(smoke) &&
      smoke >= 0 &&
      smoke <= 1023 &&
      Number.isInteger(trigger) &&
      trigger >= 0 &&
      trigger <= 1200
    ) {
      return { type: 'reading', smoke, trigger };
    }
    return null;
  }

  if (SMS_SENT_RE.test(line)) {
    return { type: 'sms_sent' };
  }

  const smsFailedMatch = SMS_FAILED_RE.exec(line);
  if (smsFailedMatch) {
    const reason = smsFailedMatch[1]?.trim();
    return reason ? { type: 'sms_failed', reason } : { type: 'sms_failed' };
  }

  const csqMatch = CSQ_RE.exec(line);
  if (csqMatch) {
    const csq = Number.parseInt(csqMatch[1], 10);
    const ber = Number.parseInt(csqMatch[2], 10);
    return {
      type: 'signal',
      csq,
      ber,
      strength: classifySignalStrength(csq),
    };
  }

  const cregMatch = CREG_RE.exec(line);
  if (cregMatch) {
    const mode = Number.parseInt(cregMatch[1], 10);
    const status = Number.parseInt(cregMatch[2], 10);
    const registered = mode === 0 && (status === 1 || status === 5);
    return { type: 'network', mode, status, registered };
  }

  if (TEST_ALARM_ON_RE.test(line)) {
    return { type: 'test_alarm', active: true };
  }

  if (TEST_ALARM_OFF_RE.test(line)) {
    return { type: 'test_alarm', active: false };
  }

  // Only keep clean printable ASCII lines for the collapsible Raw serial panel;
  // drop garbled binary/control-character noise completely.
  if (PRINTABLE_MODEM_RE.test(line)) {
    return { type: 'raw_modem', line };
  }

  return null;
}
