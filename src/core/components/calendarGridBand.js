// calendarGridBand.js
// Layout "band" am CalendarGrid (Paper "12 · Videos · Kalender · V7"): ein Kopfband mit Heute, Zurück,
// Weiter und Titel links und dem Umschalter Woche | Monat rechts. Die Wochentage stehen klein über den
// Tageszahlen der ersten Woche (in der Woche über jeder Spalte) statt in einer eigenen Zeile.
// Die Karten liefert der Aufrufer (`renderEvent`), je Monatstag höchstens `dayLimit`, darüber "+N weitere".
// Das Band wird einmal gebaut und bleibt stehen (der Thumb gleitet), neu gerendert wird nur der Körper.

import { icon } from '../icons/IconSystem.js';
import { escapeHtml as esc } from '../format.js';
import { moveSegmentThumb, renderSegmentSwitch, setSegmentValue } from './SegmentSwitch.js';
import { WEEKDAY_LABELS, buildMonth, buildWeek, formatMonthTitle, formatWeekTitle } from '../calendarDates.js';

export const VIEW_SEG_ATTR = 'data-cal-view-seg';

const VIEW_OPTIONS = [{ value: 'week', label: 'Woche' }, { value: 'month', label: 'Monat' }];

export function installCalendarBand(proto) {
  Object.assign(proto, {
    _bandMount() {
      this.container.classList.add('calendar-main--band');
      this.container.innerHTML = `
        <div class="cal-band">
          <div class="cal-band__nav">
            <button type="button" class="mdc-btn mdc-btn--secondary cal-band__heute" data-cal-nav="today">Heute</button>
            <button type="button" class="cal-band__pfeil" data-cal-nav="prev" aria-label="Zurück">${icon('chevron-left')}</button>
            <button type="button" class="cal-band__pfeil" data-cal-nav="next" aria-label="Weiter">${icon('chevron-right')}</button>
            <h2 class="cal-band__titel" data-cal-titel></h2>
          </div>
          <div class="cal-band__rechts">
            ${this.opts.headerExtraEl ? '<div class="calendar-header-extra" data-cal-extra></div>' : ''}
            ${renderSegmentSwitch({ id: 'zeitraum', options: VIEW_OPTIONS, value: this.view, attr: VIEW_SEG_ATTR })}
          </div>
        </div>
        <div class="cal-band__body" data-cal-body></div>`;
      if (this.opts.headerExtraEl) this.container.querySelector('[data-cal-extra]').appendChild(this.opts.headerExtraEl);
      this._bandBody = this.container.querySelector('[data-cal-body]');
    },

    _bandRender(events, today) {
      if (!this._bandBody?.isConnected) {
        this._bandMount();
        this.syncViewThumb();
      }
      const week = this.view === 'week';
      this.container.querySelector('[data-cal-titel]').textContent = week ? formatWeekTitle(this.anchor) : formatMonthTitle(this.anchor);
      this._bandBody.innerHTML = week
        ? this._bandWeekHtml(buildWeek(this.anchor, events, today))
        : this._bandMonthHtml(buildMonth(this.anchor, events, today));
    },

    /** Thumb an Woche bzw. Monat setzen. Nach dem Einblenden aufrufen: im verborgenen Zustand fehlt das Layout. */
    syncViewThumb({ animate = false } = {}) {
      const group = this.container?.querySelector(`[${VIEW_SEG_ATTR}]`);
      if (!group) return;
      const changed = setSegmentValue(group, this.view, { attr: VIEW_SEG_ATTR });
      moveSegmentThumb(group, { animate: animate && changed });
    },

    _bandMonthHtml(weeks) {
      return `
        <div class="cal-band-month">
          ${weeks.map((week, wi) => `
            <div class="cal-band-week">
              ${week.map((day, di) => this._bandDayHtml(day, wi === 0 ? WEEKDAY_LABELS[di] : '', this.opts.dayLimit)).join('')}
            </div>`).join('')}
        </div>`;
    },

    _bandWeekHtml(days) {
      return `
        <div class="cal-band-week cal-band-week--woche">
          ${days.map((day, di) => this._bandDayHtml(day, WEEKDAY_LABELS[di], null)).join('')}
        </div>`;
    },

    _bandDayHtml(day, weekday, limit) {
      const classes = ['cal-band-day'];
      if (day.isToday) classes.push('cal-band-day--today');
      if (!day.isCurrentMonth) classes.push('cal-band-day--other');
      const shown = limit ? day.events.slice(0, limit) : day.events;
      const more = day.events.length - shown.length;
      if (more) this._dayEvents.set(day.iso, day.events);
      // Füll-Tage zeigen nichts, ein Drop dort würde die Karte aus dem Bild schieben
      const drop = day.isCurrentMonth ? ` data-cal-drop="${day.iso}"` : '';
      return `
        <div class="${classes.join(' ')}"${drop}>
          <div class="cal-band-day__kopf">
            ${weekday ? `<span class="cal-band-day__wochentag">${weekday}</span>` : ''}
            <span class="cal-band-day__num">${day.date.getDate()}</span>
          </div>
          ${shown.map(ev => this._bandEventHtml(ev)).join('')}
          ${more ? `<button type="button" class="cal-band-day__mehr" data-cal-more="${day.iso}">+${more} weitere</button>` : ''}
        </div>`;
    },

    _bandEventHtml(ev) {
      const inner = this.opts.renderEvent ? this.opts.renderEvent(ev) : esc(ev.title);
      return `<div class="cal-band-event${this._staticClass(ev)}" ${this._eventAttrs(ev)}>${inner}</div>`;
    }
  });
}
