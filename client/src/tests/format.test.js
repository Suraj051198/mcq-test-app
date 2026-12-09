import { describe, expect, it } from 'vitest';
import { formatClock, formatDateTime, formatDuration, percent } from '../lib/format';

describe('formatClock (timer display)', () => {
  it('formats minutes and seconds with leading zeros', () => {
    expect(formatClock(600000)).toBe('10:00');
    expect(formatClock(125000)).toBe('02:05');
    expect(formatClock(9000)).toBe('00:09');
  });

  it('rounds partial seconds up, so 00:00 only shows when time is really up', () => {
    expect(formatClock(59001)).toBe('01:00');
    expect(formatClock(1)).toBe('00:01');
    expect(formatClock(0)).toBe('00:00');
  });

  it('never shows negative time', () => {
    expect(formatClock(-5000)).toBe('00:00');
  });
});

describe('formatDuration', () => {
  it('shows minutes and seconds, or only seconds under a minute', () => {
    expect(formatDuration(125000)).toBe('2m 5s');
    expect(formatDuration(600000)).toBe('10m 0s');
    expect(formatDuration(42000)).toBe('42s');
  });
});

describe('percent', () => {
  it('rounds to a whole number', () => {
    expect(percent(7, 10)).toBe(70);
    expect(percent(1, 3)).toBe(33);
    expect(percent(10, 10)).toBe(100);
  });

  it('is 0 when there are no questions (no division by zero)', () => {
    expect(percent(0, 0)).toBe(0);
  });
});

describe('formatDateTime', () => {
  it('returns a readable date', () => {
    expect(formatDateTime('2026-12-10T10:30:00Z')).toMatch(/2026/);
  });
});
