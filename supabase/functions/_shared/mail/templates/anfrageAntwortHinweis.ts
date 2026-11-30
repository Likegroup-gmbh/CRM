/**
 * Template: Hinweis an den Mitarbeiter, dass auf eine Creator-Anfrage geantwortet wurde.
 */

import { MAIL_MARKE } from '../tokens.ts';
import { renderShell } from '../shell.ts';
import { button, infoZeilen, nachricht, ueberschrift } from '../sections.ts';
import type { MailErgebnis } from './typen.ts';

export interface AnfrageAntwortHinweisMail {
  casting: string;
  empfaenger: string;
  antworten: Array<{ name: string; antwort: 'interesse' | 'kein_interesse'; nachricht?: string }>;
  link?: string;
  basisUrl?: string;
}

const ANTWORT_LABEL = { interesse: 'Interesse', kein_interesse: 'Kein Interesse' } as const;

export function anfrageAntwortHinweisMail(p: AnfrageAntwortHinweisMail): MailErgebnis {
  const betreff = `Antwort auf die Anfrage: ${p.casting}`;
  const notizen = p.antworten
    .filter((a) => String(a.nachricht || '').trim())
    .map((a) => nachricht({ titel: a.name, text: String(a.nachricht).trim(), oben: 12 }));
  const html = renderShell({
    betreff,
    titel: MAIL_MARKE.firma,
    inhalt: [
      ueberschrift({ titel: `${p.empfaenger} hat geantwortet`, text: p.casting }),
      infoZeilen(p.antworten.map((a) => ({ label: a.name, wert: ANTWORT_LABEL[a.antwort] || '' }))),
      ...notizen,
      p.link ? button({ label: 'Casting öffnen', url: p.link }) : '',
    ].filter(Boolean).join('\n'),
    imAuftragVon: MAIL_MARKE.firma,
    basisUrl: p.basisUrl,
  });
  return { betreff, html };
}
