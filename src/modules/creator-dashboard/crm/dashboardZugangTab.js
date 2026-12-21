// dashboardZugangTab.js
// Tab „Dashboard-Zugang“ in Creator-Akte und Management-Akte (Paper 09 · Dashboard-Zugang).
// mountDashboardZugang(pane, { creatorId } | { managementId }) lädt, rendert und bindet die Aktionen.
// Suche und Filter rendern nur die Kooperationstabelle neu, damit das Suchfeld den Fokus behält.

import { filtereZeilen } from './dashboardZugangModell.js';
import { kooperationenKopfHtml, kooperationenTabelleHtml, teilnehmerHtml, zugangsleisteHtml } from './dashboardZugangHtml.js';
import { ladeCreatorZugang, ladeManagementZugang } from './dashboardZugangDaten.js';
import { neuerCode, oeffneZugangAnlegen, widerrufen } from './dashboardZugangDialog.js';
import { sperreKooperation } from './dashboardFreischaltenAktion.js';
import { merkeFreigabe } from './dashboardFreigaben.js';

const NAMENS_HINWEIS = 'Name, den die Person beim Öffnen selbst eingibt';

function teilnehmerHinweis(daten) {
  if (daten.art === 'management') return NAMENS_HINWEIS;
  return daten.teilnehmer.some(t => t.rolle !== 'Creator') ? `${NAMENS_HINWEIS} (Management)` : '';
}

async function kopiereLink(knopf) {
  try {
    await navigator.clipboard.writeText(knopf.dataset.link);
    knopf.querySelector('span').textContent = 'Kopiert';
    setTimeout(() => { knopf.querySelector('span').textContent = 'Link kopieren'; }, 1500);
  } catch {
    window.toastSystem?.show?.('Kopieren nicht möglich. Bitte markieren und manuell kopieren.', 'error');
  }
}

export function mountDashboardZugang(pane, ziel) {
  if (!pane) return;
  const ansicht = { daten: null, suche: '', status: '' };
  const laden = ziel.managementId ? () => ladeManagementZugang(ziel.managementId) : () => ladeCreatorZugang(ziel.creatorId);

  const tabelleNeu = () => {
    const zeilen = filtereZeilen(ansicht.daten.zeilen, ansicht);
    pane.querySelector('[data-kopf]').innerHTML = kooperationenKopfHtml(zeilen.length, ansicht);
    pane.querySelector('[data-tabelle]').innerHTML = kooperationenTabelleHtml(zeilen, {
      mitCreator: ansicht.daten.art === 'management',
      gefiltert: Boolean(ansicht.suche || ansicht.status)
    });
  };

  const render = () => {
    const { daten } = ansicht;
    pane.innerHTML = `
      <div class="dzugang">
        ${zugangsleisteHtml(daten)}
        <div data-kopf></div>
        <div data-tabelle></div>
        ${teilnehmerHtml(daten.teilnehmer, { hinweis: teilnehmerHinweis(daten) })}
      </div>`;
    tabelleNeu();
  };

  const neuLaden = async () => {
    try {
      ansicht.daten = await laden();
      render();
    } catch (e) {
      console.error('Dashboard-Zugang laden', e);
      pane.innerHTML = '<p class="dzugang__leer">Der Dashboard-Zugang konnte nicht geladen werden.</p>';
    }
  };

  const zeile = (id) => ansicht.daten.zeilen.find(z => z.id === id);

  const aktionen = {
    'link-kopieren': (k) => kopiereLink(k),
    anlegen: () => oeffneZugangAnlegen(ansicht.daten, { onFertig: neuLaden }),
    'neuer-code': () => neuerCode(ansicht.daten.zustand.zugang.id, { onFertig: neuLaden }),
    widerrufen: () => widerrufen(ansicht.daten.zustand.zugang.id, { onFertig: neuLaden }),
    filter: (k) => {
      const menue = k.parentElement.querySelector('[data-filter-menue]');
      const offen = menue.classList.toggle('show');
      k.setAttribute('aria-expanded', String(offen));
    },
    freischalten: async (k) => {
      const z = zeile(k.dataset.id);
      const { oeffneFreischaltenDialog } = await import('./dashboardFreischaltenDialog.js');
      await oeffneFreischaltenDialog(z.id, {
        titel: z.name,
        onFreigeschaltet: () => { merkeFreigabe(z.kampagneId, z.id, true); neuLaden(); }
      });
    },
    sperren: async (k) => {
      const z = zeile(k.dataset.id);
      if (await sperreKooperation(z.id, z.name)) {
        merkeFreigabe(z.kampagneId, z.id, false);
        neuLaden();
      }
    }
  };

  pane.onclick = (e) => {
    const link = e.target.closest('a[data-navigate]');
    if (link) {
      e.preventDefault();
      e.stopPropagation();
      window.navigateTo?.(link.getAttribute('href'));
      return;
    }
    const option = e.target.closest('[data-filter-status]');
    if (option) {
      ansicht.status = option.dataset.filterStatus;
      tabelleNeu();
      return;
    }
    const knopf = e.target.closest('[data-aktion]');
    if (!knopf) {
      pane.querySelector('[data-filter-menue].show')?.classList.remove('show');
      return;
    }
    aktionen[knopf.dataset.aktion]?.(knopf);
  };
  pane.oninput = (e) => {
    if (!e.target.matches('[data-suche]')) return;
    ansicht.suche = e.target.value;
    const zeilen = filtereZeilen(ansicht.daten.zeilen, ansicht);
    pane.querySelector('[data-tabelle]').innerHTML = kooperationenTabelleHtml(zeilen, {
      mitCreator: ansicht.daten.art === 'management',
      gefiltert: Boolean(ansicht.suche || ansicht.status)
    });
    pane.querySelector('.dzugang__anzahl').textContent = String(zeilen.length);
  };

  pane.innerHTML = '<p class="dzugang__leer">Dashboard-Zugang wird geladen …</p>';
  neuLaden();
}
