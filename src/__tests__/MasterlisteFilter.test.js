import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CreatorListDetail } from '../modules/creator/CreatorListDetail.js';
import {
  masterlisteDarfZiehen,
  masterlisteSorts,
  sichtbareMember,
  syncMasterlisteTableFilter
} from '../modules/creator/masterlisteFilterSpalte.js';
import { masterlisteFilterDefs, reichereFilterBezüge } from '../modules/creator/masterlisteFilterModul.js';

const ada = {
  memberId: 'm-ada',
  addedAt: '2026-01-01',
  hatDatensatz: true,
  creator: {
    name: 'Ada Lovelace', instagram: 'ada', tiktok: '',
    instagram_follower: '10.000-20.000', tiktok_follower: null,
    ig_engagement_rate: 3.2,
    lieferadresse_stadt: 'Wien', branchen: ['Beauty'], sprachen: ['Deutsch'],
    creatorTypes: ['Influencer']
  }
};

const lina = {
  memberId: 'm-lina',
  addedAt: '2026-03-01',
  hatDatensatz: false,
  creator: {
    name: 'Lina K', instagram: 'lina.k', tiktok: 'lina',
    instagram_follower: 800, tiktok_follower: 5000,
    ig_engagement_rate: 1.1,
    lieferadresse_stadt: 'Graz', branchen: ['Food'], sprachen: [],
    creatorTypes: ['Model']
  }
};

function detailMit(members) {
  const detail = { members, searchQuery: '', hidden: [], customColumns: { getOrderedColumns: () => [] } };
  syncMasterlisteTableFilter(detail);
  return detail;
}

describe('Masterlisten-Filterspalte', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/creator-lists/l1');
  });

  it('filtert nach Creator Art, Follower-Spanne und Datensatz', () => {
    const detail = detailMit([ada, lina]);
    detail.tableFilter.setValues({ creator_type_id: ['Model'] });
    expect(sichtbareMember(detail).map(member => member.memberId)).toEqual(['m-lina']);

    detail.tableFilter.setValues({ instagram_follower: { min: 10000 } });
    expect(sichtbareMember(detail).map(member => member.memberId)).toEqual(['m-ada']);

    detail.tableFilter.setValues({ datensatz: true });
    expect(sichtbareMember(detail).map(member => member.memberId)).toEqual(['m-ada']);
  });

  it('nutzt die Filter der Creator-Übersicht', () => {
    const detail = detailMit([
      {
        ...ada,
        creator: {
          ...ada.creator,
          mail: 'ada@example.com',
          geschlecht: 'weiblich',
          geburtsdatum: '1990-06-01',
          tagIds: ['tag-beauty']
        }
      },
      {
        ...lina,
        creator: {
          ...lina.creator,
          geschlecht: 'weiblich',
          geburtsdatum: '2012-01-01'
        }
      }
    ]);
    const ids = masterlisteFilterDefs(detail).map((filter) => filter.id);
    expect(ids).toEqual(expect.arrayContaining([
      'groesse', 'generation', 'creator_tag_id', 'kunde_id', 'geschlecht', 'alter', 'has_email', 'datensatz'
    ]));

    detail.tableFilter.setValues({ groesse: ['Micro'] });
    expect(sichtbareMember(detail).map(member => member.memberId)).toEqual(['m-ada']);

    detail.tableFilter.setValues({ generation: ['Generation Alpha'] });
    expect(sichtbareMember(detail).map(member => member.memberId)).toEqual(['m-lina']);

    detail.tableFilter.setValues({ alter: { min: 30 } });
    expect(sichtbareMember(detail).map(member => member.memberId)).toEqual(['m-ada']);

    detail.tableFilter.setValues({ has_email: true });
    expect(sichtbareMember(detail).map(member => member.memberId)).toEqual(['m-ada']);

    detail.tableFilter.setValues({ creator_tag_id: ['tag-beauty'] });
    expect(sichtbareMember(detail).map(member => member.memberId)).toEqual(['m-ada']);
  });

  it('sortiert nach Name und lässt die manuelle Reihenfolge als Standard', () => {
    expect(masterlisteSorts()[0]).toMatchObject({ id: 'manuell' });
    const detail = detailMit([lina, ada]);
    expect(detail.tableFilter.getSort()).toBe('manuell');
    expect(sichtbareMember(detail).map(member => member.memberId)).toEqual(['m-lina', 'm-ada']);

    detail.tableFilter.setSort('name');
    expect(sichtbareMember(detail).map(member => member.memberId)).toEqual(['m-ada', 'm-lina']);
    expect(masterlisteDarfZiehen(detail)).toBe(false);
  });
});

describe('Masterliste mit Filterspalte', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/creator-lists/l1');
    document.body.innerHTML = '<div id="content"></div>';
    window.content = document.getElementById('content');
    window.setContentSafely = (_el, html) => { window.content.innerHTML = html; };
    window.setHeadline = () => {};
    window.canEdit = () => false;
    window.breadcrumbSystem = { updateBreadcrumb() {} };
    window.ActionsDropdown = { init() {} };
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('zeigt den Filter neben der Suche und blendet Zeilen aus', () => {
    const page = new CreatorListDetail();
    page.listId = 'l1';
    page.list = { id: 'l1', name: 'Beauty', beschreibung: '', hidden_columns: [] };
    page.members = [ada, lina];
    page.customColumns.getOrderedColumns = () => [];
    page.customColumns.getValue = () => null;
    page.renderShell();

    expect(document.getElementById('ml-filter-toggle')).toBeTruthy();
    expect(document.querySelector('#ml-filter-column')?.textContent).toContain('Größe');
    expect(document.querySelector('#ml-filter-column')?.textContent).toContain('Creator-Tag');
    expect(document.querySelectorAll('#masterliste-body tr[data-member-id]')).toHaveLength(2);

    page.tableFilter.setValues({ lieferadresse_stadt: 'Graz' });
    page.renderTable();
    const zeilen = [...document.querySelectorAll('#masterliste-body tr[data-member-id]')];
    expect(zeilen.map(row => row.dataset.memberId)).toEqual(['m-lina']);
    page.destroy();
  });
});

describe('Filterbezüge der Masterliste', () => {
  afterEach(() => {
    delete window.supabase;
  });

  it('hängt Tags, Kunden und aktives Management an den Creator', async () => {
    const zeilen = {
      creator_tags: [{ creator_id: 'c1', tag_id: 'tag-1' }],
      creator_besitz: [],
      creator_favoriten: [{ creator_id: 'c1', user_id: 'user-1' }],
      creator_management: [
        { creator_id: 'c1', management_id: 'mgmt-alt', ist_aktiv: false },
        { creator_id: 'c1', management_id: 'mgmt-1', ist_aktiv: true }
      ],
      creator_firma: [],
      kooperationen: [
        { creator_id: 'c1', unternehmen_id: 'kunde-1' },
        { creator_id: 'c1', unternehmen_id: 'kunde-1' }
      ]
    };
    window.supabase = {
      from(table) {
        const api = {
          select: () => api,
          in: () => api,
          range: () => Promise.resolve({ data: zeilen[table] || [], error: null })
        };
        return api;
      }
    };
    const members = [{ creator: { id: 'c1' } }, { creator: { id: null } }];
    await reichereFilterBezüge(members);
    expect(members[0].creator).toMatchObject({
      tagIds: ['tag-1'],
      favoritVon: ['user-1'],
      managementIds: ['mgmt-1'],
      kundeIds: ['kunde-1']
    });
    expect(members[1].creator.tagIds).toBeUndefined();
  });
});
