import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { beiPause, realtimePausiert, PAUSE_NACH_MS, __resetRealtimePause } from '../core/realtimePause.js';
import { setVisibility } from './kampagneRealtimeTestKit.js';

describe('realtimePause', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    __resetRealtimePause();
    vi.useRealTimers();
    vi.restoreAllMocks();
    setVisibility('visible');
  });

  it('pausiert erst nach PAUSE_NACH_MS im Hintergrund', () => {
    const pausieren = vi.fn();
    beiPause({ pausieren, fortsetzen: vi.fn() });

    setVisibility('hidden');
    vi.advanceTimersByTime(PAUSE_NACH_MS - 1);
    expect(pausieren).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(pausieren).toHaveBeenCalledTimes(1);
    expect(realtimePausiert()).toBe(true);
  });

  it('kurzer Hintergrund: weder Pause noch Fortsetzen', () => {
    const pausieren = vi.fn();
    const fortsetzen = vi.fn();
    beiPause({ pausieren, fortsetzen });

    setVisibility('hidden');
    vi.advanceTimersByTime(PAUSE_NACH_MS - 1);
    setVisibility('visible');
    vi.advanceTimersByTime(PAUSE_NACH_MS * 2);

    expect(pausieren).not.toHaveBeenCalled();
    expect(fortsetzen).not.toHaveBeenCalled();
  });

  it('setzt mit dem Pausenbeginn fort', () => {
    const fortsetzen = vi.fn();
    beiPause({ pausieren: vi.fn(), fortsetzen });
    setVisibility('hidden');
    vi.advanceTimersByTime(PAUSE_NACH_MS);
    const pausiertSeit = Date.now();
    vi.advanceTimersByTime(5000);

    setVisibility('visible');

    expect(fortsetzen).toHaveBeenCalledWith({ pausiertSeit });
    expect(realtimePausiert()).toBe(false);
  });

  it('wer sich in der Pause anmeldet, bekommt nur das Fortsetzen', () => {
    beiPause({ pausieren: vi.fn(), fortsetzen: vi.fn() });
    setVisibility('hidden');
    vi.advanceTimersByTime(PAUSE_NACH_MS);

    const pausieren = vi.fn();
    const fortsetzen = vi.fn();
    beiPause({ pausieren, fortsetzen });
    setVisibility('visible');

    expect(pausieren).not.toHaveBeenCalled();
    expect(fortsetzen).toHaveBeenCalledTimes(1);
  });

  it('nach dem Abmelden kommt nichts mehr', () => {
    const pausieren = vi.fn();
    const abmelden = beiPause({ pausieren, fortsetzen: vi.fn() });
    abmelden();

    setVisibility('hidden');
    vi.advanceTimersByTime(PAUSE_NACH_MS);
    expect(pausieren).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ein fehlerhafter Teilnehmer haelt die anderen nicht auf', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const pausieren = vi.fn();
    beiPause({ pausieren: () => { throw new Error('x'); }, fortsetzen: vi.fn() });
    beiPause({ pausieren, fortsetzen: vi.fn() });

    setVisibility('hidden');
    vi.advanceTimersByTime(PAUSE_NACH_MS);

    expect(pausieren).toHaveBeenCalledTimes(1);
  });

  it('startet die Pause auch, wenn die Anmeldung schon im Hintergrund passiert', () => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    const pausieren = vi.fn();
    beiPause({ pausieren, fortsetzen: vi.fn() });

    vi.advanceTimersByTime(PAUSE_NACH_MS);
    expect(pausieren).toHaveBeenCalledTimes(1);
  });
});
