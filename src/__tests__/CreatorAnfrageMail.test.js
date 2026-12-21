// Mail-Templates und Status-Indikator der Creator-Anfrage.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { MAIL_COLORS } from '../../supabase/functions/_shared/mail/tokens.ts';
import { anfrageAntwortHinweisMail, creatorAnfrageMail } from '../../supabase/functions/_shared/mail/index.ts';
import { renderAnfrageIndikator } from '../modules/creator-anfrage/creatorAnfrageIndikator.js';
import { renderSourcingStatusCell } from '../modules/creator-auswahl/castingItemZellen.js';

const require = createRequire(import.meta.url);
const BASIS = 'https://likebase.example';
const LINK = `${BASIS}/src/creator-anfrage/anfrage.html?token=abc`;

describe('Template creator-anfrage', () => {
  it('setzt Text, Antwort-Button und Fallback-Link', () => {
    const { betreff, html } = creatorAnfrageMail({ betreff: 'Kooperation Sommer', textHtml: '<p>Hi Anna,</p>', link: LINK, basisUrl: BASIS });
    expect(betreff).toBe('Kooperation Sommer');
    expect(html).toContain('<p>Hi Anna,</p>');
    expect(html).toContain('Briefing ansehen und antworten');
    expect(html.split(LINK).length - 1).toBeGreaterThanOrEqual(2);
  });
});

describe('Template anfrage-antwort-hinweis', () => {
  it('listet die Antworten und Nachrichten escaped und verlinkt das Casting', () => {
    const { betreff, html } = anfrageAntwortHinweisMail({
      casting: 'Sommer',
      empfaenger: 'Studio One',
      antworten: [
        { name: 'Ben Kurz', antwort: 'interesse', nachricht: 'ab <800> Euro' },
        { name: 'Cem Yilmaz', antwort: 'kein_interesse' },
      ],
      link: `${BASIS}/castings/cast-1`,
      basisUrl: BASIS,
    });
    expect(betreff).toBe('Antwort auf die Anfrage: Sommer');
    expect(html).toContain('Studio One hat geantwortet');
    expect(html).toContain('Interesse');
    expect(html).toContain('Kein Interesse');
    expect(html).toContain('ab &lt;800&gt; Euro');
    expect(html).toContain(`${BASIS}/castings/cast-1`);
  });

  it('nutzt nur Farben aus tokens.ts', () => {
    const erlaubt = new Set(Object.values(MAIL_COLORS).map((hex) => String(hex).toLowerCase()));
    const mails = [
      creatorAnfrageMail({ betreff: 'B', textHtml: '<p>X</p>', link: LINK }).html,
      anfrageAntwortHinweisMail({ casting: 'C', empfaenger: 'E', antworten: [{ name: 'N', antwort: 'interesse', nachricht: 'M' }], link: LINK }).html,
    ];
    for (const html of mails) {
      for (const hex of html.match(/#[0-9a-fA-F]{6}\b/g) || []) expect(erlaubt.has(hex.toLowerCase()), `${hex} fehlt in tokens.ts`).toBe(true);
    }
  });

  it('kommt über die Netlify-Brücke', () => {
    const bruecke = require('../../netlify/functions/_shared/mail-system.js');
    expect(typeof bruecke.creatorAnfrageMail).toBe('function');
    expect(typeof bruecke.anfrageAntwortHinweisMail).toBe('function');
  });
});

describe('Indikator in der Status-Zelle', () => {
  const stand = {
    anzahl: 2,
    letzte: { datum: '2026-11-20T10:00:00Z', typ: 'management', managementName: 'Studio One', email: 'hallo@studio.test' },
    antwort: { antwort: 'interesse', nachricht: 'gern', am: '2026-11-21T10:00:00Z' },
  };

  it('zeigt Datum, Empfänger und Antwort im Tooltip', () => {
    const el = document.createElement('div');
    el.innerHTML = renderAnfrageIndikator(stand);
    const span = el.querySelector('.anfrage-indikator');
    expect(span.classList.contains('is-interesse')).toBe(true);
    expect(span.textContent).toContain('20.11.2026');
    expect(span.title).toContain('an Management Studio One (hallo@studio.test)');
    expect(span.title).toContain('2 Mails');
    expect(span.title).toContain('Antwort: Interesse – „gern“');
    expect(renderAnfrageIndikator({ ...stand, antwort: null })).toContain('Noch keine Antwort');
    expect(renderAnfrageIndikator(null)).toBe('');
  });

  it('erscheint nur intern', () => {
    const item = { id: 'i1', angefragt: true };
    const intern = renderSourcingStatusCell({ anfrageStand: { i1: stand }, isKunde: false, canEdit: true }, item);
    const kunde = renderSourcingStatusCell({ anfrageStand: { i1: stand }, isKunde: true, canEdit: false }, item);
    expect(intern).toContain('anfrage-indikator');
    expect(kunde).not.toContain('anfrage-indikator');
  });
});
