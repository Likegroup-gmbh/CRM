import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  acquireKampagneChannel,
  __resetKampagneChannels,
  RECONNECT_BASE_MS,
  RESYNC_JITTER_MS,
  NACHHOLEN_MAX_MS,
  NACHHOLEN_PUFFER_MS
} from '../modules/kampagne/kampagneRealtimeChannel.js';
import { PAUSE_NACH_MS, __resetRealtimePause } from '../core/realtimePause.js';
import { makeSupabase, setVisibility, flush } from './kampagneRealtimeTestKit.js';

const DELTA = {
  kooperation_ids: ['koop1'],
  kooperationen: [{ id: 'koop1', kampagne_id: 'k1' }],
  kooperation_videos: [{ id: 'v1', kooperation_id: 'koop1' }]
};

// Versteckte Tabs halten keine Channels: nach PAUSE_NACH_MS zu, beim Zurueckkehren neu
// verbinden und sofort nachholen (Delta per RPC, sonst kompletter Resync).
describe('kampagneRealtimeChannel Pause im Hintergrund', () => {
  let channels;
  let supabase;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const made = makeSupabase();
    channels = made.channels;
    supabase = made.supabase;
    supabase.rpc = vi.fn(async () => ({ data: DELTA, error: null }));
    window.supabase = supabase;
  });

  afterEach(() => {
    __resetKampagneChannels();
    __resetRealtimePause();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete window.supabase;
    setVisibility('visible');
  });

  function pausieren() {
    setVisibility('hidden');
    vi.advanceTimersByTime(PAUSE_NACH_MS);
  }

  it('baut nach PAUSE_NACH_MS beide Channels ab und plant keinen Reconnect', () => {
    acquireKampagneChannel('k1', { onChange: vi.fn() });
    const [kern, medien] = channels;

    pausieren();
    expect(supabase.removeChannel).toHaveBeenCalledWith(kern);
    expect(supabase.removeChannel).toHaveBeenCalledWith(medien);

    // removeChannel meldet CLOSED: das darf keinen Reconnect ausloesen
    kern.statusCb('CLOSED');
    vi.advanceTimersByTime(RECONNECT_BASE_MS * 10);
    expect(channels).toHaveLength(2);
  });

  it('verbindet beim Zurueckkehren neu und laedt ohne onNachholen sofort komplett', () => {
    const onResync = vi.fn();
    acquireKampagneChannel('k1', { onChange: vi.fn(), onResync });
    pausieren();

    setVisibility('visible');

    expect(channels.map(c => c.name).slice(2)).toEqual(['kampagne-koops-videos-k1', 'kampagne-medien-k1']);
    expect(onResync).toHaveBeenCalledTimes(1);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('holt mit onNachholen nur das Delta seit der Pause (mit Puffer)', async () => {
    const onResync = vi.fn();
    const onNachholen = vi.fn();
    acquireKampagneChannel('k1', { onChange: vi.fn(), onResync, onNachholen });
    setVisibility('hidden');
    vi.advanceTimersByTime(PAUSE_NACH_MS);
    const pausiertSeit = Date.now();
    vi.advanceTimersByTime(60000);

    setVisibility('visible');
    await flush();

    expect(supabase.rpc).toHaveBeenCalledWith('kampagne_aenderungen_seit', {
      p_kampagne_id: 'k1',
      p_seit: new Date(pausiertSeit - NACHHOLEN_PUFFER_MS).toISOString()
    });
    expect(onNachholen).toHaveBeenCalledTimes(1);
    expect(onNachholen.mock.calls[0][0]).toMatchObject({
      kooperation_ids: ['koop1'],
      kooperation_videos: [{ id: 'v1' }],
      kooperation_video_comment: []
    });
    expect(onResync).not.toHaveBeenCalled();
  });

  it('faellt bei RPC-Fehler auf den kompletten Resync zurueck', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    supabase.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } });
    const onResync = vi.fn();
    const onNachholen = vi.fn();
    acquireKampagneChannel('k1', { onChange: vi.fn(), onResync, onNachholen });
    pausieren();

    setVisibility('visible');
    await flush();

    expect(onNachholen).not.toHaveBeenCalled();
    expect(onResync).toHaveBeenCalledTimes(1);
  });

  it('laedt nach langer Pause komplett statt per Delta', async () => {
    const onResync = vi.fn();
    const onNachholen = vi.fn();
    acquireKampagneChannel('k1', { onChange: vi.fn(), onResync, onNachholen });
    pausieren();
    vi.advanceTimersByTime(NACHHOLEN_MAX_MS + 1000);

    setVisibility('visible');
    await flush();

    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(onResync).toHaveBeenCalledTimes(1);
  });

  it('wer sich waehrend der Pause anmeldet, verbindet erst beim Zurueckkehren', async () => {
    acquireKampagneChannel('k1', { onChange: vi.fn() });
    pausieren();

    const onNachholen = vi.fn();
    acquireKampagneChannel('k2', { onChange: vi.fn(), onNachholen });
    expect(channels.some(c => c.name.endsWith('k2'))).toBe(false);

    setVisibility('visible');
    await flush();
    expect(channels.filter(c => c.name.endsWith('k2'))).toHaveLength(2);
    expect(onNachholen).toHaveBeenCalledTimes(1);
  });

  it('verwirft das Delta, wenn der Tab waehrend der RPC wieder versteckt wird, und holt spaeter ab dem frueheren Zeitpunkt nach', async () => {
    let antworten;
    supabase.rpc.mockImplementationOnce(() => new Promise((resolve) => { antworten = resolve; }));
    const onNachholen = vi.fn();
    acquireKampagneChannel('k1', { onChange: vi.fn(), onNachholen });
    pausieren();
    const ersterStart = Date.now();

    setVisibility('visible');
    setVisibility('hidden');
    vi.advanceTimersByTime(PAUSE_NACH_MS);
    antworten({ data: DELTA, error: null });
    await flush();
    expect(onNachholen).not.toHaveBeenCalled();

    setVisibility('visible');
    await flush();
    expect(onNachholen).toHaveBeenCalledTimes(1);
    expect(supabase.rpc.mock.calls[1][1].p_seit).toBe(new Date(ersterStart - NACHHOLEN_PUFFER_MS).toISOString());
  });

  it('verwirft einen geplanten Fehler-Resync beim Pausieren', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onResync = vi.fn();
    acquireKampagneChannel('k1', { onChange: vi.fn(), onResync });
    setVisibility('hidden');
    // Aussetzer kurz vor der Pause: der gestreute Resync steht noch aus, wenn die Pause greift
    vi.advanceTimersByTime(PAUSE_NACH_MS - RECONNECT_BASE_MS - 1000);
    channels[0].statusCb('CHANNEL_ERROR', new Error('x'));
    vi.advanceTimersByTime(RECONNECT_BASE_MS);
    channels[2].statusCb('SUBSCRIBED');
    vi.advanceTimersByTime(1000);
    expect(supabase.removeChannel).toHaveBeenCalledWith(channels[2]);

    vi.advanceTimersByTime(RESYNC_JITTER_MS);
    expect(onResync).not.toHaveBeenCalled();
  });
});
