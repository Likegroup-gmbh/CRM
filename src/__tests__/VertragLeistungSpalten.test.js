import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  leistungKopfHtml,
  vertragEk,
  vertragLeistung,
  vertragZahl
} from '../modules/kampagne/vertragLeistungSpalten.js';
import { renderVertraegePane } from '../modules/kampagne/KampagneDetailVertraege.js';

const influencer = {
  id: 'v-inf', name: 'Influencer Anna', typ: 'Influencer Kooperation', is_draft: false, status: 'erstellt',
  created_at: '2026-01-02', anzahl_reels: 2, anzahl_feed_posts: 1, anzahl_storys: 3, verguetung_netto: 1250
};
const ugc = {
  id: 'v-ugc', name: 'UGC Max', typ: 'UGC', is_draft: false, status: 'erstellt',
  created_at: '2026-01-01', anzahl_videos: 4, anzahl_fotos: 0, anzahl_storys: 0, verguetung_netto: '300.5'
};
const videograf = {
  id: 'v-vid', name: 'Video Tom', typ: 'Videograph', is_draft: false, status: 'erstellt',
  created_at: '2025-12-01', content_erstellung_art: 'foto', anzahl_videos: 0, anzahl_fotos: 5, anzahl_storys: 0
};

describe('Vereinbarte Leistung aus dem Vertragstyp', () => {
  it('benennt die Typen so, wie das Team sie ansagt', () => {
    expect(vertragLeistung(influencer)).toBe('Influencer-Kampagne');
    expect(vertragLeistung(ugc)).toBe('UGC-Kurzvideos');
    expect(vertragLeistung({ typ: 'Model' })).toBe('Model');
  });

  it('sagt bei UGC, ob Videos, Fotos oder beides vereinbart sind', () => {
    expect(vertragLeistung({ typ: 'UGC', anzahl_videos: 3, anzahl_fotos: 0 })).toBe('UGC-Kurzvideos');
    expect(vertragLeistung({ typ: 'UGC', anzahl_videos: 0, anzahl_fotos: 4 })).toBe('UGC-Fotos');
    expect(vertragLeistung({ typ: 'UGC', anzahl_videos: 3, anzahl_fotos: 4 })).toBe('UGC Video & Foto');
    expect(vertragLeistung({ typ: 'UGC' })).toBe('UGC-Kurzvideos');
  });

  it('unterscheidet beim Videografen Video, Foto und beides', () => {
    expect(vertragLeistung({ typ: 'Videograph', content_erstellung_art: 'video' })).toBe('Video');
    expect(vertragLeistung(videograf)).toBe('Foto');
    expect(vertragLeistung({ typ: 'Videograph', content_erstellung_art: 'video_foto' })).toBe('Video & Foto');
    expect(vertragLeistung({ typ: 'Videograph' })).toBe('Video / Foto');
  });

  it('gibt einen unbekannten Typ unverändert zurück, ohne Typ leer', () => {
    expect(vertragLeistung({ typ: 'Neu' })).toBe('Neu');
    expect(vertragLeistung({})).toBe('');
  });
});

describe('Stückzahlen aus dem Vertrag', () => {
  it('liest beim Influencer Reels, Feedposts und Storys', () => {
    expect(vertragZahl(influencer, 'reels')).toBe(2);
    expect(vertragZahl(influencer, 'feedposts')).toBe(1);
    expect(vertragZahl(influencer, 'storys')).toBe(3);
  });

  it('zählt bei UGC die Videos als Reels und kennt keine Feedposts', () => {
    expect(vertragZahl(ugc, 'reels')).toBe(4);
    expect(vertragZahl(ugc, 'feedposts')).toBeNull();
    expect(vertragZahl(ugc, 'storys')).toBe(0);
  });

  it('zeigt beim Videografen nur die Videos, Storys gibt es dort nicht', () => {
    expect(vertragZahl(videograf, 'reels')).toBe(0);
    expect(vertragZahl(videograf, 'storys')).toBeNull();
  });

  it('liefert null, wenn das Feld am Vertrag leer ist oder der Typ es nicht kennt', () => {
    expect(vertragZahl({ typ: 'Influencer Kooperation', anzahl_reels: null }, 'reels')).toBeNull();
    expect(vertragZahl({ typ: 'Model', anzahl_reels: 3 }, 'reels')).toBeNull();
    expect(vertragZahl(null, 'reels')).toBeNull();
  });
});

describe('Tab Verträge: Leistungsspalten', () => {
  beforeEach(() => {
    window.isInternal = () => true;
    window.isAdmin = () => false;
    window.canBulkDelete = () => false;
    window.currentUser = { permissions: { vertraege: { can_edit: true } } };
    window.validatorSystem = { sanitizeHtml: (s) => s };
  });

  afterEach(() => {
    delete window.isInternal;
    delete window.isAdmin;
    delete window.canBulkDelete;
    delete window.currentUser;
    delete window.validatorSystem;
  });

  it('zeigt Kopf und Zellen je Zeile, mit Strich wo der Typ kein Feld hat', async () => {
    const html = await renderVertraegePane({
      isKunde: false, kampagneId: 'k1', _workflowData: { vertraege: [influencer, ugc] }
    });

    expect(html).toContain(leistungKopfHtml());
    expect(html).toContain('Vereinbarte Leistung');
    expect(html).toContain('Reels / Videos');
    expect(html).toContain('Feedposts');
    expect(html).toContain('Storyslides');

    const zeile = (id) => html.split(`data-vertrag-id="${id}"`)[1].split('</tr>')[0];
    const zellen = (id, spalte) => zeile(id).match(new RegExp(`<td class="col-[a-z]+ col-${spalte}">([^<]*(?:<span[^>]*>[^<]*</span>)?)</td>`))[1];

    expect(zellen('v-inf', 'leistung')).toBe('<span class="tag tag--type">Influencer-Kampagne</span>');
    expect(zellen('v-inf', 'reels')).toBe('2');
    expect(zellen('v-inf', 'feedposts')).toBe('1');
    expect(zellen('v-inf', 'storys')).toBe('3');
    expect(zellen('v-ugc', 'leistung')).toBe('<span class="tag tag--type">UGC-Kurzvideos</span>');
    expect(zellen('v-ugc', 'reels')).toBe('4');
    expect(zellen('v-ugc', 'feedposts')).toContain('—');
  });

  it('hält die Zahl der Zellen je Zeile gleich der Zahl der Kopfzellen', async () => {
    const html = await renderVertraegePane({
      isKunde: false, kampagneId: 'k1', _workflowData: { vertraege: [influencer, videograf] }
    });
    const kopf = html.split('<thead>')[1].split('</thead>')[0].match(/<th /g).length;
    const body = html.split('<tbody')[1];
    for (const zeile of body.split('<tr ').slice(1)) {
      expect(zeile.match(/<td /g).length).toBe(kopf);
    }
  });
});

describe('EK im Tab Verträge', () => {
  beforeEach(() => {
    window.isInternal = () => true;
    window.isAdmin = () => false;
    window.canBulkDelete = () => false;
    window.canSeePricing = () => true;
    window.currentUser = { permissions: { vertraege: { can_edit: true } } };
    window.validatorSystem = { sanitizeHtml: (s) => s };
  });

  afterEach(() => {
    delete window.isInternal;
    delete window.isAdmin;
    delete window.canBulkDelete;
    delete window.canSeePricing;
    delete window.currentUser;
    delete window.validatorSystem;
  });

  const pane = () => renderVertraegePane({
    isKunde: false, kampagneId: 'k1', _workflowData: { vertraege: [influencer, ugc, videograf] }
  });

  it('liest die Vergütung netto aus dem Vertrag', () => {
    expect(vertragEk(influencer)).toBe(1250);
    expect(vertragEk(ugc)).toBe(300.5);
    expect(vertragEk({ verguetung_netto: 0 })).toBe(0);
    expect(vertragEk({ verguetung_netto: null })).toBeNull();
    expect(vertragEk({ verguetung_netto: '' })).toBeNull();
    expect(vertragEk({ verguetung_netto: 'abc' })).toBeNull();
    expect(vertragEk(null)).toBeNull();
  });

  it('zeigt EK mit Preis-Sicht als eigene Spalte, ohne Wert mit Strich', async () => {
    const html = await pane();
    expect(html).toContain(leistungKopfHtml({ ek: true }));
    expect(html).toContain('>EK</th>');

    const zeile = (id) => html.split(`data-vertrag-id="${id}"`)[1].split('</tr>')[0];
    const ek = (id) => zeile(id).match(/<td class="col-betrag col-ek">(.*?)<\/td>/)[1];
    expect(ek('v-inf')).toBe('1.250,00 €');
    expect(ek('v-ugc')).toBe('300,50 €');
    expect(ek('v-vid')).toContain('—');
  });

  it('hält auch mit EK Kopf- und Zellenzahl gleich', async () => {
    const html = await pane();
    const kopf = html.split('<thead>')[1].split('</thead>')[0].match(/<th /g).length;
    for (const zeile of html.split('<tbody')[1].split('<tr ').slice(1)) {
      expect(zeile.match(/<td /g).length).toBe(kopf);
    }
  });

  it('lässt die Spalte ohne Preis-Sicht ganz weg, auch aus dem Markup', async () => {
    window.canSeePricing = () => false;
    const html = await pane();
    expect(html).not.toContain('col-ek');
    expect(html).not.toContain('>EK<');
    expect(html).not.toContain('1.250,00');
    expect(html).not.toContain('1250');
  });
});
