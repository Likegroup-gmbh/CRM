import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearTabChrome,
  einfrieren,
  geruestHtml,
  renderViewGeruest,
  restoreTabGeruest
} from '../modules/kampagne/workflowChromeGeruest.js';
import { renderListeSlots, restoreListeGeruest } from '../modules/kampagne/workflowListeGeruest.js';
import { renderProduktionHeaderActions } from '../modules/kampagne/kampagneHeaderActions.js';

function parse(html) {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host;
}

function slot(html, id) {
  return parse(html).querySelector(`#${id}`);
}

function labels(el) {
  return [...el.querySelectorAll('button')].map(b => b.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

function alleRechte(an) {
  window.isAdmin = () => an;
  window.isInternal = () => an;
  window.canEdit = () => an;
  window.canCreate = () => an;
  window.canFeature = () => an;
  window.permissionSystem = { can: () => an };
  window.currentUser = { permissions: {} };
}

describe('geruestHtml und einfrieren', () => {
  it('macht Markup inert und entfernt alle IDs', () => {
    const html = geruestHtml('<button id="btn-a" class="mdc-btn">A</button><div id="x"><span id="y"></span></div>');
    const wrapper = parse(html).firstElementChild;

    expect(wrapper.classList.contains('kampagne-tab-geruest')).toBe(true);
    expect(wrapper.hasAttribute('inert')).toBe(true);
    expect(wrapper.querySelectorAll('[id]')).toHaveLength(0);
    expect(wrapper.querySelector('button.mdc-btn').textContent).toBe('A');
  });

  it('bleibt ohne Inhalt leer, damit :empty den Slot ausblendet', () => {
    expect(geruestHtml('')).toBe('');
    expect(geruestHtml('   ')).toBe('');
  });

  it('friert Live-Inhalt ein und lässt ein Gerüst unangetastet', () => {
    const el = document.createElement('div');
    el.innerHTML = '<button id="live">Live</button>';
    einfrieren(el);

    const wrapper = el.firstElementChild;
    expect(wrapper.hasAttribute('inert')).toBe(true);
    expect(el.querySelector('#live')).toBeNull();
    expect(el.textContent).toBe('Live');

    einfrieren(el);
    expect(el.firstElementChild).toBe(wrapper);

    const leer = document.createElement('div');
    einfrieren(leer);
    expect(leer.innerHTML).toBe('');
  });
});

describe('Gerüst in Topbar und Titelzeile', () => {
  beforeEach(() => alleRechte(true));

  it('füllt die Slots von Produkte, Personas, Casting und Konzepte schon vor dem Laden', () => {
    const html = renderProduktionHeaderActions({ linien: [{ id: 'l1' }], linieId: 'l1', kampagneData: { unternehmen_id: 'u1' } });

    expect(labels(slot(html, 'kampagne-produkte-tools'))).toEqual(['Produkt übernehmen', 'Produkt anlegen']);
    expect(labels(slot(html, 'kampagne-personas-tools'))).toEqual(['Persona anlegen']);
    expect(labels(slot(html, 'kampagne-casting-tools'))).toContain('Creator anschreiben');
    expect(labels(slot(html, 'kampagne-konzept-tools'))).toContain('Hinzufügen');
    for (const id of ['kampagne-produkte-tools', 'kampagne-personas-tools', 'kampagne-casting-tools', 'kampagne-konzept-tools']) {
      const s = slot(html, id);
      expect(s.querySelector('[inert]'), id).not.toBeNull();
      expect(s.querySelectorAll('[id]'), id).toHaveLength(0);
    }
  });

  it('zeigt ohne Rechte keine Aktionen', () => {
    alleRechte(false);
    const html = renderProduktionHeaderActions({});

    for (const id of ['kampagne-produkte-tools', 'kampagne-personas-tools', 'kampagne-konzept-tools']) {
      expect(labels(slot(html, id)), id).toEqual([]);
    }
    expect(labels(slot(html, 'kampagne-casting-tools'))).toEqual([]);
  });

  it('lässt Casting und Konzepte leer, wenn die Produktion keine Liste hat', () => {
    const html = renderProduktionHeaderActions({ sourcingListenCount: 0, strategien: [] });

    expect(slot(html, 'kampagne-casting-tools').innerHTML).toBe('');
    expect(slot(html, 'kampagne-konzept-tools').innerHTML).toBe('');
    expect(renderViewGeruest('casting', { sourcingListenCount: 0 })).toBe('');
  });

  it('Titelzeile: Suche, Sortierung und Filter in der Optik der Liste', () => {
    const view = parse(renderViewGeruest('produkte', {}));

    expect(view.querySelector('.search-input-field').getAttribute('placeholder')).toBe('Produkt suchen...');
    expect(view.querySelector('.sort-dropdown-toggle')).not.toBeNull();
    expect(view.querySelector('.filter-dropdown-toggle')).not.toBeNull();
    expect(view.querySelectorAll('[id]')).toHaveLength(0);
    expect(parse(renderViewGeruest('casting', {})).querySelector('.filter-column-toggle')).not.toBeNull();
  });
});

describe('Slots zurück aufs Gerüst', () => {
  beforeEach(() => {
    alleRechte(true);
    document.body.innerHTML = '<div id="kampagne-personas-tools"><button id="btn-persona-new">Live</button></div><div id="kampagne-personas-view"></div>';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('ersetzt den Live-Inhalt durch das Gerüst statt den Slot zu leeren', () => {
    restoreTabGeruest('personas', {});

    const tools = document.getElementById('kampagne-personas-tools');
    expect(document.getElementById('btn-persona-new')).toBeNull();
    expect(labels(tools)).toEqual(['Persona anlegen']);
    expect(document.getElementById('kampagne-personas-view').querySelector('.search-input-field')).not.toBeNull();
  });

  it('leert beide Slots, wenn der Tab keine Werkzeuge zeigt', () => {
    restoreTabGeruest('personas', {});
    clearTabChrome('personas');

    expect(document.getElementById('kampagne-personas-tools').innerHTML).toBe('');
    expect(document.getElementById('kampagne-personas-view').innerHTML).toBe('');
  });
});

describe('Rechter Slot der Tab-Zeile', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('legt je sichtbarem Tab einen Slot an', () => {
    window.isInternal = () => true;
    const host = parse(renderListeSlots(['kooperationen', 'casting', 'konzepte', 'videos'], {}));
    const tabs = [...host.querySelectorAll('[data-workflow-liste-slot]')].map(s => s.dataset.chrome);

    expect(tabs).toEqual(['casting', 'konzepte', 'videos']);
    expect(host.querySelector('[data-chrome="casting"]').innerHTML).toBe('');
  });

  it('setzt den Konzept-Switch für Staff und den Video-Umschalter vorab', () => {
    window.isInternal = () => true;
    const host = parse(renderListeSlots(['konzepte', 'videos'], {}));
    const konzepte = host.querySelector('[data-chrome="konzepte"]');
    const videos = host.querySelector('[data-chrome="videos"]');

    expect(konzepte.textContent).toContain('Creator-Ideen');
    expect(konzepte.querySelector('[inert]')).not.toBeNull();
    expect(videos.querySelector('[data-vb-seg="view"]')).not.toBeNull();
    expect(videos.querySelectorAll('[id]')).toHaveLength(0);

    window.isInternal = () => false;
    const kunde = parse(renderListeSlots(['konzepte'], {}));
    expect(kunde.querySelector('[data-chrome="konzepte"]').innerHTML).toBe('');
  });

  it('stellt das Gerüst eines Tabs wieder her', () => {
    document.body.innerHTML = '<div data-workflow-liste-slot data-chrome="videos"></div>';
    restoreListeGeruest('videos', {});

    expect(document.querySelector('[data-chrome="videos"] [data-vb-seg="view"]')).not.toBeNull();
  });
});
