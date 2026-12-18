// Creator-Dashboard (ADR 0105): Briefing-Spalten, Sitzung und Zugangsmail der Edge Function.
import { describe, it, expect } from 'vitest';
import { BRIEFING_SPALTEN } from '../modules/briefing/briefingSpalten.js';
import { DASHBOARD_BRIEFING_SPALTEN } from '../../supabase/functions/creator-dashboard/briefingSpalten.ts';
import { SITZUNG_TTL_SEC, pruefeSitzung, signSitzung } from '../../supabase/functions/creator-dashboard/sitzung.ts';
import { MAIL_COLORS } from '../../supabase/functions/_shared/mail/tokens.ts';
import { dashboardZugangMail } from '../../supabase/functions/_shared/mail/index.ts';

const liste = (s) => String(s).split(',').map(x => x.trim()).filter(Boolean);

describe('Briefing-Spalten des Dashboards', () => {
  it('entsprechen der Kundenliste ohne Personas', () => {
    const kunde = liste(BRIEFING_SPALTEN).filter(s => s !== 'persona_ids');
    expect(liste(DASHBOARD_BRIEFING_SPALTEN)).toEqual(kunde);
  });

  it('enthalten keine Personas und kein *', () => {
    const spalten = liste(DASHBOARD_BRIEFING_SPALTEN);
    expect(spalten).not.toContain('persona_ids');
    expect(spalten).not.toContain('*');
  });
});

describe('Sitzung', () => {
  const SECRET = 'test-secret';
  const JETZT = Date.UTC(2027, 0, 1);

  it('gilt für den Zugang und trägt den Namen', async () => {
    const s = await signSitzung('zid-1', 'Lea Brandt', SECRET, JETZT);
    expect(await pruefeSitzung(s, 'zid-1', SECRET, JETZT)).toEqual({ name: 'Lea Brandt' });
  });

  it('gilt nicht für einen anderen Zugang, ein anderes Secret oder verändert', async () => {
    const s = await signSitzung('zid-1', 'Lea', SECRET, JETZT);
    expect(await pruefeSitzung(s, 'zid-2', SECRET, JETZT)).toBeNull();
    expect(await pruefeSitzung(s, 'zid-1', 'anderes', JETZT)).toBeNull();
    expect(await pruefeSitzung(`x${s}`, 'zid-1', SECRET, JETZT)).toBeNull();
    expect(await pruefeSitzung('', 'zid-1', SECRET, JETZT)).toBeNull();
  });

  it('läuft nach 30 Tagen ab', async () => {
    const s = await signSitzung('zid-1', 'Lea', SECRET, JETZT);
    expect(SITZUNG_TTL_SEC).toBe(30 * 24 * 60 * 60);
    expect(await pruefeSitzung(s, 'zid-1', SECRET, JETZT + (SITZUNG_TTL_SEC - 60) * 1000)).not.toBeNull();
    expect(await pruefeSitzung(s, 'zid-1', SECRET, JETZT + (SITZUNG_TTL_SEC + 60) * 1000)).toBeNull();
  });
});

describe('Mail Dashboard-Zugang', () => {
  const LINK = 'https://likebase.example/c/abc';

  it('nennt Kooperation, Code und Link in Du-Form', () => {
    const { betreff, html } = dashboardZugangMail({
      art: 'creator', anrede: 'Julia', kooperation: 'DA Direkt Q3', absenderName: 'Marc', code: '482917', link: LINK
    });
    expect(betreff).toBe('Creator-Dashboard: DA Direkt Q3');
    expect(html).toContain('Hallo Julia,');
    expect(html).toContain('482917');
    expect(html).toContain('Creator-Dashboard öffnen');
    expect(html.split(LINK).length - 1).toBeGreaterThanOrEqual(2);
  });

  it('nennt dem Management den Creator', () => {
    const { html } = dashboardZugangMail({
      art: 'management', kooperation: 'DA Direkt Q3', creatorName: 'Jessica Haller', absenderName: 'Marc', code: '111111', link: LINK
    });
    expect(html).toContain('von Jessica Haller');
  });

  it('nutzt nur Farben aus tokens.ts', () => {
    const erlaubt = new Set(Object.values(MAIL_COLORS).map(hex => String(hex).toLowerCase()));
    const { html } = dashboardZugangMail({ art: 'creator', absenderName: '', code: '123456', link: LINK });
    for (const hex of html.match(/#[0-9a-fA-F]{6}\b/g) || []) expect(erlaubt.has(hex.toLowerCase()), `${hex} fehlt in tokens.ts`).toBe(true);
  });
});
