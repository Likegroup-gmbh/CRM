/**
 * Template: Creator-Anfrage (ADR 0086). Der Text kommt vom Mitarbeiter und ist
 * schon escaped (textToHtml in creator-anfrage-send.js). Der Button führt auf die
 * Antwortseite mit dem Briefing, ohne Anhang.
 */

import { MAIL_MARKE } from '../tokens.ts';
import { renderShell } from '../shell.ts';
import { button, fallbackLink, fussHinweis, rohHtml } from '../sections.ts';
import type { MailErgebnis } from './typen.ts';

export interface CreatorAnfrageMail {
  betreff: string;
  /** Bereits escapter HTML-Text (Absätze als <p>). */
  textHtml: string;
  link: string;
  basisUrl?: string;
}

export function creatorAnfrageMail(p: CreatorAnfrageMail): MailErgebnis {
  const html = renderShell({
    betreff: MAIL_MARKE.firma,
    titel: MAIL_MARKE.firma,
    inhalt: [
      rohHtml(p.textHtml, { oben: 20 }),
      button({ label: 'Briefing ansehen und antworten', url: p.link }),
    ].join('\n'),
    footer: [
      fallbackLink({ intro: 'Button funktioniert nicht? Kopieren Sie diesen Link in Ihren Browser:', url: p.link }),
      fussHinweis('Fragen? Antworten Sie einfach auf diese E-Mail.', { oben: 12 }),
    ].join(''),
    imAuftragVon: MAIL_MARKE.firma,
    basisUrl: p.basisUrl,
  });
  return { betreff: p.betreff, html };
}
