// Reine Regeln der Creator-Anfrage (ADR 0086): Empfänger, Bündelung, Text, Status.
import { describe, it, expect } from 'vitest';
import {
  antwortGesperrt, antwortStatus, buendeln, mailVariablen, managementAdresse, nachfassenKandidat,
  prozessStatus, renderText, statusUpdates, vorausgewaehlt, zielFuerEintrag,
} from '../../supabase/functions/_shared/creator-anfrage/regeln.ts';
import { buildSourcingStatusUpdates, getSourcingStatus } from '../modules/creator-auswahl/sourcingStatusOptions.js';

function ctx(overrides = {}) {
  return {
    creators: {
      c1: { id: 'c1', vorname: 'Anna', nachname: 'Berg', mail: 'anna@creator.test' },
      c2: { id: 'c2', vorname: 'Ben', nachname: 'Kurz', mail: 'ben@creator.test' },
      c3: { id: 'c3', vorname: '', nachname: '', mail: '' },
    },
    creatorManagements: { c2: ['m-neu', 'm-alt'] },
    managements: {
      'm-neu': { id: 'm-neu', firmenname: 'Neu GmbH', email: 'neu@mgmt.test', anfrage_ansprechpartner_id: null },
      'm-alt': { id: 'm-alt', firmenname: 'Alt AG', email: 'alt@mgmt.test', anfrage_ansprechpartner_id: 'ap-alt' },
      'm-leer': { id: 'm-leer', firmenname: 'Leer', email: '' },
    },
    ansprechpartner: {
      'ap-alt': { id: 'ap-alt', vorname: 'Lea', nachname: 'Klein', email: 'lea@alt.test', management_id: 'm-alt' },
      'ap-fremd': { id: 'ap-fremd', vorname: 'Kim', email: 'kim@x.test', management_id: 'm-neu-nicht' },
      'ap-ohne': { id: 'ap-ohne', vorname: 'Ole', email: '', management_id: 'm-neu' },
    },
    ...overrides,
  };
}

describe('zielFuerEintrag', () => {
  it('nimmt das Management am Eintrag vor allem anderen', () => {
    const ziel = zielFuerEintrag({ id: 'i1', creator_id: 'c1', management_id: 'm-alt' }, ctx());
    expect(ziel).toMatchObject({ typ: 'management', managementId: 'm-alt', email: 'lea@alt.test', vorname: 'Lea', ansprechpartnerId: 'ap-alt' });
  });

  it('nimmt sonst das neueste aktive Management und bietet bei mehreren die Auswahl an', () => {
    const ziel = zielFuerEintrag({ id: 'i2', creator_id: 'c2' }, ctx());
    expect(ziel).toMatchObject({ typ: 'management', managementId: 'm-neu', email: 'neu@mgmt.test', managementOptionen: ['m-neu', 'm-alt'] });
    const gewaehlt = zielFuerEintrag({ id: 'i2', creator_id: 'c2' }, ctx(), { management: { i2: 'm-alt' } });
    expect(gewaehlt.managementId).toBe('m-alt');
    const fremd = zielFuerEintrag({ id: 'i2', creator_id: 'c2' }, ctx(), { management: { i2: 'm-leer' } });
    expect(fremd.managementId).toBe('m-neu');
  });

  it('schreibt ohne Management den Creator an, sonst die Mail am Eintrag', () => {
    expect(zielFuerEintrag({ id: 'i1', creator_id: 'c1', email: 'x@y.test' }, ctx()))
      .toMatchObject({ typ: 'creator', email: 'anna@creator.test', quelle: 'creator', name: 'Anna Berg', vorname: 'Anna' });
    expect(zielFuerEintrag({ id: 'i3', creator_id: 'c3', name: 'Cem Yilmaz', email: ' cem@eintrag.test ' }, ctx()))
      .toMatchObject({ typ: 'creator', email: 'cem@eintrag.test', quelle: 'eintrag', name: 'Cem Yilmaz', vorname: 'Cem' });
  });

  it('meldet ohne jede Adresse typ null, beim Management ohne Mail aber das Management', () => {
    expect(zielFuerEintrag({ id: 'i3', creator_id: 'c3', name: 'Cem' }, ctx())).toMatchObject({ typ: null, email: '' });
    expect(zielFuerEintrag({ id: 'i4', management_id: 'm-leer' }, ctx())).toMatchObject({ typ: 'management', email: '', managementId: 'm-leer' });
  });
});

describe('managementAdresse', () => {
  it('folgt der Wahl, fällt bei fremder oder leerer Person auf die allgemeine Mail zurück', () => {
    expect(managementAdresse('m-alt', ctx()).email).toBe('lea@alt.test');
    expect(managementAdresse('m-alt', ctx(), { ansprechpartner: { 'm-alt': '' } })).toMatchObject({ email: 'alt@mgmt.test', ansprechpartnerId: null });
    expect(managementAdresse('m-neu', ctx(), { ansprechpartner: { 'm-neu': 'ap-fremd' } }).email).toBe('neu@mgmt.test');
    expect(managementAdresse('m-neu', ctx(), { ansprechpartner: { 'm-neu': 'ap-ohne' } }).email).toBe('neu@mgmt.test');
  });
});

describe('buendeln', () => {
  it('fasst alle Einträge eines Managements in eine Mail und lässt Einträge ohne Adresse weg', () => {
    const c = ctx({ creatorManagements: { c1: ['m-neu'], c2: ['m-neu'] } });
    const items = [
      { id: 'i1', creator_id: 'c1' },
      { id: 'i2', creator_id: 'c2' },
      { id: 'i3', creator_id: 'c3', name: 'Ohne' },
      { id: 'i4', creator_id: 'c1', management_id: 'm-alt' },
    ];
    const zeilen = items.map((item) => ({ item, ziel: zielFuerEintrag(item, c), name: item.id }));
    const mails = buendeln([...zeilen, zeilen[0]]);
    expect(mails.map((m) => m.key)).toEqual(['management:m-neu', 'management:m-alt']);
    expect(mails[0].items.map((row) => row.id)).toEqual(['i1', 'i2']);
    expect(mails[0]).toMatchObject({ typ: 'management', creatorId: null, managementId: 'm-neu' });
  });

  it('schickt jedem Creator eine eigene Mail', () => {
    const items = [{ id: 'i1', creator_id: 'c1' }, { id: 'i9', creator_id: 'c1' }];
    const mails = buendeln(items.map((item) => ({ item, ziel: zielFuerEintrag(item, ctx()), name: 'Anna' })));
    expect(mails.map((m) => m.key)).toEqual(['item:i1', 'item:i9']);
    expect(mails[0]).toMatchObject({ typ: 'creator', creatorId: 'c1', email: 'anna@creator.test' });
  });
});

describe('Text', () => {
  const mail = (patch) => ({ key: 'k', typ: 'management', email: 'e', name: 'Studio', vorname: '', creatorId: null, managementId: 'm', ansprechpartnerId: null, items: [{ id: 'a', name: 'Anna' }, { id: 'b', name: 'Ben' }], ...patch });

  it('grüßt eine Management-Mail ohne Ansprechpartner mit „zusammen“ und listet die Creator', () => {
    const vars = mailVariablen(mail(), { casting: 'Sommer', mitarbeiter: 'Mia' });
    expect(vars).toMatchObject({ vorname: 'zusammen', briefing: 'Sommer', creator_liste: '- Anna\n- Ben', mitarbeiter: 'Mia' });
    expect(mailVariablen(mail({ vorname: 'Lea' }), {}).vorname).toBe('Lea');
    expect(mailVariablen(mail({ typ: 'creator', name: 'Anna Berg' }), {}).vorname).toBe('Anna Berg');
  });

  it('rendert Variablen und Bedingungsblöcke, Unbekanntes bleibt stehen', () => {
    const out = renderText('Hi {{vorname}}{{#marke}} für {{marke}}{{/marke}}{{#leer}} weg{{/leer}} {{fremd}}', { vorname: 'Anna', marke: 'Forge', leer: ' ' });
    expect(out).toBe('Hi Anna für Forge {{fremd}}');
  });
});

describe('Status', () => {
  it('liefert dieselben Updates wie die Statusspalte', () => {
    const now = '2026-11-26T10:00:00.000Z';
    for (const value of ['angefragt', 'in_verhandlung', 'absage']) {
      expect(statusUpdates(value, now)).toEqual(buildSourcingStatusUpdates(value, now));
    }
  });

  it('spiegelt getSourcingStatus für jede Flag-Kombination', () => {
    const flags = ['angefragt', 'in_verhandlung', 'preis_zugesagt', 'zusage', 'on_hold', 'gebucht', 'absage'];
    for (let mask = 0; mask < 2 ** flags.length; mask += 1) {
      const item = Object.fromEntries(flags.map((flag, i) => [flag, Boolean(mask & (1 << i))]));
      expect(prozessStatus(item)).toBe(getSourcingStatus(item));
    }
  });

  it('sperrt die Antwort erst über In Verhandlung hinaus', () => {
    expect(antwortGesperrt({ angefragt: true })).toBe(false);
    expect(antwortGesperrt({ in_verhandlung: true })).toBe(false);
    expect(antwortGesperrt({ absage: true })).toBe(false);
    for (const flag of ['preis_zugesagt', 'zusage', 'on_hold', 'gebucht']) expect(antwortGesperrt({ [flag]: true })).toBe(true);
  });

  it('übersetzt die Antwort in den Status', () => {
    expect(antwortStatus('interesse')).toBe('in_verhandlung');
    expect(antwortStatus('kein_interesse')).toBe('absage');
    expect(antwortStatus('x')).toBeNull();
  });
});

describe('Vorauswahl', () => {
  const ziel = { typ: 'creator', email: 'a@b.test', name: 'A', vorname: 'A' };

  it('wählt nur offene, nie angefragte, nicht abgelehnte Einträge mit Adresse', () => {
    expect(vorausgewaehlt({ id: 'i' }, ziel, false)).toBe(true);
    expect(vorausgewaehlt({ id: 'i' }, ziel, true)).toBe(false);
    expect(vorausgewaehlt({ id: 'i', abgelehnt: true }, ziel, false)).toBe(false);
    expect(vorausgewaehlt({ id: 'i', angefragt: true }, ziel, false)).toBe(false);
    expect(vorausgewaehlt({ id: 'i' }, { ...ziel, email: '' }, false)).toBe(false);
  });

  it('fasst nur Angefragte ohne Antwort nach', () => {
    expect(nachfassenKandidat({ angefragt: true }, true, false)).toBe(true);
    expect(nachfassenKandidat({ angefragt: true }, true, true)).toBe(false);
    expect(nachfassenKandidat({ angefragt: true }, false, false)).toBe(false);
    expect(nachfassenKandidat({ in_verhandlung: true }, true, false)).toBe(false);
    expect(nachfassenKandidat({ angefragt: true, abgelehnt: true }, true, false)).toBe(false);
  });
});
