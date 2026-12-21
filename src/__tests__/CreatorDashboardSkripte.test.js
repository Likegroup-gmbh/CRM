// Creator-Dashboard · Skripte: welche Skripte der Creator sieht, Rückfragen (Edge Function),
// Lese-Ansicht mit Regieanweisungen und das Wiederfinden einer Stelle im Text.
import { describe, it, expect } from 'vitest';
import {
  oeffentlicheBloecke, pruefeRueckfrage, rueckfragenAnsicht, skriptListe
} from '../../supabase/functions/creator-dashboard/skriptAnsicht.ts';
import {
  absaetze, laengeText, regieTeile, skriptKicker, skriptLesenHtml
} from '../modules/creator-dashboard/dashboardSkriptLesen.js';
import { stelleIn } from '../modules/creator-dashboard/dashboardSkriptStelle.js';
import { initialen, verlaufHtml } from '../modules/creator-dashboard/dashboardSkriptRueckfragen.js';

const skript = (id, status = 'freigegeben', extra = {}) => ({ id, titel: `Skript ${id}`, status, video_laenge: '15-20', ...extra });

describe('skriptListe', () => {
  it('zeigt nur freigegebene Skripte, je Skript einmal mit allen Video-Nummern', () => {
    const liste = skriptListe([
      { position: 4, skript: skript('b') },
      { position: 3, skript: skript('a') },
      { position: 5, skript: skript('a') },
      { position: 6, skript: skript('c', 'entwurf') },
      { position: 7, skript: null },
    ]);
    expect(liste.map((s) => [s.id, s.videos])).toEqual([['a', [3, 5]], ['b', [4]]]);
    expect(liste[0].laenge).toBe('15-20');
  });
});

describe('oeffentlicheBloecke', () => {
  it('lässt interne Blöcke weg', () => {
    expect(oeffentlicheBloecke([{ id: '1', typ: 'absatz' }, { id: '2', typ: 'absatz', intern: true }])).toEqual([{ id: '1', typ: 'absatz' }]);
    expect(oeffentlicheBloecke(null)).toBeNull();
  });
});

describe('pruefeRueckfrage', () => {
  it('verlangt Text und begrenzt die Länge', () => {
    expect(pruefeRueckfrage({ text: '  ' })).toEqual({ fehler: 'Bitte schreib deine Rückfrage.' });
    expect('fehler' in pruefeRueckfrage({ text: 'x'.repeat(2001) })).toBe(true);
  });

  it('übernimmt Sektion und Visuell nur mit Zitat', () => {
    expect(pruefeRueckfrage({ text: 'Frage', sektion: 'hook', istVisuell: true }))
      .toEqual({ text: 'Frage', zitat: null, sektion: null, istVisuell: false });
    expect(pruefeRueckfrage({ text: 'Frage', zitat: ' Spargesetz ', sektion: 'hauptteil', istVisuell: true }))
      .toEqual({ text: 'Frage', zitat: 'Spargesetz', sektion: 'hauptteil', istVisuell: true });
    expect(pruefeRueckfrage({ text: 'Frage', zitat: 'Freier Block', sektion: 'kaputt' }))
      .toEqual({ text: 'Frage', zitat: 'Freier Block', sektion: null, istVisuell: false });
  });
});

describe('rueckfragenAnsicht', () => {
  it('hängt Antworten an ihre Rückfrage und nennt nur „LikeBase-Team“', () => {
    const rows = [
      { id: 'a1', parent_id: 'r1', sektion: null, ist_visuell: false, selektion_text: null, inhalt: 'Ja, passt.', author_name: null, created_by: 'u1', created_at: '2026-12-04T11:00:00Z', erledigt_at: null },
      { id: 'r1', parent_id: null, sektion: 'hauptteil', ist_visuell: false, selektion_text: 'Spargesetz', inhalt: 'Darf ich?', author_name: 'Michelle Veliu', created_by: null, created_at: '2026-12-04T10:00:00Z', erledigt_at: null },
    ];
    expect(rueckfragenAnsicht(rows)).toEqual([{
      id: 'r1', sektion: 'hauptteil', istVisuell: false, zitat: 'Spargesetz', text: 'Darf ich?', name: 'Michelle Veliu',
      am: '2026-12-04T10:00:00Z', erledigt: false,
      antworten: [{ id: 'a1', text: 'Ja, passt.', name: 'LikeBase-Team', am: '2026-12-04T11:00:00Z' }],
    }]);
  });
});

describe('regieTeile', () => {
  it('teilt an Regieanweisungen und fasst gleiche Folgen zusammen', () => {
    const md = '**Talking Head:**\nDie Krankenkassen zahlen weniger.\n\n**Talking Head:**\nDas Spargesetz senkt den Zuschuss.\n\n**Voiceover:**\nMeine Versicherung übernimmt.';
    expect(regieTeile(md)).toEqual([
      { regie: 'Talking Head', absaetze: ['Die Krankenkassen zahlen weniger.', 'Das Spargesetz senkt den Zuschuss.'] },
      { regie: 'Voiceover', absaetze: ['Meine Versicherung übernimmt.'] },
    ]);
  });

  it('behandelt „Voice Over“ und „Voiceover“ als dieselbe Anweisung und Text ohne Anweisung', () => {
    expect(regieTeile('**Voice Over:**\nA\n**Voiceover:**\nB').map((t) => t.regie)).toEqual(['Voice Over']);
    expect(regieTeile('Nur Text')).toEqual([{ regie: null, absaetze: ['Nur Text'] }]);
    expect(regieTeile('')).toEqual([]);
  });

  it('nimmt Text hinter der Anweisung in derselben Zeile mit', () => {
    expect(regieTeile('**CTA:** Jetzt sichern!')).toEqual([{ regie: 'CTA', absaetze: ['Jetzt sichern!'] }]);
  });
});

describe('Lese-Ansicht', () => {
  it('Länge und Kicker', () => {
    expect(laengeText('15-20')).toBe('15–20 Sek.');
    expect(laengeText('30 Sekunden')).toBe('30 Sekunden');
    expect(laengeText(null)).toBe('');
    expect(skriptKicker({ videos: [1], laenge: '15-25' })).toBe('Video 1 · 15–25 Sek.');
    expect(skriptKicker({ videos: [1, 3], laenge: null })).toBe('Video 1, 3');
    expect(absaetze('a\n\n\nb\nc')).toEqual(['a', 'b\nc']);
  });

  it('zeigt Abschnitte mit Regie, „Was zu sehen ist“ und Hook-Varianten', () => {
    const html = skriptLesenHtml({
      titel: 'Zahnersatz', hook: '**Talking Head:**\nEr kriegt seinen Snack.', hauptteil: 'Text', cta: '',
      hook_visuell: 'Creator mit Hund', hook_variante_1: 'Variante eins', hook_variante_2: '', dokument_bloecke: null,
    }, { videos: [1], laenge: '15-25' });
    expect(html).toContain('Video 1 · 15–25 Sek.');
    expect(html).toContain('<span class="cdash-skript__sektion">Hook</span>');
    expect(html).toContain('<span class="cdash-skript__regie">Talking Head</span>');
    expect(html).toContain('Was zu sehen ist');
    expect(html).toContain('data-sektion="hook" data-visuell');
    expect(html).toContain('Variante eins');
    expect(html).not.toContain('>CTA<');
  });
});

describe('stelleIn', () => {
  it('findet ein Zitat über Textstücke hinweg, Leerraum zählt nicht', () => {
    const texte = ['Die Krankenkassen zahlen.', 'Das Spar', 'gesetz senkt'];
    expect(stelleIn(texte, 'Spargesetz')).toEqual({ start: { i: 1, offset: 4 }, ende: { i: 2, offset: 6 } });
    expect(stelleIn(texte, 'zahlen. Das')).toEqual({ start: { i: 0, offset: 18 }, ende: { i: 1, offset: 3 } });
    expect(stelleIn(texte, 'fehlt')).toBeNull();
    expect(stelleIn(texte, '  ')).toBeNull();
  });
});

describe('Rückfragen-Verlauf', () => {
  it('nennt eigene Rückfragen „Du“ und macht nur Rückfragen mit Zitat anklickbar', () => {
    const html = verlaufHtml([
      { id: 'r1', zitat: 'Spargesetz', text: 'Darf ich?', name: 'Michelle Veliu', am: '2026-12-04T10:00:00Z', erledigt: false, antworten: [] },
      { id: 'r2', zitat: null, text: 'Allgemein', name: 'Lisa Manager', am: '2026-12-04T10:00:00Z', erledigt: true, antworten: [] },
    ], 'Michelle Veliu');
    expect(html).toContain('<span class="cdash-frage__name">Du</span>');
    expect(html).toContain('<span class="cdash-frage__name">Lisa Manager</span>');
    expect(html).toMatch(/class="cdash-frage is-stelle" data-frage="r1"/);
    expect(html).toMatch(/class="cdash-frage is-erledigt" data-frage="r2"/);
    expect(initialen('Michelle Veliu')).toBe('MV');
    expect(initialen('')).toBe('?');
  });
});
