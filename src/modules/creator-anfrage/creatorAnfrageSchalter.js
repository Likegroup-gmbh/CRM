// Die drei Umschalter im Drawer der Creator-Anfrage (Modus, Empfängertyp, Filter) auf Basis
// des core SegmentSwitch. Gleiche Optionen: nur Label und Auswahl nachziehen, damit der
// Thumb gleitet statt springt. Andere Optionen: neu rendern, Thumb ohne Animation setzen.

import { moveSegmentThumb, renderSegmentSwitch, setSegmentValue } from '../../core/components/SegmentSwitch.js';

export const MODUS_ATTR = 'data-anfrage-modus';
export const TYP_ATTR = 'data-anfrage-typ';
export const ALLE_ATTRS = [MODUS_ATTR, TYP_ATTR];

/**
 * @param {HTMLElement} host
 * @param {{ id: string, attr: string, options: Array<{ value: string, label: string }>, value: string }} cfg
 */
export function paintSchalter(host, { id, attr, options, value }) {
  if (!host) return;
  const opts = [...host.querySelectorAll(`[${attr}-opt]`)];
  if (opts.map((o) => o.dataset.value).join() !== options.map((o) => o.value).join()) {
    host.innerHTML = renderSegmentSwitch({ id, options, value, attr });
    return moveSegmentThumb(host.querySelector(`[${attr}]`), { animate: false });
  }
  opts.forEach((opt, i) => { opt.textContent = options[i].label; });
  const gruppe = host.querySelector(`[${attr}]`);
  setSegmentValue(gruppe, value, { attr });
  moveSegmentThumb(gruppe);
}
