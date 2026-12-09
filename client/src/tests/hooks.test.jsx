import { act, render, renderHook, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RichText } from '../components/ui';
import { useCountdown, useSlowHint } from '../lib/hooks';

const NOW = new Date('2026-12-10T10:00:00.000Z');
const TEN_MIN_LATER = '2026-12-10T10:10:00.000Z';

describe('useCountdown (timer)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
  });

  it('counts down to expiresAt', () => {
    const { result } = renderHook(() => useCountdown(TEN_MIN_LATER, 0));
    expect(result.current).toBe(600000);
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current).toBe(595000);
  });

  it('stops at zero', () => {
    const { result } = renderHook(() => useCountdown(TEN_MIN_LATER, 0));
    act(() => vi.advanceTimersByTime(11 * 60 * 1000));
    expect(result.current).toBe(0);
  });

  it("uses the server's clock, not the device clock", () => {
    // Server is 1 minute ahead of this device -> 1 minute less remaining
    const { result } = renderHook(() => useCountdown(TEN_MIN_LATER, 60000));
    expect(result.current).toBe(540000);
  });

  it('returns null when there is no expiry yet', () => {
    const { result } = renderHook(() => useCountdown(undefined, 0));
    expect(result.current).toBeNull();
  });
});

describe('useSlowHint', () => {
  it('turns on only after the delay, and resets when loading stops', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ active }) => useSlowHint(active, 3000), {
      initialProps: { active: true },
    });
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current).toBe(true);
    rerender({ active: false });
    expect(result.current).toBe(false);
  });
});

describe('RichText', () => {
  it('renders `backticks` as code', () => {
    const { container } = render(<RichText text="What does `typeof null` return?" />);
    expect(container.querySelector('code')).toHaveTextContent('typeof null');
    expect(container).toHaveTextContent('What does typeof null return?');
  });

  it('shows unbalanced backticks as plain text', () => {
    const { container } = render(<RichText text="Use the ` key" />);
    expect(container.querySelector('code')).toBeNull();
    expect(screen.getByText('Use the ` key')).toBeInTheDocument();
  });
});
