import { describe, it, expect } from 'vitest';
import { anlegeStart, ohneRueckfragen } from '../modules/skripte/skriptRueckfragenStart.js';

const stub = (extra = {}) => ({ status: 'fragen', ...extra });

describe('ohneRueckfragen', () => {
  it('liest das Flag aus dem Generator-Payload', () => {
    expect(ohneRueckfragen(stub({
      prompt_kontext: { generator_payload: { ohne_rueckfragen: true } }
    }))).toBe(true);
    expect(ohneRueckfragen(stub({ prompt_kontext: { generator_payload: {} } }))).toBe(false);
    expect(ohneRueckfragen(stub())).toBe(false);
  });
});

describe('anlegeStart', () => {
  it('startet Rückfragen, solange der Schalter an ist und noch keine Runde läuft', () => {
    expect(anlegeStart({ skript: stub(), messages: [] })).toBe('fragen');
    expect(anlegeStart({
      skript: stub(),
      messages: [{ aktion: 'rueckfrage', inhalt: 'Wie lautet der CTA?' }]
    })).toBe(null);
  });

  it('schreibt direkt, wenn der Schalter aus ist und noch kein Job existiert', () => {
    const skript = stub({ prompt_kontext: { generator_payload: { ohne_rueckfragen: true } } });
    expect(anlegeStart({ skript, messages: [], job: null })).toBe('generieren');
  });

  it('beobachtet einen laufenden Job und startet keinen zweiten', () => {
    const skript = stub({ prompt_kontext: { ohne_rueckfragen: true } });
    expect(anlegeStart({ skript, job: { status: 'running' } })).toBe('beobachten');
    expect(anlegeStart({ skript, job: { status: 'pending' } })).toBe('beobachten');
  });

  it('zeigt einen fehlgeschlagenen oder abgebrochenen Job, ohne neu zu starten', () => {
    const skript = stub({ prompt_kontext: { generator_payload: { ohne_rueckfragen: true } } });
    expect(anlegeStart({ skript, job: { status: 'error' } })).toBe('fehler');
    expect(anlegeStart({ skript, job: { status: 'cancelled' } })).toBe('fehler');
  });

  it('übernimmt einen fertigen Job statt neu zu generieren', () => {
    const skript = stub({ prompt_kontext: { generator_payload: { ohne_rueckfragen: true } } });
    expect(anlegeStart({ skript, job: { status: 'done' } })).toBe('fertig');
  });

  it('tut nichts, wenn das Skript kein Stub mehr ist', () => {
    expect(anlegeStart({
      skript: { status: 'entwurf', prompt_kontext: { generator_payload: { ohne_rueckfragen: true } } }
    })).toBe(null);
  });
});