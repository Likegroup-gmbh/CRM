// dashboardEinstieg.js
// Einstieg ins Creator-Dashboard (Paper: Einstieg · Creator / Management).
// Creator geben nur den 6-stelligen Code ein, Managements zusätzlich ihren Namen.

import { escapeHtml } from '../../core/format.js';
import { dashboardAufruf, speichereSitzung } from './dashboardApi.js';

const NAME_KEY = 'cj24.dashboard.name';

function kopfText(zugang) {
  if (zugang.art === 'management') {
    return `Du öffnest das Dashboard von ${zugang.name}. Dein Name zeigt dem Team, wer etwas hochgeladen hat.`;
  }
  return 'Gib den 6-stelligen Code aus deiner Einladung ein. Ein Konto brauchst du nicht.';
}

/**
 * @param {HTMLElement} ziel - Inhaltsspalte des Rahmens
 * @param {string} token
 * @param {{ art: 'creator'|'management', name: string }} zugang
 * @param {(daten: { sitzung: string, name: string }) => void} onErfolg
 * @param {(antwort: object) => void} onGesperrt - Zugang widerrufen oder Link ungültig
 */
export function renderEinstieg(ziel, token, zugang, onErfolg, onGesperrt) {
  const mitName = zugang.art === 'management';
  const gespeicherterName = mitName ? (localStorage.getItem(NAME_KEY) || '') : '';

  ziel.innerHTML = `
    <section class="cdash-einstieg">
      <h1 class="cdash-einstieg__titel">Willkommen im Creator-Dashboard</h1>
      <p class="cdash-einstieg__text">${escapeHtml(kopfText(zugang))}</p>
      ${mitName ? `
        <label class="cdash-einstieg__label" for="cdash-name">Dein Name</label>
        <input type="text" id="cdash-name" class="input cdash-einstieg__name" placeholder="Vor- und Nachname"
               value="${escapeHtml(gespeicherterName)}" autocomplete="name" maxlength="80">` : ''}
      <span class="cdash-einstieg__label">Zugangscode</span>
      <div class="otp-inputs cdash-einstieg__code" data-otp>
        ${Array.from({ length: 6 }, (_, i) => `
          <input type="text" class="otp-input" inputmode="numeric" aria-label="Ziffer ${i + 1}"
                 autocomplete="${i === 0 ? 'one-time-code' : 'off'}">`).join('')}
      </div>
      <div class="auth-alert auth-alert--error cdash-einstieg__fehler" data-fehler hidden></div>
      <button type="button" class="mdc-btn mdc-btn--create cdash-einstieg__knopf" data-oeffnen>Zugang öffnen</button>
      <p class="cdash-einstieg__hinweis">Den Code findest du in deiner Einladungsmail. Dein Zugang bleibt 30 Tage auf diesem Gerät gültig.</p>
    </section>`;

  const nameInput = ziel.querySelector('#cdash-name');
  const otp = Array.from(ziel.querySelectorAll('.otp-input'));
  const fehlerEl = ziel.querySelector('[data-fehler]');
  const knopf = ziel.querySelector('[data-oeffnen]');

  const zeigeFehler = (text) => {
    fehlerEl.textContent = text || '';
    fehlerEl.hidden = !text;
  };
  const code = () => otp.map(i => i.value).join('');
  const name = () => (mitName ? nameInput.value.trim() : '');
  const nameOk = () => !mitName || name().length >= 2;
  const stil = () => otp.forEach((i) => {
    i.classList.remove('filled', 'error');
    if (i.value) i.classList.add('filled');
  });

  let prueft = false;
  const pruefen = async () => {
    if (prueft) return;
    zeigeFehler('');
    if (!nameOk()) {
      zeigeFehler('Bitte gib deinen Namen ein (mindestens 2 Zeichen).');
      nameInput.focus();
      return;
    }
    if (!/^\d{6}$/.test(code())) {
      zeigeFehler('Bitte gib den 6-stelligen Code ein.');
      return;
    }

    prueft = true;
    knopf.disabled = true;
    knopf.textContent = 'Wird geprüft …';
    try {
      const antwort = await dashboardAufruf('verify', { token, code: code(), name: name() });
      if (antwort.ok && antwort.data?.sitzung) {
        if (mitName) localStorage.setItem(NAME_KEY, name());
        onErfolg(speichereSitzung(token, antwort.data));
        return;
      }
      if (antwort.widerrufen || antwort.ungueltig) {
        onGesperrt(antwort);
        return;
      }
      zeigeFehler(antwort.fehler);
      otp.forEach((i) => { if (i.value) i.classList.add('error'); });
      if (!antwort.zuVieleVersuche) {
        setTimeout(() => {
          otp.forEach((i) => { i.value = ''; });
          stil();
          otp[0].focus();
        }, 1500);
      }
    } finally {
      prueft = false;
      knopf.disabled = false;
      knopf.textContent = 'Zugang öffnen';
    }
  };

  nameInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') otp[0].focus();
  });

  otp.forEach((input, index) => {
    input.addEventListener('input', (e) => {
      // Autofill (iOS "one-time-code") und schnelles Tippen legen mehrere Ziffern in ein Feld
      const ziffern = e.target.value.replace(/\D/g, '');
      e.target.value = ziffern.slice(0, 1);
      for (let i = 1; i < ziffern.length && index + i < otp.length; i += 1) otp[index + i].value = ziffern[i];
      const weiter = Math.min(index + ziffern.length, otp.length - 1);
      if (ziffern && weiter !== index) otp[weiter].focus();
      stil();
      if (code().length === 6 && nameOk()) setTimeout(pruefen, 150);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !e.target.value && index > 0) {
        otp[index - 1].focus();
        otp[index - 1].value = '';
        stil();
      }
      if (e.key === 'ArrowLeft' && index > 0) otp[index - 1].focus();
      if (e.key === 'ArrowRight' && index < otp.length - 1) otp[index + 1].focus();
      if (e.key === 'Enter') pruefen();
    });
    input.addEventListener('paste', (e) => {
      e.preventDefault();
      const eingefuegt = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
      if (eingefuegt.length !== 6) return;
      otp.forEach((o, i) => { o.value = eingefuegt[i]; });
      stil();
      if (nameOk()) pruefen();
    });
  });

  knopf.addEventListener('click', pruefen);
  (mitName && !gespeicherterName ? nameInput : otp[0]).focus();
}
