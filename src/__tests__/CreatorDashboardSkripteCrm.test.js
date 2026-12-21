import { describe, it, expect } from 'vitest';
import { rueckfrageAutor } from '../modules/skripte/SkriptRueckfragenService.js';
import { rueckfragenZaehlerHtml, statusMitRueckfragenHtml } from '../modules/skripte/skriptRueckfragenZaehler.js';

const koop = { creator: { vorname: 'Michelle', nachname: 'Veliu' } };

describe('Rückfragen im CRM', () => {
  it('nennt den Creator, bei einem Management mit dem Creator dahinter', () => {
    expect(rueckfrageAutor({ author_name: 'Michelle Veliu', kooperation: koop })).toBe('Michelle Veliu');
    expect(rueckfrageAutor({ author_name: 'Lisa', kooperation: koop })).toBe('Lisa für Michelle Veliu');
    expect(rueckfrageAutor({ author_name: '', kooperation: koop })).toBe('Michelle Veliu');
    expect(rueckfrageAutor({})).toBe('Creator');
  });

  it('zeigt den Zähler nur bei offenen Rückfragen', () => {
    expect(rueckfragenZaehlerHtml({ rueckfragen_offen: 0 })).toBe('');
    expect(rueckfragenZaehlerHtml({ rueckfragen_offen: 1 })).toContain('1 Rückfrage<');
    expect(rueckfragenZaehlerHtml({ rueckfragen_offen: 3 })).toContain('3 Rückfragen');
    expect(statusMitRueckfragenHtml('<b>S</b>', {})).toBe('<b>S</b>');
    expect(statusMitRueckfragenHtml('<b>S</b>', { rueckfragen_offen: 2 })).toMatch(/<b>S<\/b><span/);
  });
});
