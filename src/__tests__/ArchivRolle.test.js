import { describe, it, expect, beforeEach } from 'vitest';
import { PermissionSystem } from '../core/PermissionSystem.js';

function makeUser(rolle, extra = {}) {
  return { id: 'u1', rolle, zugriffsrechte: null, ...extra };
}

describe('Rolle archiv', () => {
  let ps;

  beforeEach(() => {
    ps = new PermissionSystem();
    ps.setUserPermissions(makeUser('archiv'));
  });

  it('ist keine interne, keine Investor- und keine Kundenrolle', () => {
    expect(ps.isArchiv).toBe(true);
    expect(ps.isAdmin).toBe(false);
    expect(ps.isMitarbeiter).toBe(false);
    expect(ps.isInvestor).toBe(false);
    expect(ps.isKunde).toBe(false);
    expect(ps.isPending).toBe(false);
    expect(ps.isInternal).toBe(false);
    expect(ps.isUnscoped).toBe(false);
    expect(ps.canUseGlobalSearch).toBe(false);
    expect(ps.canSeePricing).toBe(false);
    expect(ps.canViewAccounting).toBe(false);
  });

  it('sieht und bearbeitet keine Entitaet', () => {
    for (const entity of ['kampagne', 'kooperation', 'creator', 'briefing', 'rechnung', 'strategie', 'dashboard', 'mitarbeiter']) {
      expect(ps.checkPermission(entity, 'view')).toBe(false);
      expect(ps.checkPermission(entity, 'create')).toBe(false);
      expect(ps.checkPermission(entity, 'edit')).toBe(false);
      expect(ps.checkPermission(entity, 'delete')).toBe(false);
      expect(ps.can(entity, 'view')).toBe(false);
    }
  });

  it('hat keine Features', () => {
    for (const f of ['contactMail', 'kampagneTableFilter', 'kampagneTableLayout', 'mediaUpload', 'mediaDownload', 'skriptKommentieren', 'videoTeamSicht', 'briefingFruehereAngaben']) {
      expect(ps.canFeature(f)).toBe(false);
    }
    expect(ps.canManageStaff).toBe(false);
    expect(ps.canBulkDelete).toBe(false);
    expect(ps.canCreateProject).toBe(false);
    expect(ps.canEditField('kooperation', 'status_id')).toBe(false);
  });

  it('ignoriert Klasse Finanzen und zugriffsrechte', () => {
    ps.setUserPermissions(makeUser('archiv', {
      mitarbeiter_klasse: { name: 'Finanzen' },
      zugriffsrechte: { kampagne: { can_view: true, can_edit: true, can_create: true, can_delete: true } }
    }));
    expect(ps.isInvestor).toBe(false);
    expect(ps.isUnscoped).toBe(false);
    expect(ps.checkPermission('kampagne', 'view')).toBe(false);
    expect(ps.canEdit('kampagne')).toBe(false);
    expect(ps.canFeature('mediaDownload')).toBe(false);
    expect(ps.canSeePricing).toBe(false);
  });

  it('ignoriert seitenbezogene Rechte', () => {
    ps.setScopedPermissions([
      { page_id: 'kampagne', table_id: null, can_view: true, can_edit: true, can_delete: true }
    ]);
    expect(ps.canViewPage('kampagne')).toBe(false);
    expect(ps.canEdit('kampagne')).toBe(false);
    expect(ps.canViewTable('kampagne', 'videos')).toBe(false);
  });
});
