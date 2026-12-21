// dashboardZugangDialog.js
// Dialoge des Tabs „Dashboard-Zugang“: Zugang anlegen (an Creator / an Management / nur Link kopieren,
// wie beim Freischalten), Neuer Code und Widerrufen mit Rückfrage. Link und Code zeigt der Ergebnis-Dialog
// des Freischaltens (ergebnisHtml), der Code ist nur dort einmal sichtbar.

import { escapeHtml } from '../../../core/format.js';
import { dashboardAufruf } from '../dashboardApi.js';
import { empfaengerOptionen, ergebnisHtml, kopieren } from './dashboardFreischaltenDialog.js';

function optionenFuer(daten) {
  if (daten.art === 'management') {
    const m = daten.management || {};
    return [
      {
        id: 'management',
        titel: `An ${m.firmenname || 'das Management'} senden`,
        text: m.email ? `Mail mit Link und Code an ${m.email}` : `Für ${m.firmenname || 'das Management'} ist keine E-Mail hinterlegt`,
        aus: !m.email
      },
      { id: 'link', titel: 'Nur Link kopieren', text: 'Du schickst den Link selbst, z. B. per WhatsApp', aus: false }
    ];
  }
  const optionen = empfaengerOptionen({
    creatorName: daten.creatorName,
    creatorMail: daten.creatorMail,
    management: daten.management ? { name: daten.management.firmenname, email: daten.management.email } : null
  });
  return daten.zustand.art === 'management' ? optionen.filter(o => o.id !== 'management') : optionen;
}

function einleitung(daten) {
  if (daten.art === 'management') {
    const firma = escapeHtml(daten.management?.firmenname || 'Das Management');
    if (!daten.creatorAnzahl) return `${firma} hat noch keine Creator mit aktiver Zuordnung. Sobald welche dazukommen, erscheinen ihre freigeschalteten Kooperationen im Creator-Dashboard.`;
    const anzahl = daten.creatorAnzahl === 1 ? 'den zugeordneten Creator' : `alle ${daten.creatorAnzahl} zugeordneten Creator`;
    return `${firma} sieht im Creator-Dashboard ${anzahl}, jeweils nur freigeschaltete Kooperationen.`;
  }
  const neu = daten.zustand.art === 'widerrufen' ? ' Der widerrufene Link bleibt ungültig, es gibt einen neuen Link und einen neuen Code.' : '';
  return `${escapeHtml(daten.creatorName || 'Der Creator')} sieht im Creator-Dashboard nur freigeschaltete Kooperationen.${neu}`;
}

function knopfText(empfaenger) {
  return empfaenger === 'link' ? 'Anlegen und Link zeigen' : 'Anlegen und senden';
}

function modal(titel, koerperHtml, fussHtml) {
  const el = document.createElement('div');
  el.className = 'modal overlay-modal';
  el.innerHTML = `
    <div class="modal-dialog cdash-dialog">
      <div class="modal-header">
        <h3>${escapeHtml(titel)}</h3>
        <button type="button" class="modal-close" data-schliessen aria-label="Schließen">×</button>
      </div>
      <div class="modal-body" data-koerper>${koerperHtml}</div>
      <div class="modal-footer" data-fuss>${fussHtml}</div>
    </div>`;
  document.body.appendChild(el);
  const schliessen = () => el.remove();
  el.addEventListener('click', (e) => {
    if (e.target === el || e.target.closest('[data-schliessen]')) schliessen();
    const kopie = e.target.closest('[data-kopieren]');
    if (kopie) kopieren(kopie);
  });
  return { el, schliessen };
}

function zeigeErgebnis(m, titel, antwort) {
  m.el.querySelector('h3').textContent = titel;
  m.el.querySelector('[data-koerper]').innerHTML = ergebnisHtml(antwort);
  m.el.querySelector('[data-fuss]').innerHTML = '<button type="button" class="mdc-btn mdc-btn--create" data-schliessen>Fertig</button>';
}

/** Zugang anlegen für die Akte. onFertig lädt den Tab neu. */
export function oeffneZugangAnlegen(daten, { onFertig }) {
  const optionen = optionenFuer(daten);
  const erste = optionen.find(o => !o.aus)?.id;
  const m = modal('Zugang zum Creator-Dashboard anlegen', `
    <p class="cdash-dialog__text">${einleitung(daten)}</p>
    <div class="cdash-dialog__optionen" role="radiogroup">
      ${optionen.map(o => `
        <label class="cdash-option${o.aus ? ' is-aus' : ''}">
          <input type="radio" name="cdash-empfaenger" value="${o.id}"${o.aus ? ' disabled' : ''}${o.id === erste ? ' checked' : ''}>
          <span>
            <span class="cdash-option__titel">${escapeHtml(o.titel)}</span>
            <span class="cdash-option__text">${escapeHtml(o.text)}</span>
          </span>
        </label>`).join('')}
    </div>`, `
    <button type="button" class="mdc-btn mdc-btn--cancel" data-schliessen>Abbrechen</button>
    <button type="button" class="mdc-btn mdc-btn--create" data-los>${knopfText(erste)}</button>`);

  const los = m.el.querySelector('[data-los]');
  const gewaehlt = () => m.el.querySelector('input[name="cdash-empfaenger"]:checked')?.value;
  m.el.querySelectorAll('input[name="cdash-empfaenger"]').forEach((r) => {
    r.addEventListener('change', () => { los.textContent = knopfText(gewaehlt()); });
  });
  los.addEventListener('click', async () => {
    los.disabled = true;
    const ziel = daten.art === 'management' ? { managementId: daten.managementId } : { creatorId: daten.creatorId };
    const antwort = await dashboardAufruf('zugangAnlegen', { ...ziel, empfaenger: gewaehlt() });
    if (!antwort.ok) {
      los.disabled = false;
      window.toastSystem?.show?.(antwort.fehler, 'error');
      return;
    }
    onFertig();
    zeigeErgebnis(m, 'Zugang angelegt', antwort.data);
  });
}

async function frage(title, message, confirmText) {
  const opts = { title, message, confirmText, cancelText: 'Abbrechen', danger: true };
  if (window.confirmationModal) return (await window.confirmationModal.open(opts))?.confirmed === true;
  return confirm(message);
}

export async function neuerCode(zugangId, { onFertig }) {
  const ok = await frage(
    'Neuen Code erzeugen',
    'Der bisherige Code gilt danach nicht mehr. Bereits angemeldete Geräte bleiben angemeldet, nur neue Anmeldungen brauchen den neuen Code.',
    'Neuen Code erzeugen'
  );
  if (!ok) return;
  const antwort = await dashboardAufruf('neuerCode', { zugangId });
  if (!antwort.ok) {
    window.toastSystem?.show?.(antwort.fehler, 'error');
    return;
  }
  onFertig();
  zeigeErgebnis(modal('', '', ''), 'Neuer Code', antwort.data);
}

export async function widerrufen(zugangId, { onFertig }) {
  const ok = await frage(
    'Zugang widerrufen',
    'Der Link funktioniert danach nicht mehr, auch nicht auf angemeldeten Geräten. Ein neuer Zugang bekommt einen neuen Link und einen neuen Code.',
    'Widerrufen'
  );
  if (!ok) return;
  const antwort = await dashboardAufruf('widerrufen', { zugangId });
  if (!antwort.ok) {
    window.toastSystem?.show?.(antwort.fehler, 'error');
    return;
  }
  window.toastSystem?.show?.('Zugang widerrufen.', 'success');
  onFertig();
}
