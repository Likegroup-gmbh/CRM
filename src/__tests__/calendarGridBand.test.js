import { describe, it, expect, vi, afterEach } from 'vitest';
import { CalendarGrid } from '../core/components/CalendarGrid.js';

vi.mock('../core/icons/IconSystem.js', () => ({ icon: () => '<svg></svg>' }));

const EVENTS = [
  { id: 'a', date: '2026-11-05', title: 'Lea', draggable: true },
  { id: 'b', date: '2026-11-05', title: 'Max' },
  { id: 'c', date: '2026-11-05', title: 'Zoe' },
  { id: 'd', date: '2026-11-12', title: 'Anna <b>' }
];

function mount(opts = {}) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const grid = new CalendarGrid(el, {
    layout: 'band',
    view: 'month',
    anchor: '2026-11-18',
    getEvents: () => EVENTS,
    dayLimit: 2,
    ...opts
  });
  grid.render();
  return { el, grid };
}

afterEach(() => { document.body.innerHTML = ''; });

describe('CalendarGrid, Layout band', () => {
  it('baut Kopfband und Monat, Wochentage nur in der ersten Woche', () => {
    const { el } = mount();
    expect(el.classList.contains('calendar-main--band')).toBe(true);
    expect(el.querySelector('[data-cal-titel]').textContent).toBe('November 2026');
    const wochen = el.querySelectorAll('.cal-band-week');
    expect(wochen[0].querySelectorAll('.cal-band-day__wochentag')).toHaveLength(7);
    expect(wochen[1].querySelector('.cal-band-day__wochentag')).toBeNull();
  });

  it('Füll-Tage nehmen kein Drop an', () => {
    const { el } = mount();
    const andere = el.querySelectorAll('.cal-band-day--other');
    expect(andere.length).toBeGreaterThan(0);
    andere.forEach(d => expect(d.hasAttribute('data-cal-drop')).toBe(false));
  });

  it('rendert Karten über renderEvent, ohne renderEvent escaped', () => {
    const { el } = mount();
    expect(el.querySelector('[data-cal-drop="2026-11-12"]').innerHTML).toContain('Anna &lt;b&gt;');
    document.body.innerHTML = '';
    const { el: el2 } = mount({ renderEvent: ev => `<i class="karte">${ev.id}</i>` });
    expect(el2.querySelector('[data-cal-event="d"] .karte').textContent).toBe('d');
  });

  it('begrenzt Karten je Tag und meldet „+N weitere“ an onMore', () => {
    const onMore = vi.fn();
    const { el } = mount({ onMore });
    const tag = el.querySelector('[data-cal-drop="2026-11-05"]');
    expect(tag.querySelectorAll('[data-cal-event]')).toHaveLength(2);
    const mehr = tag.querySelector('[data-cal-more]');
    expect(mehr.textContent).toBe('+1 weitere');
    mehr.click();
    expect(onMore).toHaveBeenCalledTimes(1);
    const { iso, events, anchorEl } = onMore.mock.calls[0][0];
    expect(iso).toBe('2026-11-05');
    expect(events.map(e => e.id)).toEqual(['a', 'b', 'c']);
    expect(anchorEl).toBe(mehr);
  });

  it('ohne dayLimit zeigt der Tag alle Karten', () => {
    const { el } = mount({ dayLimit: null });
    expect(el.querySelectorAll('[data-cal-drop="2026-11-05"] [data-cal-event]')).toHaveLength(3);
    expect(el.querySelector('[data-cal-more]')).toBeNull();
  });

  it('der Umschalter wechselt auf Woche, das Band bleibt stehen', () => {
    const onStateChange = vi.fn();
    const { el, grid } = mount({ onStateChange });
    const band = el.querySelector('.cal-band');
    el.querySelector('[data-cal-view-seg-opt][data-value="week"]').click();
    expect(grid.view).toBe('week');
    expect(el.querySelector('.cal-band')).toBe(band);
    expect(el.querySelector('.cal-band-week--woche').querySelectorAll('.cal-band-day')).toHaveLength(7);
    expect(onStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ view: 'week' }));
  });

  it('blättert per Pfeil und setzt den Titel neu', () => {
    const { el } = mount();
    el.querySelector('[data-cal-nav="next"]').click();
    expect(el.querySelector('[data-cal-titel]').textContent).toBe('Dezember 2026');
  });
});
