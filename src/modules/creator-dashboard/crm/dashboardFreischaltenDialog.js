// dashboardFreischaltenDialog.js
// Dialog "Im Creator-Dashboard freischalten" (Paper: 09 · Kooperation freischalten).
// Ohne Zugang: An Creator senden, An das Management senden oder Nur Link kopieren.
// Mit Zugang (eigener oder über das Management): nur freischalten, keine Mail, kein neuer Code.
// Nach dem Anlegen eines Zugangs zeigt der Dialog Link und Code zum Kopieren.

import { escapeHtml } from '../../../core/format.js';
import { icon } from '../../../core/icons/IconSystem.js';
import { dashboardAufruf } from '../dashboardApi.js';

function vorname(name) {
  return String(name || '').trim().split(/\s+/)[0] || 'den Creator';
}

/** Die drei Wege, den neuen Zugang zu teilen, mit Sperrgrund. */
export function empfaengerOptionen(status) {
  const vn = vorname(status.creatorName);
  const mgmt = status.management;
  return [
    {
      id: 'creator',
      titel: `An ${status.creatorName || 'Creator'} senden`,
      text: status.creatorMail ? `Mail mit Link und Code an ${status.creatorMail}` : `Für ${vn} ist keine E-Mail hinterlegt`,
      aus: !status.creatorMail
    },
    {
      id: 'management',
      titel: 'An das Management senden',
      text: !mgmt ? `Für ${vn} ist kein Management hinterlegt`
        : mgmt.email ? `Mail an ${mgmt.name} (${mgmt.email})` : `Für ${mgmt.name} ist keine E-Mail hinterlegt`,
      aus: !mgmt?.email
    },
    {
      id: 'link',
      titel: 'Nur Link kopieren',
      text: 'Du schickst den Link selbst, z. B. per WhatsApp',
      aus: false
    }
  ];
}

function knopfText(empfaenger) {
  return empfaenger === 'link' ? 'Freischalten und Link zeigen' : 'Freischalten und senden';
}

function auswahlHtml(status, titel) {
  const optionen = empfaengerOptionen(status);
  const erste = optionen.find(o => !o.aus)?.id;
  return `
    <p class="cdash-dialog__text">${escapeHtml(status.creatorName || 'Der Creator')} sieht danach das Briefing von „${escapeHtml(titel)}“ im Creator-Dashboard.</p>
    <div class="cdash-dialog__optionen" role="radiogroup">
      ${optionen.map(o => `
        <label class="cdash-option${o.aus ? ' is-aus' : ''}">
          <input type="radio" name="cdash-empfaenger" value="${o.id}"${o.aus ? ' disabled' : ''}${o.id === erste ? ' checked' : ''}>
          <span>
            <span class="cdash-option__titel">${escapeHtml(o.titel)}</span>
            <span class="cdash-option__text">${escapeHtml(o.text)}</span>
          </span>
        </label>`).join('')}
    </div>`;
}

function vorhandenHtml(status, titel) {
  const ueber = status.zugang === 'management' && status.management
    ? ` über das Management ${escapeHtml(status.management.name)}`
    : '';
  return `
    <p class="cdash-dialog__text">${escapeHtml(status.creatorName || 'Der Creator')} hat bereits Zugang zum Creator-Dashboard${ueber}.
    „${escapeHtml(titel)}“ erscheint dort sofort. Es wird keine Mail verschickt und kein neuer Code erzeugt.</p>`;
}

export function ergebnisHtml(antwort) {
  const link = `${window.location.origin}/c/${antwort.token}`;
  const hinweis = antwort.gesendetAn
    ? `Die Mail mit Link und Code ist an ${escapeHtml(antwort.gesendetAn)} raus.`
    : antwort.mailFehler
      ? `Die Mail konnte nicht gesendet werden (${escapeHtml(antwort.mailFehler)}). Teile Link und Code bitte selbst.`
      : 'Teile Link und Code selbst. Den Code zeigt LikeBase nur jetzt an.';
  return `
    <p class="cdash-dialog__text">${hinweis}</p>
    <div class="cdash-dialog__kopie">
      <span class="cdash-dialog__label">Link</span>
      <div class="cdash-dialog__feld"><code>${escapeHtml(link)}</code>
        <button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-kopieren="${escapeHtml(link)}">${icon('link-kopieren', { size: 14 })}<span>Kopieren</span></button></div>
      <span class="cdash-dialog__label">Code</span>
      <div class="cdash-dialog__feld"><code class="cdash-dialog__code">${escapeHtml(antwort.code)}</code>
        <button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-kopieren="${escapeHtml(antwort.code)}">${icon('link-kopieren', { size: 14 })}<span>Kopieren</span></button></div>
    </div>`;
}

export async function kopieren(knopf) {
  try {
    await navigator.clipboard.writeText(knopf.dataset.kopieren);
    knopf.querySelector('span').textContent = 'Kopiert';
  } catch {
    window.toastSystem?.show?.('Kopieren nicht möglich. Bitte markieren und manuell kopieren.', 'error');
  }
}

/**
 * Öffnet den Dialog für eine Kooperation.
 * @param {string} kooperationId
 * @param {{ titel: string, onFreigeschaltet: () => void }} opts
 */
export async function oeffneFreischaltenDialog(kooperationId, { titel, onFreigeschaltet }) {
  const statusAntwort = await dashboardAufruf('status', { kooperationId });
  if (!statusAntwort.ok) {
    window.toastSystem?.show?.(statusAntwort.fehler, 'error');
    return;
  }
  const status = statusAntwort.data;
  if (status.freigeschaltet) {
    onFreigeschaltet();
    window.toastSystem?.show?.('Die Kooperation ist bereits im Creator-Dashboard freigeschaltet.', 'info');
    return;
  }

  const modal = document.createElement('div');
  modal.className = 'modal overlay-modal';
  modal.innerHTML = `
    <div class="modal-dialog cdash-dialog">
      <div class="modal-header">
        <h3>Im Creator-Dashboard freischalten</h3>
        <button type="button" class="modal-close" data-schliessen aria-label="Schließen">×</button>
      </div>
      <div class="modal-body" data-koerper>${status.zugang ? vorhandenHtml(status, titel) : auswahlHtml(status, titel)}</div>
      <div class="modal-footer" data-fuss>
        <button type="button" class="mdc-btn mdc-btn--cancel" data-schliessen>Abbrechen</button>
        <button type="button" class="mdc-btn mdc-btn--create" data-los>${status.zugang ? 'Freischalten' : knopfText('creator')}</button>
      </div>
    </div>`;
  document.body.appendChild(modal);

  const schliessen = () => modal.remove();
  const los = modal.querySelector('[data-los]');
  const fehler = (text) => window.toastSystem?.show?.(text, 'error');
  const gewaehlt = () => modal.querySelector('input[name="cdash-empfaenger"]:checked')?.value;

  modal.querySelectorAll('[data-schliessen]').forEach(b => b.addEventListener('click', schliessen));
  modal.addEventListener('click', (e) => { if (e.target === modal) schliessen(); });
  modal.querySelectorAll('input[name="cdash-empfaenger"]').forEach((r) => {
    r.addEventListener('change', () => { los.textContent = knopfText(gewaehlt()); });
  });
  if (!status.zugang) los.textContent = knopfText(gewaehlt());

  los.addEventListener('click', async () => {
    los.disabled = true;
    const antwort = await dashboardAufruf('freischalten', { kooperationId, empfaenger: gewaehlt() });
    if (!antwort.ok) {
      los.disabled = false;
      fehler(antwort.fehler);
      return;
    }
    onFreigeschaltet();
    if (antwort.data.zugangVorhanden || !antwort.data.token) {
      window.toastSystem?.show?.('Im Creator-Dashboard freigeschaltet.', 'success');
      schliessen();
      return;
    }
    modal.querySelector('h3').textContent = 'Freigeschaltet';
    modal.querySelector('[data-koerper]').innerHTML = ergebnisHtml(antwort.data);
    modal.querySelector('[data-fuss]').innerHTML = '<button type="button" class="mdc-btn mdc-btn--create" data-schliessen>Fertig</button>';
    modal.querySelectorAll('[data-schliessen]').forEach(b => b.addEventListener('click', schliessen));
    modal.querySelectorAll('[data-kopieren]').forEach(b => b.addEventListener('click', () => kopieren(b)));
  });
}
