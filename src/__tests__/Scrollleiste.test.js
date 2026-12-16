import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bindScrollleiste } from '../core/components/Scrollleiste.js';

function bereich({ scrollHeight, clientHeight }) {
  const el = document.createElement('div');
  Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => scrollHeight });
  Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => clientHeight });
  el.innerHTML = '<p>Inhalt</p>';
  document.body.appendChild(el);
  return el;
}

const griff = (el) => el.querySelector('.scrollleiste__griff');

beforeEach(() => {
  document.body.innerHTML = '';
  vi.stubGlobal('requestAnimationFrame', (cb) => { cb(); return 1; });
});

describe('Scrollleiste', () => {
  it('legt den Griff an, blendet die native Leiste per Klasse aus und skaliert den Griff', () => {
    const el = bereich({ scrollHeight: 400, clientHeight: 200 });
    bindScrollleiste(el);

    expect(el.classList.contains('scrollleiste')).toBe(true);
    expect(griff(el).hidden).toBe(false);
    expect(griff(el).getAttribute('aria-hidden')).toBe('true');
    expect(griff(el).style.height).toBe('94px');
    expect(griff(el).style.transform).toBe('translateY(6px)');
  });

  it('läuft mit dem Scrollen mit und endet unten mit Abstand', () => {
    const el = bereich({ scrollHeight: 400, clientHeight: 200 });
    bindScrollleiste(el);
    el.scrollTop = 200;
    el.dispatchEvent(new Event('scroll'));
    // scrollTop + Abstand + volle Spur (188 - 94)
    expect(griff(el).style.transform).toBe('translateY(300px)');
  });

  it('versteckt den Griff, wenn nichts zu scrollen ist', () => {
    const el = bereich({ scrollHeight: 200, clientHeight: 200 });
    bindScrollleiste(el);
    expect(griff(el).hidden).toBe(true);
  });

  it('scrollt beim Ziehen am Griff proportional', () => {
    const el = bereich({ scrollHeight: 400, clientHeight: 200 });
    bindScrollleiste(el);
    Object.defineProperty(griff(el), 'offsetHeight', { get: () => 94 });
    const zeiger = (type, clientY) => {
      const e = new MouseEvent(type, { bubbles: true, clientY, button: 0 });
      e.pointerId = 1;
      griff(el).dispatchEvent(e);
    };
    zeiger('pointerdown', 10);
    zeiger('pointermove', 57);
    expect(el.scrollTop).toBe(100);
    zeiger('pointerup', 57);
    zeiger('pointermove', 200);
    expect(el.scrollTop).toBe(100);
  });

  it('destroy entfernt Griff und Klasse', () => {
    const el = bereich({ scrollHeight: 400, clientHeight: 200 });
    bindScrollleiste(el).destroy();
    expect(griff(el)).toBeNull();
    expect(el.classList.contains('scrollleiste')).toBe(false);
  });
});
