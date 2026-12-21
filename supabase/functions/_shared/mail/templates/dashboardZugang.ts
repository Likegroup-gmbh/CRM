/**
 * Template: Dashboard-Zugang für einen Creator oder ein Management (ADR 0105). Du-Form, eine Karte.
 */

import { MAIL_MARKE } from '../tokens.ts';
import { renderShell } from '../shell.ts';
import { absender, button, codeFeld, fallbackLink, fussHinweis, text, trenner, ueberschrift } from '../sections.ts';
import type { MailErgebnis } from './typen.ts';

export interface DashboardZugangMail {
  art: 'creator' | 'management';
  /** Vorname des Creators bzw. Name des Managements für die Anrede. */
  anrede?: string;
  /** Creator, dessen Kooperation freigeschaltet wurde (für das Management). */
  creatorName?: string;
  kooperation?: string;
  absenderName: string;
  code: string;
  link: string;
  basisUrl?: string;
}

export function dashboardZugangMail(p: DashboardZugangMail): MailErgebnis {
  const absenderName = p.absenderName.trim() || 'dein Ansprechpartner bei LikeGroup';
  const koop = (p.kooperation ?? '').trim();
  const fuer = p.art === 'management' && p.creatorName ? ` von ${p.creatorName.trim()}` : '';
  const anrede = (p.anrede ?? '').trim();

  const inhalt = [
    text(`Hallo${anrede ? ` ${anrede}` : ''},`),
    absender({
      name: absenderName,
      firma: MAIL_MARKE.firma,
      text: koop
        ? ['hat die Kooperation ', { fett: koop }, `${fuer} im Creator-Dashboard für dich freigeschaltet.`]
        : `hat dir einen Zugang zum Creator-Dashboard${fuer} eingerichtet.`,
      oben: 16,
    }),
    text('Dort findest du Briefing und Produkte deiner Kooperationen. Vertrag, Videos und Rechnungen folgen dort nach und nach.', { oben: 16 }),
    trenner({ oben: 24, unten: 0 }),
    ueberschrift({
      titel: 'Dein Zugang',
      text: 'Beim Öffnen gibst du den Code ein. Ein Konto ist nicht nötig. Auf diesem Gerät bleibst du 30 Tage angemeldet.',
      oben: 24,
    }),
    codeFeld({ label: 'Code', code: p.code }),
    button({ label: 'Creator-Dashboard öffnen', url: p.link }),
  ].join('\n');

  const betreff = koop ? `Creator-Dashboard: ${koop}` : 'Dein Creator-Dashboard';
  const html = renderShell({
    betreff,
    preheader: `Dein Code: ${p.code}. Briefing und Produkte an einem Ort, ganz ohne Konto.`,
    kontext: koop,
    titel: 'Creator-Dashboard',
    inhalt,
    footer: [
      fallbackLink({ intro: 'Button funktioniert nicht? Kopiere diesen Link in deinen Browser:', url: p.link }),
      fussHinweis('Fragen? Antworte einfach auf diese E-Mail.'),
    ].join('\n'),
    imAuftragVon: MAIL_MARKE.firma,
    basisUrl: p.basisUrl,
  });
  return { betreff, html };
}
