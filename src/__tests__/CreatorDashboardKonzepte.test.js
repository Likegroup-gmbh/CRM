// Creator-Dashboard · Konzepte: Zustand einer Einreichung in Creator-Sprache, Liste, Prüfen eines neuen
// Konzepts (Edge Function), Drawer-Felder und Ansehen, Hook-Alternativen beim Anlegen im CRM.
import { describe, it, expect } from 'vitest';
import {
  konzeptListe, konzeptZustand, pruefeKonzept
} from '../../supabase/functions/creator-dashboard/konzeptAnsicht.ts';
import {
  ansichtAbschnitte, konzeptAbschnitte, pflichtErfuellt, urlFehler
} from '../modules/creator-dashboard/dashboardKonzepteModell.js';
import { buildKonzeptItemInsert } from '../modules/strategie/KonzeptEinreichungDrawer.js';
import { KONZEPT_ABSCHNITTE, nurDashboard } from '../modules/einladung/konzeptSheet.js';

const STUECKE = [
  { id: 'v1', position: 1, strategie_item_id: 'idee-1' },
  { id: 'v2', position: 2, strategie_item_id: null },
];

const einreichung = (id, status, formData, extra = {}) => ({
  id, status, payload: { formData }, created_at: `2026-12-0${id.length}T10:00:00Z`,
  strategie_item_id: null, rueckmeldung: null, ...extra,
});

const GUELTIG = { arbeitstitel: 'Bonusheft-Check', idee: 'Ich zeige mein Bonusheft', hook: 'Mein Heft ist voll', ablauf: 'Zahnarzt, Rechnung, CTA' };

describe('konzeptZustand', () => {
  it('offen ist eingereicht, verworfen abgelehnt', () => {
    expect(konzeptZustand({ status: 'offen' }, null)).toBe('eingereicht');
    expect(konzeptZustand({ status: 'verworfen' }, null)).toBe('abgelehnt');
  });

  it('angelegt folgt der Entscheidung an der Videoidee', () => {
    const idee = (skript_freigabe, nicht_umsetzen) => ({ id: 'i', skript_freigabe, nicht_umsetzen });
    expect(konzeptZustand({ status: 'angelegt' }, idee(false, false))).toBe('abstimmung');
    expect(konzeptZustand({ status: 'angelegt' }, idee(true, false))).toBe('freigegeben');
    expect(konzeptZustand({ status: 'angelegt' }, idee(false, true))).toBe('abgelehnt');
    expect(konzeptZustand({ status: 'angelegt' }, null)).toBe('abstimmung');
  });
});

describe('konzeptListe', () => {
  it('neueste zuerst, Titel aus Arbeitstitel, Idee als Unterzeile', () => {
    const liste = konzeptListe([
      einreichung('a', 'offen', { arbeitstitel: 'Alt', idee: 'Idee A' }),
      einreichung('bb', 'offen', { idee: 'Nur Idee' }),
    ], [], STUECKE);
    expect(liste.map((k) => k.titel)).toEqual(['Nur Idee', 'Alt']);
    expect(liste[0].kurz).toBe('');
    expect(liste[1].kurz).toBe('Idee A');
  });

  it('Rückmeldung nur, wenn abgelehnt', () => {
    const liste = konzeptListe([
      einreichung('a', 'verworfen', GUELTIG, { rueckmeldung: 'Zu nah am Angle' }),
      einreichung('bb', 'offen', GUELTIG, { rueckmeldung: 'intern' }),
    ], [], STUECKE);
    expect(liste.find((k) => k.id === 'a').rueckmeldung).toBe('Zu nah am Angle');
    expect(liste.find((k) => k.id === 'bb').rueckmeldung).toBeNull();
  });

  it('Content-Stück: gewählt, sonst das Video der angelegten Idee', () => {
    const [gewaehlt, verknuepft, keins] = konzeptListe([
      einreichung('aaa', 'offen', { ...GUELTIG, kooperation_video_id: 'v2', content_stueck: 'Video 2' }),
      einreichung('aa', 'angelegt', GUELTIG, { strategie_item_id: 'idee-1' }),
      einreichung('a', 'offen', GUELTIG),
    ], [{ id: 'idee-1', skript_freigabe: true, nicht_umsetzen: false }], STUECKE);
    expect(gewaehlt.contentStueck).toBe('Video 2');
    expect(verknuepft.contentStueck).toBe('Video 1');
    expect(verknuepft.zustand).toBe('freigegeben');
    expect(keins.contentStueck).toBeNull();
  });

  it('das Sheet enthält keine internen Werte', () => {
    const [k] = konzeptListe([einreichung('a', 'offen', { ...GUELTIG, kooperation_video_id: 'v1', fremd: 'x' })], [], STUECKE);
    expect(Object.keys(k.sheet)).not.toContain('kooperation_video_id');
    expect(Object.keys(k.sheet)).not.toContain('fremd');
    expect(k.sheet.content_stueck).toBe('Video 1');
  });
});

describe('pruefeKonzept', () => {
  it('verlangt Arbeitstitel, Idee, Hook und Ablauf', () => {
    expect(pruefeKonzept({ ...GUELTIG, arbeitstitel: '' }, STUECKE)).toEqual({ fehler: 'Bitte einen Arbeitstitel eintragen.' });
    expect(pruefeKonzept({ ...GUELTIG, hook: '' }, STUECKE)).toEqual({ fehler: 'Bitte den Einstieg / Hook beschreiben.' });
    expect(pruefeKonzept(GUELTIG, STUECKE)).toHaveProperty('formData.ablauf', GUELTIG.ablauf);
  });

  it('übernimmt Hook-Alternativen, das Content-Stück setzt der Server', () => {
    const ok = pruefeKonzept({ ...GUELTIG, hook_alternative_1: 'Anders', content_stueck: 'Video 9', kooperation_video_id: 'v2' }, STUECKE);
    expect(ok.formData).toMatchObject({ hook_alternative_1: 'Anders', kooperation_video_id: 'v2', content_stueck: 'Video 2' });
    expect(pruefeKonzept({ ...GUELTIG, content_stueck: 'Video 9' }, STUECKE).formData.content_stueck).toBeUndefined();
  });

  it('fremdes Content-Stück ist ein Fehler', () => {
    expect(pruefeKonzept({ ...GUELTIG, kooperation_video_id: 'fremd' }, STUECKE)).toHaveProperty('fehler');
  });
});

describe('Drawer „Konzept einreichen“', () => {
  it('Marke steht in der Frage, Pflicht wie in der Edge Function', () => {
    const felder = konzeptAbschnitte('DA Direkt').flatMap((a) => a.felder);
    expect(felder.find((f) => f.name === 'marke_integration').label).toBe('Wie kommt DA Direkt vor?');
    expect(pflichtErfuellt(GUELTIG)).toBe(true);
    expect(pflichtErfuellt({ ...GUELTIG, ablauf: 'ab' })).toBe(false);
  });

  it('prüft Links', () => {
    expect(urlFehler({ eigenes_video_url: 'tiktok.com/x' })).toMatch(/https/);
    expect(urlFehler({ eigenes_video_url: 'https://tiktok.com/x' })).toBeNull();
  });

  it('Ansehen zeigt nur Gefülltes, Webformular-Felder mit ihrem Label', () => {
    const abschnitte = ansichtAbschnitte({ ...GUELTIG, eigenes_video_url: 'https://a.de/v', eigenes_video_relevanz: 'Gleicher Look' }, 'X');
    expect(abschnitte.map((a) => a.titel)).toEqual(['01 · Idee', '02 · Einstieg / Hook', '03 · Ablauf mit CTA', '04 · Marke']);
    const marke = abschnitte[3].felder;
    expect(marke[0]).toEqual({ label: 'Eigenes Video', wert: 'https://a.de/v', link: true });
    expect(marke[1].wert).toBe('Gleicher Look');
  });
});

describe('CRM', () => {
  it('Hook-Alternativen werden Hook-Varianten der Videoidee', () => {
    const eingabe = { titel: 'T', hook: 'H', ablauf: 'A', kurzbeschreibung: 'K' };
    const insert = buildKonzeptItemInsert({
      strategieId: 's1', sortierung: 0, eingabe, einreichungId: 'e1',
      formData: { hook_alternative_1: 'Erste', hook_alternative_2: ' ' },
    });
    expect(insert.hook_varianten).toEqual(['Erste']);
    expect(buildKonzeptItemInsert({ strategieId: 's1', sortierung: 0, eingabe, einreichungId: 'e1' })).not.toHaveProperty('hook_varianten');
  });

  it('das öffentliche Webformular zeigt die Dashboard-Felder nicht', () => {
    const sichtbar = KONZEPT_ABSCHNITTE.flatMap((a) => a.felder || a.gruppen.flatMap((g) => g.felder)).filter((n) => !nurDashboard(n));
    expect(sichtbar).not.toContain('hook_alternative_1');
    expect(sichtbar).not.toContain('content_stueck');
    expect(sichtbar).toContain('hook');
  });
});
