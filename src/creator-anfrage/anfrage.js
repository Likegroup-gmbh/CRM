// Oeffentliche Antwortseite der Creator-Anfrage: je Creator Interesse oder Kein
// Interesse plus Nachricht, darunter das Briefing. Kein Login, nur der Token.

import { escapeHtml } from '../core/format.js';
import { downloadBriefingPdf } from '../bewerbung/briefingPdf.js';

const root = document.getElementById('anfrage-root');
const token = new URLSearchParams(location.search).get('token') || '';

const ANTWORT_LABEL = { interesse: 'Interesse', kein_interesse: 'Kein Interesse' };

async function call(name, body) {
  const response = await fetch(`/.netlify/functions/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Die Anfrage ist fehlgeschlagen');
  return data;
}

function creatorHtml(row) {
  if (row.gesperrt) {
    return `
      <div class="anfrage-creator">
        <div class="anfrage-creator__kopf">
          <span class="anfrage-creator__name">${escapeHtml(row.name)}</span>
          <span class="anfrage-fest">${row.antwort ? `${escapeHtml(ANTWORT_LABEL[row.antwort])} · ` : ''}Wir sind schon im Gespräch.</span>
        </div>
      </div>`;
  }
  const radio = (wert) => `
    <label><input type="radio" name="antwort-${escapeHtml(row.id)}" value="${wert}"${row.antwort === wert ? ' checked' : ''}> ${ANTWORT_LABEL[wert]}</label>`;
  return `
    <div class="anfrage-creator" data-creator="${escapeHtml(row.id)}">
      <div class="anfrage-creator__kopf">
        <span class="anfrage-creator__name">${escapeHtml(row.name)}</span>
        <span class="anfrage-wahl">${radio('interesse')}${radio('kein_interesse')}</span>
      </div>
      <textarea class="form-input" name="nachricht" maxlength="2000" placeholder="Nachricht (optional), z. B. Preis oder Zeitraum">${escapeHtml(row.nachricht || '')}</textarea>
    </div>`;
}

function render(data, hinweis = '') {
  const who = data.ansprechpartner ? `${data.ansprechpartner}, ${data.empfaenger}` : data.empfaenger;
  const offen = (data.creator || []).some((row) => !row.gesperrt);
  const sections = (data.briefing?.sections || [])
    .map((section) => `<p><strong>${escapeHtml(section.label)}</strong><br>${escapeHtml(section.text)}</p>`)
    .join('');

  root.innerHTML = `
    <h1>${escapeHtml(data.briefing?.title || 'Kooperationsanfrage')}</h1>
    <p class="anfrage-meta">Anfrage an ${escapeHtml(who || '')}</p>
    <form class="anfrage-section" id="anfrage-form">
      <h2>${data.istManagement ? 'Habt ihr Interesse?' : 'Hast du Interesse?'}</h2>
      ${(data.creator || []).map(creatorHtml).join('')}
      ${offen ? `
        <div class="anfrage-actions">
          <button type="submit" class="mdc-btn">Antwort senden</button>
          <span class="anfrage-hinweis" id="anfrage-hinweis">${escapeHtml(hinweis)}</span>
        </div>` : ''}
      <p class="anfrage-fehler" id="anfrage-fehler"></p>
    </form>
    <section class="anfrage-section">
      <h2>Briefing</h2>
      <div class="anfrage-actions"><button type="button" class="mdc-btn mdc-btn--secondary" id="anfrage-pdf">Briefing als PDF</button></div>
      ${sections || '<p>Zu diesem Briefing liegen keine weiteren Texte vor.</p>'}
    </section>`;

  document.getElementById('anfrage-pdf').addEventListener('click', () => downloadBriefingPdf(data.briefing));
  document.getElementById('anfrage-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const fehler = document.getElementById('anfrage-fehler');
    fehler.textContent = '';
    const antworten = [...root.querySelectorAll('[data-creator]')]
      .map((el) => ({
        id: el.dataset.creator,
        antwort: el.querySelector('input[type="radio"]:checked')?.value || '',
        nachricht: el.querySelector('[name="nachricht"]').value,
      }))
      .filter((row) => row.antwort);
    if (!antworten.length) {
      fehler.textContent = 'Wähle bei mindestens einem Creator Interesse oder Kein Interesse.';
      return;
    }
    const button = event.submitter;
    if (button) button.disabled = true;
    try {
      render(await call('creator-anfrage-antwort', { token, antworten }), 'Danke, deine Antwort ist angekommen. Du kannst sie hier noch ändern.');
    } catch (err) {
      fehler.textContent = err.message;
      if (button) button.disabled = false;
    }
  });
}

if (!token) {
  root.innerHTML = '<p>Dieser Link ist unvollständig.</p>';
} else {
  call('creator-anfrage-resolve', { token }).then((data) => render(data)).catch((err) => {
    root.innerHTML = `<p>${escapeHtml(err.message)}</p>`;
  });
}
