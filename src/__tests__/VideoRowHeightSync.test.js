import { describe, it, expect, beforeEach, vi } from 'vitest';
import { VideoRowHeightSync } from '../modules/kampagne/VideoRowHeightSync.js';

// jsdom hat kein echtes Layout -> Hoehe/Sichtbarkeit pro Element stubben.
function makeWrapper(videoId, height, { visible = true } = {}) {
  const el = document.createElement('div');
  el.className = 'video-field-wrapper';
  el.dataset.videoId = videoId;
  el.getBoundingClientRect = () => ({ height, width: 100, top: 0, left: 0, right: 100, bottom: height });
  Object.defineProperty(el, 'offsetParent', { configurable: true, get: () => (visible ? el.parentNode : null) });
  return el;
}

function makeContainer(rows) {
  const container = document.createElement('div');
  rows.forEach(wrappers => {
    const row = document.createElement('div');
    row.className = 'kooperation-row';
    wrappers.forEach(w => row.appendChild(w));
    container.appendChild(row);
  });
  return container;
}

describe('VideoRowHeightSync – Hoehenangleich pro data-video-id', () => {
  let container;

  beforeEach(() => {
    container = null;
  });

  it('setzt min-height aller Wrapper einer Video-Gruppe auf die Gruppen-Maxhoehe', () => {
    // Spalte 1: v1=20, v2=20 | Spalte 2 (Feedback): v1=100, v2=30
    const c1v1 = makeWrapper('v1', 20);
    const c1v2 = makeWrapper('v2', 20);
    const c2v1 = makeWrapper('v1', 100);
    const c2v2 = makeWrapper('v2', 30);
    container = makeContainer([[c1v1, c1v2, c2v1, c2v2]]);

    new VideoRowHeightSync(container).sync();

    expect(c1v1.style.minHeight).toBe('100px');
    expect(c2v1.style.minHeight).toBe('100px');
    expect(c1v1.style.flexBasis).toBe('100px');
    expect(c2v1.style.flexBasis).toBe('100px');
    expect(c1v2.style.minHeight).toBe('30px');
    expect(c2v2.style.minHeight).toBe('30px');
    expect(c1v2.style.flexBasis).toBe('30px');
  });

  it('ignoriert versteckte Wrapper (display:none -> offsetParent null)', () => {
    const visible = makeWrapper('v1', 40);
    const hidden = makeWrapper('v1', 999, { visible: false });
    container = makeContainer([[visible, hidden]]);

    new VideoRowHeightSync(container).sync();

    expect(visible.style.minHeight).toBe('40px');
    expect(hidden.style.minHeight).toBe('');
  });

  it('haelt Zeilen unabhaengig (keine Vermischung ueber Kooperationen hinweg)', () => {
    const r1 = makeWrapper('v1', 50);
    const r2 = makeWrapper('v1', 80);
    container = makeContainer([[r1], [r2]]);

    new VideoRowHeightSync(container).sync();

    expect(r1.style.minHeight).toBe('50px');
    expect(r2.style.minHeight).toBe('80px');
  });

  it('rundet Hoehen auf (Math.ceil) gegen Sub-Pixel-Luecken', () => {
    const a = makeWrapper('v1', 60.3);
    const b = makeWrapper('v1', 12);
    container = makeContainer([[a, b]]);

    new VideoRowHeightSync(container).sync();

    expect(a.style.minHeight).toBe('61px');
    expect(b.style.minHeight).toBe('61px');
  });

  it('misst die Wrapper ohne Auffuellen, nicht in der gestreckten Hoehe', () => {
    // Gestreckt (flex-grow bis zur Zellenhoehe) 90px, eigener Inhalt 30px
    const w = makeWrapper('v1', 0);
    w.getBoundingClientRect = () => {
      const messung = w.closest('.kooperation-row').classList.contains('is-hoehen-messung');
      const height = messung ? 30 : 90;
      return { height, width: 100, top: 0, left: 0, right: 100, bottom: height };
    };
    container = makeContainer([[w]]);

    new VideoRowHeightSync(container).sync();

    expect(w.style.minHeight).toBe('30px');
    expect(w.style.flexBasis).toBe('30px');
    expect(container.querySelector('.is-hoehen-messung')).toBeNull();
  });

  it('sync ohne Zeilen wirft nicht', () => {
    container = makeContainer([]);
    expect(() => new VideoRowHeightSync(container).sync()).not.toThrow();
  });

  it('schedule(scope) fasst nur die Zielzeile an, Nachbarzeile behaelt min-height', () => {
    let flushRaf;
    vi.stubGlobal('requestAnimationFrame', (cb) => { flushRaf = cb; return 1; });

    // Zeile 1: v1=50 | Zeile 2: v1=80 (Nachbar, bereits vermessen)
    const r1 = makeWrapper('v1', 50);
    const r2 = makeWrapper('v1', 80);
    r2.style.minHeight = '80px';
    r2.style.flexBasis = '80px';
    container = makeContainer([[r1], [r2]]);

    const sync = new VideoRowHeightSync(container);
    const row1 = container.children[0];
    sync.schedule(row1);
    flushRaf();

    expect(r1.style.minHeight).toBe('50px');
    expect(r1.style.flexBasis).toBe('50px');
    // Nachbarzeile wurde nicht zurueckgesetzt/neu geschrieben
    expect(r2.style.minHeight).toBe('80px');
    expect(r2.style.flexBasis).toBe('80px');

    vi.unstubAllGlobals();
  });

  it('schedule() ohne Scope bleibt global und schlaegt scoped pending', () => {
    let flushRaf;
    vi.stubGlobal('requestAnimationFrame', (cb) => { flushRaf = cb; return 1; });

    const r1 = makeWrapper('v1', 50);
    const r2 = makeWrapper('v1', 80);
    container = makeContainer([[r1], [r2]]);

    const sync = new VideoRowHeightSync(container);
    sync.schedule(container.children[0]);
    sync.schedule(); // global gewinnt
    flushRaf();

    expect(r1.style.minHeight).toBe('50px');
    expect(r2.style.minHeight).toBe('80px');

    vi.unstubAllGlobals();
  });

  it('ResizeObserver ohne Breitenaenderung loest keinen Sync aus', () => {
    let roCallback = null;
    vi.stubGlobal('ResizeObserver', class {
      constructor(cb) { roCallback = cb; }
      observe() {}
      disconnect() {}
    });
    vi.stubGlobal('requestAnimationFrame', (cb) => { cb(); return 1; });

    const w = makeWrapper('v1', 50);
    container = makeContainer([[w]]);
    container.getBoundingClientRect = () => ({ width: 500, height: 100 });

    const sync = new VideoRowHeightSync(container);
    const spy = vi.spyOn(sync, 'sync');
    sync.observe();

    roCallback(); // gleiche Breite -> kein Sync
    expect(spy).not.toHaveBeenCalled();

    container.getBoundingClientRect = () => ({ width: 700, height: 100 });
    roCallback(); // Breite geaendert -> globaler Sync
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(); // ohne Scope

    sync.disconnect();
    vi.unstubAllGlobals();
  });
});
