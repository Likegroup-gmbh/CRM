// CastingAddLeiste.test.js
// „Creator hinzufügen“ im Flow: Leiste unten offen und Button deaktiviert, X schließt die Leiste,
// der Button holt sie zurück. Auf der eigenen Casting-Seite gibt es weder Button noch X.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SelectionBar } from '../core/list/SelectionBar.js';
import { CreatorAuswahlDetail } from '../modules/creator-auswahl/CreatorAuswahlDetail.js';
import { renderCastingActions, renderCastingViewTools } from '../modules/creator-auswahl/castingTableRender.js';
import { addLeisteOffen, ADD_LEISTE_BUTTON_ID } from '../modules/creator-auswahl/castingAddLeiste.js';
import { renderViewGeruest, renderChromeGeruest } from '../modules/kampagne/workflowChromeGeruest.js';

const STORAGE_KEY = 'casting-add-leiste-geschlossen';
const flow = { canCreate: true, canEdit: true, imFlow: true, liste: {} };

const parse = (html) => {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host;
};
const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();

// Node stellt ohne --localstorage-file kein funktionierendes localStorage bereit
beforeEach(() => {
  const werte = new Map();
  vi.stubGlobal('localStorage', {
    getItem: k => (werte.has(k) ? werte.get(k) : null),
    setItem: (k, v) => werte.set(k, String(v)),
    removeItem: k => werte.delete(k)
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('Button „Creator hinzufügen“ in der Werkzeugleiste', () => {
  it('steht im Flow als Main mit Plus nach Creator anschreiben und ist bei offener Leiste deaktiviert', () => {
    const knoepfe = [...parse(renderCastingActions(flow)).querySelectorAll('button')];
    const hinzufuegen = knoepfe.find(b => text(b) === 'Creator hinzufügen');

    expect(knoepfe.map(text)).toEqual(['Creator anschreiben', 'Creator hinzufügen']);
    expect(hinzufuegen.id).toBe(ADD_LEISTE_BUTTON_ID);
    expect(hinzufuegen.className).toBe('mdc-btn mdc-btn--disabled');
    expect(hinzufuegen.querySelector('use').getAttribute('href')).toBe('#crm-icon-hinzufuegen');
    expect(hinzufuegen.disabled).toBe(true);
    expect(hinzufuegen.getAttribute('aria-disabled')).toBe('true');
  });

  it('ist aktiv und schwarz, wenn die Leiste geschlossen ist', () => {
    const hinzufuegen = parse(renderCastingActions({ ...flow, addLeisteOffen: false })).querySelector(`#${ADD_LEISTE_BUTTON_ID}`);
    expect(hinzufuegen.className).toBe('mdc-btn');
    expect(hinzufuegen.disabled).toBe(false);
    expect(hinzufuegen.hasAttribute('aria-disabled')).toBe(false);
  });

  it('fehlt auf der eigenen Seite und ohne Rechte', () => {
    const ohne = (ctx) => parse(renderCastingActions(ctx)).querySelector(`#${ADD_LEISTE_BUTTON_ID}`);
    expect(ohne({ canCreate: true, canEdit: true })).toBeNull();
    expect(ohne({ ...flow, canCreate: false })).toBeNull();
    expect(ohne({ ...flow, canEdit: false })).toBeNull();
  });

  it('steht auch im Gerüst, das vor dem Laden gezeigt wird', () => {
    window.permissionSystem = { can: () => true };
    try {
      const geruest = parse(renderChromeGeruest('casting', {}));
      expect(geruest.querySelector('[inert] .mdc-btn:not(.mdc-btn--ghost)')?.disabled).toBe(true);
      expect(text(geruest.querySelector('[inert]'))).toContain('Creator hinzufügen');
      expect(renderViewGeruest('casting', {})).not.toContain('Creator hinzufügen');
    } finally {
      delete window.permissionSystem;
    }
  });

  it('merkt die geschlossene Leiste im Browser', () => {
    expect(addLeisteOffen()).toBe(true);
    localStorage.setItem(STORAGE_KEY, 'true');
    expect(addLeisteOffen()).toBe(false);
  });
});

describe('SelectionBar: Ruhe-Zustand mit X', () => {
  let bar;
  afterEach(() => {
    bar?.destroy();
    document.body.innerHTML = '';
    document.body.classList.remove('has-selection-bar');
  });

  const mount = (extra = {}) => {
    bar = new SelectionBar({ id: 'bar-test', countLabel: 'Creator ausgewählt', ...extra });
    return bar.mount('<button data-selection-action="go">Los</button>', { idleHtml: '<span>ruhend</span>' });
  };

  it('trägt das X nur mit onIdleClose und nur im Ruhe-Zustand sichtbar', () => {
    expect(mount().querySelector('[data-selection-idle-close]')).toBeNull();
    bar.destroy();

    const el = mount({ onIdleClose: vi.fn() });
    expect(el.querySelector('[data-selection-idle-close]')).not.toBeNull();
    expect(el.classList.contains('is-idle')).toBe(true);
    bar.update(2);
    expect(el.classList.contains('is-idle')).toBe(false);
  });

  it('meldet den Klick auf das X', () => {
    const onIdleClose = vi.fn();
    const el = mount({ onIdleClose });
    el.querySelector('[data-selection-idle-close]').click();
    expect(onIdleClose).toHaveBeenCalledTimes(1);
  });

  it('bleibt mit setIdleOpen(false) weg, bis eine Auswahl da ist, und kommt danach zurück', () => {
    const el = mount({ onIdleClose: vi.fn() });
    bar.update(0);

    bar.setIdleOpen(false);
    expect(el.style.display).toBe('none');
    expect(document.body.classList.contains('has-selection-bar')).toBe(false);

    bar.update(3);
    expect(el.style.display).toBe('flex');
    expect(el.classList.contains('is-idle')).toBe(false);
    expect(el.querySelector('.bulk-count').textContent).toBe('3 Creator ausgewählt');

    bar.update(0);
    expect(el.style.display).toBe('none');

    bar.setIdleOpen(true);
    expect(el.style.display).toBe('flex');
    expect(el.classList.contains('is-idle')).toBe(true);
  });

  it('behält den geschlossenen Zustand bei einem erneuten mount', () => {
    mount({ onIdleClose: vi.fn() });
    bar.setIdleOpen(false);
    const neu = bar.mount('', { idleHtml: '<span>ruhend</span>' });
    expect(neu.style.display).toBe('none');
  });
});

describe('Casting-Detail: Leiste schließen und wieder öffnen', () => {
  let detail;
  const leiste = () => document.getElementById('sourcing-bulk-bar');
  const button = () => document.getElementById(ADD_LEISTE_BUTTON_ID);

  function baue({ imFlow }) {
    document.body.innerHTML = '<div id="root"></div><div id="tools"></div><div id="view"></div><div id="menu"></div>';
    window.permissionSystem = { can: () => true };
    window.toastSystem = { show: vi.fn() };
    detail = new CreatorAuswahlDetail();
    detail.root = document.getElementById('root');
    detail.liste = { plattformen: 'instagram' };
    detail.items = [];
    if (imFlow) {
      detail.embedded = true;
      detail.chromeRoot = document.getElementById('tools');
      detail.viewRoot = document.getElementById('view');
      detail.menuRoot = document.getElementById('menu');
      detail.chromeRoot.innerHTML = renderCastingActions(detail.getRenderContext());
      detail.viewRoot.innerHTML = renderCastingViewTools(detail.getRenderContext());
    }
    detail.renderBulkBar();
  }

  afterEach(() => {
    detail.selectionBar?.destroy();
    document.body.innerHTML = '';
    document.body.classList.remove('has-selection-bar');
    delete window.permissionSystem;
    delete window.toastSystem;
  });

  it('startet mit offener Leiste und deaktiviertem Button', () => {
    baue({ imFlow: true });
    expect(leiste().style.display).toBe('flex');
    expect(leiste().querySelector('[data-selection-idle-close]')).not.toBeNull();
    expect(button().disabled).toBe(true);
  });

  it('schließt mit dem X, aktiviert den Button und öffnet beim Klick wieder', () => {
    baue({ imFlow: true });

    leiste().querySelector('[data-selection-idle-close]').click();
    expect(leiste().style.display).toBe('none');
    expect(button().disabled).toBe(false);
    expect(button().className).toBe('mdc-btn');
    expect(button().hasAttribute('title')).toBe(false);
    expect(document.activeElement).toBe(button());
    expect(addLeisteOffen()).toBe(false);

    detail.oeffneAddLeiste();
    expect(leiste().style.display).toBe('flex');
    expect(button().disabled).toBe(true);
    expect(button().className).toBe('mdc-btn mdc-btn--disabled');
    expect(document.activeElement).toBe(document.getElementById('quick-add-link'));
    expect(addLeisteOffen()).toBe(true);
  });

  it('öffnet die Leiste per Klick auf den Button (über bindEvents verdrahtet)', () => {
    baue({ imFlow: true });
    detail.bindEvents();
    detail.schliesseAddLeiste();

    button().click();
    expect(leiste().style.display).toBe('flex');
    expect(button().disabled).toBe(true);

    detail.destroy();
  });

  it('baut die Leiste nach dem Schließen auch beim erneuten Rendern zu', () => {
    baue({ imFlow: true });
    detail.schliesseAddLeiste();

    detail.renderBulkBar();
    expect(leiste().style.display).toBe('none');
  });

  it('zeigt nach dem Schließen bei einer Auswahl wieder Zähler und Aktionen', () => {
    baue({ imFlow: true });
    detail.schliesseAddLeiste();

    detail.selectedItems.add('i1');
    detail.updateBulkBar();
    expect(leiste().style.display).toBe('flex');
    expect(leiste().querySelector('.bulk-count').textContent).toBe('1 Creator ausgewählt');

    detail.selectedItems.clear();
    detail.updateBulkBar();
    expect(leiste().style.display).toBe('none');
  });

  it('geht beim nächsten Öffnen der Seite mit der gemerkten Einstellung los', () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    baue({ imFlow: true });
    expect(leiste().style.display).toBe('none');
    expect(button().disabled).toBe(false);
  });

  it('bleibt auf der eigenen Seite immer offen und ohne X', () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    baue({ imFlow: false });
    expect(leiste().style.display).toBe('flex');
    expect(leiste().querySelector('[data-selection-idle-close]')).toBeNull();
  });
});
