// Creator-Dashboard im CRM (ADR 0105): Empfänger im Freischalten-Dialog und Menüeintrag.
import { describe, it, expect, beforeEach } from 'vitest';
import { empfaengerOptionen } from '../modules/creator-dashboard/crm/dashboardFreischaltenDialog.js';
import { dashboardMenuItem, merkeFreigabe } from '../modules/creator-dashboard/crm/dashboardFreigaben.js';
import { GLOBAL_ACTIONS } from '../core/ActionsDropdownHandlers.js';

const nachId = (liste) => Object.fromEntries(liste.map(o => [o.id, o]));

describe('Empfänger im Freischalten-Dialog', () => {
  it('sperrt Creator ohne Mail und fehlendes Management', () => {
    const o = nachId(empfaengerOptionen({ creatorName: 'Julia Lass', creatorMail: null, management: null }));
    expect(o.creator.aus).toBe(true);
    expect(o.creator.text).toBe('Für Julia ist keine E-Mail hinterlegt');
    expect(o.management.aus).toBe(true);
    expect(o.management.text).toBe('Für Julia ist kein Management hinterlegt');
    expect(o.link.aus).toBe(false);
  });

  it('bietet Creator und Management mit Adresse an', () => {
    const o = nachId(empfaengerOptionen({
      creatorName: 'Julia Lass', creatorMail: 'julia@test.de', management: { name: 'heyhey.', email: 'team@heyhey.test' }
    }));
    expect(o.creator).toMatchObject({ aus: false, titel: 'An Julia Lass senden' });
    expect(o.management).toMatchObject({ aus: false, text: 'Mail an heyhey. (team@heyhey.test)' });
  });

  it('sperrt ein Management ohne Mail', () => {
    const o = nachId(empfaengerOptionen({ creatorName: 'J', creatorMail: 'j@t.de', management: { name: 'M', email: null } }));
    expect(o.management.aus).toBe(true);
  });
});

describe('Menüeintrag in der Kooperationstabelle', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('wechselt nach dem Freischalten auf Sperren, auch im schon gerenderten Menü', () => {
    expect(dashboardMenuItem('kamp-1', 'koop-1')).toContain('data-action="dashboard-freischalten"');
    document.body.innerHTML = dashboardMenuItem('kamp-1', 'koop-1');
    merkeFreigabe('kamp-1', 'koop-1', true);
    expect(document.querySelector('[data-action]').dataset.action).toBe('dashboard-sperren');
    expect(document.body.textContent).toContain('Im Creator-Dashboard sperren');
    merkeFreigabe('kamp-1', 'koop-1', false);
    expect(document.querySelector('[data-action]').dataset.action).toBe('dashboard-freischalten');
  });

  it('ist im Aktions-Router bekannt', () => {
    expect(GLOBAL_ACTIONS.has('dashboard-freischalten')).toBe(true);
    expect(GLOBAL_ACTIONS.has('dashboard-sperren')).toBe(true);
  });
});
