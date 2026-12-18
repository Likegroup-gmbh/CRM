// Creator-Dashboard · Vertrag: welcher Vertrag, welcher Zustand (Edge Function), Texte und
// Details im Tab (Paper 03 · Vertrag), Tabs der Kooperation.
import { describe, it, expect } from 'vitest';
import {
  anlieferung, gebuchterContent, vertragAnsicht, vertragOffen, vertragZustand, waehleVertrag, zahlungszielText
} from '../../supabase/functions/creator-dashboard/vertragAnsicht.ts';
import {
  dateiUnterzeile, vertragDetails, vertragZustandTexte
} from '../modules/creator-dashboard/dashboardVertragModell.js';
import { gueltigerTab, kooperationsNav } from '../modules/creator-dashboard/dashboardKooperationKopf.js';
import { pruefePdf } from '../modules/creator-dashboard/dashboardVertrag.js';

const vertrag = (extra = {}) => ({
  id: 'v1', name: 'Vertrag Michelle', typ: 'UGC', status: 'gesendet', is_draft: false,
  created_at: '2026-11-02T10:00:00Z', updated_at: '2026-11-03T10:00:00Z',
  anzahl_videos: 4, anzahl_fotos: 0, anzahl_storys: 0, anzahl_reels: 0, anzahl_feed_posts: 0,
  rohmaterial_enthalten: true, untertitel: false, lieferung_art: 'raw_cut', korrekturschleifen: 1,
  zahlungsziel: '30_tage', content_deadline: '2026-12-20', ehg_felder: null, datei_url: 'https://x/v.pdf',
  eingereicht_path: null, eingereicht_am: null, dropbox_file_path: null, unterschriebener_vertrag_path: null,
  bestaetigt_am: null, zurueckgewiesen_am: null, zurueckgewiesen_grund: null, dashboard_heruntergeladen_am: null,
  ...extra
});

describe('waehleVertrag', () => {
  it('zeigt keinen Entwurf, keinen abgelehnten und keinen ohne PDF', () => {
    expect(waehleVertrag([
      vertrag({ id: 'a', is_draft: true }),
      vertrag({ id: 'b', status: 'abgelehnt' }),
      vertrag({ id: 'c', datei_url: null }),
      vertrag({ id: 'd', status: 'entwurf' })
    ])).toBeNull();
  });

  it('nimmt den am weitesten gediehenen, bei Gleichstand den neuesten', () => {
    expect(waehleVertrag([vertrag({ id: 'a' }), vertrag({ id: 'b', status: 'unterschrieben' })]).id).toBe('b');
    expect(waehleVertrag([
      vertrag({ id: 'alt', created_at: '2026-01-01T00:00:00Z' }),
      vertrag({ id: 'neu', created_at: '2026-06-01T00:00:00Z' })
    ]).id).toBe('neu');
  });
});

describe('vertragZustand', () => {
  it('leitet den Zustand aus Status und Rückmeldung ab', () => {
    expect(vertragZustand(vertrag())).toBe('herunterladen');
    expect(vertragZustand(vertrag({ dashboard_heruntergeladen_am: '2026-12-08T09:00:00Z' }))).toBe('unterschreiben');
    expect(vertragZustand(vertrag({ zurueckgewiesen_grund: 'Seite 3 fehlt' }))).toBe('erneut');
    expect(vertragZustand(vertrag({ status: 'zur_pruefung' }))).toBe('pruefung');
    expect(vertragZustand(vertrag({ status: 'unterschrieben' }))).toBe('unterschrieben');
  });

  it('ist nur beim Herunterladen, Unterschreiben und erneut Hochladen offen', () => {
    expect(['herunterladen', 'unterschreiben', 'erneut', 'pruefung', 'unterschrieben'].map(vertragOffen))
      .toEqual([true, true, true, false, false]);
  });
});

describe('vertragAnsicht', () => {
  it('nennt UGC-Videos so und lässt leere Mengen weg', () => {
    expect(gebuchterContent(vertrag({ anzahl_reels: 2 }))).toEqual([
      { art: 'UGC-Video', anzahl: 4 }, { art: 'Reel', anzahl: 2 }
    ]);
    expect(gebuchterContent(vertrag({ typ: 'Influencer Kooperation' }))[0].art).toBe('Video');
  });

  it('liest Anlieferung aus dem EHG-Vertrag und Zahlungsziel als Text', () => {
    expect(anlieferung(vertrag({ ehg_felder: { technische_vorgaben: 'Anlieferung in 9:16 und 4:5' } }))).toBe('9:16 und 4:5');
    expect(anlieferung(vertrag())).toBeNull();
    expect(zahlungszielText('30_tage')).toBe('30 Tage');
    expect(zahlungszielText(null)).toBeNull();
  });

  it('zeigt die Rückmeldung nur beim erneut Hochladen', () => {
    const a = vertragAnsicht(vertrag({ zurueckgewiesen_grund: 'Seite 3 fehlt', zurueckgewiesen_am: '2026-12-08T09:00:00Z' }));
    expect(a.zustand).toBe('erneut');
    expect(a.rueckmeldung).toEqual({ text: 'Seite 3 fehlt', am: '2026-12-08T09:00:00Z' });
    expect(a.datei).toBeNull();
  });

  it('nennt die eingereichte bzw. unterschriebene Datei', () => {
    const p = vertragAnsicht(vertrag({ status: 'zur_pruefung', eingereicht_path: '/A/Vertraege/unterschrieben.pdf', eingereicht_am: '2026-12-08T13:20:00Z' }));
    expect(p.datei).toEqual({ name: 'unterschrieben.pdf', am: '2026-12-08T13:20:00Z' });
    const u = vertragAnsicht(vertrag({ status: 'unterschrieben', dropbox_file_path: '/A/fertig.pdf', bestaetigt_am: '2026-12-09T08:00:00Z' }));
    expect(u.datei).toEqual({ name: 'fertig.pdf', am: '2026-12-09T08:00:00Z' });
  });

  it('kennt Untertitel nur bei UGC', () => {
    expect(vertragAnsicht(vertrag()).untertitel).toBe(false);
    expect(vertragAnsicht(vertrag({ typ: 'Influencer Kooperation' })).untertitel).toBeNull();
  });
});

describe('Tab Vertrag im Dashboard', () => {
  it('hat Texte aus Paper je Zustand', () => {
    expect(vertragZustandTexte('unterschreiben').pille).toEqual({ text: 'Du bist dran', ton: 'warnung' });
    expect(vertragZustandTexte('pruefung').titel).toBe('Wir prüfen deine Unterschrift');
    expect(vertragZustandTexte('erneut').upload.knopf).toBe('Erneut hochladen');
    expect(vertragZustandTexte('unterschrieben').upload).toBeNull();
  });

  it('zeigt vor dem Download den Knopf, Schritt 1 aktiv und den Upload darunter', () => {
    const t = vertragZustandTexte('herunterladen');
    expect(t.titel).toBe('Lade deinen Vertrag herunter');
    expect(t.schritte).toEqual(['aktiv', 'offen', 'offen']);
    expect(t.herunterladen).toBe(true);
    expect(t.upload.knopf).toBe('PDF auswählen');
    expect(vertragZustandTexte('unterschreiben').herunterladen).toBeUndefined();
  });

  it('schreibt die Unterzeile der Datei-Karte', () => {
    expect(dateiUnterzeile({ zustand: 'pruefung', datei: { name: 'a.pdf', am: '2026-12-08T13:20:00' } }))
      .toBe('Hochgeladen am 08.12.2026 um 13:20 Uhr');
    expect(dateiUnterzeile({ zustand: 'unterschrieben', datei: { name: 'a.pdf', am: '2026-12-09T08:00:00' } }))
      .toBe('Bestätigt am 09.12.2026');
  });

  it('baut die Vertragsdetails und lässt Leeres weg', () => {
    const d = vertragDetails(vertragAnsicht(vertrag()));
    expect(d.untertitel).toBe('Vertrag Michelle · vom 02.11.2026');
    expect(d.gebucht.map((z) => [z.label, z.wert])).toEqual([
      ['UGC-Video', '4 Stück'], ['Rohmaterial', 'enthalten'], ['Content-Abgabe', '20.12.2026']
    ]);
    expect(d.konditionen.map((z) => z.label)).toEqual(['Lieferart', 'Untertitel', 'Korrekturschleifen', 'Zahlungsziel']);
  });

  it('nimmt nur PDFs bis 20 MB', () => {
    expect(pruefePdf({ name: 'v.pdf', size: 1000 })).toBeNull();
    expect(pruefePdf({ name: 'v.docx', size: 1000 })).toBe('Dieser Dateityp ist hier nicht erlaubt');
    expect(pruefePdf({ name: 'v.PDF', size: 21 * 1024 * 1024 })).toBe('Datei zu groß');
  });
});

describe('Tabs der Kooperation', () => {
  const tabs = [{ key: 'briefing', label: 'Briefing', zahl: 0 }, { key: 'vertrag', label: 'Vertrag', zahl: 1 }];

  it('zeigt den Zähler nur, wo der Creator dran ist', () => {
    const html = kooperationsNav(tabs, 'vertrag');
    expect(html.match(/cdash-nav__zahl/g)).toHaveLength(1);
    expect(html).toContain('data-tab="vertrag" aria-current="page"');
  });

  it('fällt auf Briefing zurück, wenn es den Tab nicht gibt', () => {
    expect(gueltigerTab(tabs, 'vertrag')).toBe('vertrag');
    expect(gueltigerTab(tabs, 'rechnungen')).toBe('briefing');
    expect(gueltigerTab(tabs, null)).toBe('briefing');
  });
});
