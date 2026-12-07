import { describe, expect, it } from 'vitest';
import {
  classifySignalStrength,
  parseLine,
  splitSerialLines,
} from './parser';

describe('splitSerialLines', () => {
  it('splits complete lines and preserves partial remainder across chunks', () => {
    const first = splitSerialLines('', 'Baseline = 312\r\nReady.\r\nsmoke=34');
    expect(first.lines).toEqual(['Baseline = 312', 'Ready.']);
    expect(first.remainder).toBe('smoke=34');

    const second = splitSerialLines(
      first.remainder,
      '0  trigger at 462\r\nsmoke=345',
    );
    expect(second.lines).toEqual(['smoke=340  trigger at 462']);
    expect(second.remainder).toBe('smoke=345');
  });

  it('handles LF-only line endings and empty chunks', () => {
    const res = splitSerialLines('OK', '\n+CSQ: 18,0\n');
    expect(res.lines).toEqual(['OK', '+CSQ: 18,0']);
    expect(res.remainder).toBe('');
  });
});

describe('classifySignalStrength', () => {
  it('classifies CSQ values according to SIM900 ranges', () => {
    expect(classifySignalStrength(0)).toBe('weak');
    expect(classifySignalStrength(9)).toBe('weak');
    expect(classifySignalStrength(10)).toBe('fair');
    expect(classifySignalStrength(14)).toBe('fair');
    expect(classifySignalStrength(15)).toBe('good');
    expect(classifySignalStrength(31)).toBe('good');
    expect(classifySignalStrength(99)).toBe('unknown');
    expect(classifySignalStrength(45)).toBe('unknown');
  });
});

describe('parseLine', () => {
  it('parses warm-up, baseline, ready, and smoke reading lines', () => {
    expect(parseLine('Warming up smoke sensor (30 s)...')).toEqual({
      type: 'warmup',
      durationSeconds: 30,
    });
    expect(parseLine('Baseline = 312')).toEqual({
      type: 'baseline',
      value: 312,
    });
    expect(parseLine('Ready.')).toEqual({ type: 'ready' });
    expect(parseLine('smoke=340  trigger at 462')).toEqual({
      type: 'reading',
      smoke: 340,
      trigger: 462,
    });
  });

  it('parses SIM900 SMS status lines', () => {
    expect(parseLine('[SMS sent]')).toEqual({ type: 'sms_sent' });
    expect(parseLine('[SMS failed]')).toEqual({ type: 'sms_failed' });
    expect(parseLine('[SMS failed: no prompt from SIM900]')).toEqual({
      type: 'sms_failed',
      reason: 'no prompt from SIM900',
    });
  });

  it('parses +CSQ and +CREG modem lines', () => {
    expect(parseLine('+CSQ: 18,0')).toEqual({
      type: 'signal',
      csq: 18,
      ber: 0,
      strength: 'good',
    });
    expect(parseLine('+CSQ: 8,0')).toEqual({
      type: 'signal',
      csq: 8,
      ber: 0,
      strength: 'weak',
    });
    expect(parseLine('+CSQ: 12,0')).toEqual({
      type: 'signal',
      csq: 12,
      ber: 0,
      strength: 'fair',
    });
    expect(parseLine('+CSQ: 99,99')).toEqual({
      type: 'signal',
      csq: 99,
      ber: 99,
      strength: 'unknown',
    });

    expect(parseLine('+CREG: 0,1')).toEqual({
      type: 'network',
      mode: 0,
      status: 1,
      registered: true,
    });
    expect(parseLine('+CREG: 0,5')).toEqual({
      type: 'network',
      mode: 0,
      status: 5,
      registered: true,
    });
    expect(parseLine('+CREG: 0,2')).toEqual({
      type: 'network',
      mode: 0,
      status: 2,
      registered: false,
    });
  });

  it('parses manual test alarm acknowledgements', () => {
    expect(parseLine('[Test alarm ON]')).toEqual({
      type: 'test_alarm',
      active: true,
    });
    expect(parseLine('[Test alarm OFF]')).toEqual({
      type: 'test_alarm',
      active: false,
    });
  });

  it('routes unrecognised printable modem replies to raw_modem', () => {
    expect(parseLine('OK')).toEqual({ type: 'raw_modem', line: 'OK' });
    expect(parseLine('ERROR')).toEqual({ type: 'raw_modem', line: 'ERROR' });
  });

  it('ignores empty lines, out-of-range values, and garbled binary noise', () => {
    expect(parseLine('')).toBeNull();
    expect(parseLine('   \r')).toBeNull();
    expect(parseLine('Baseline = 9999')).toBeNull();
    expect(parseLine('smoke=2048  trigger at 462')).toBeNull();
    expect(parseLine('\u0000\u0007\u001bgarbled\u00ff')).toBeNull();
  });

  it('ignores partial truncated lines rather than misparsing them as readings', () => {
    const partial = parseLine('smoke=340  trigger a');
    expect(partial?.type).not.toBe('reading');
  });
});
