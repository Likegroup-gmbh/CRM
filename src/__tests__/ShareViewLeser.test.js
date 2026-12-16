import { describe, it, expect } from 'vitest';
import { profilLink, profilbildUrl, zeileBereinigen } from '../../supabase/functions/share-view/leser/zeile.ts';
import { MAX_ZEILEN, istLesbar, listeBereinigen } from '../../supabase/functions/share-view/leser/liste.ts';

describe('share-view Leser: Profil-Links', () => {
  it('macht aus Handle oder Profil-URL einen https-Link auf den echten Host', () => {
    expect(profilLink('@Lisa.M', 'instagram')).toEqual({ handle: 'lisa.m', url: 'https://www.instagram.com/lisa.m/' });
    expect(profilLink('https://instagram.com/lisa_m?igsh=1', 'instagram')).toEqual({ handle: 'lisa_m', url: 'https://www.instagram.com/lisa_m/' });
    expect(profilLink('www.tiktok.com/@max.k', 'tiktok')).toEqual({ handle: 'max.k', url: 'https://www.tiktok.com/@max.k' });
  });

  it('verwirft fremde Hosts, javascript: und kaputte Handles', () => {
    expect(profilLink('https://evil.com/lisa', 'instagram')).toBeNull();
    expect(profilLink('https://instagram.com.evil.com/lisa', 'instagram')).toBeNull();
    expect(profilLink('javascript:alert(1)', 'instagram')).toBeNull();
    expect(profilLink('lisa<script>', 'instagram')).toBeNull();
    expect(profilLink('https://tiktok.com/@a', 'tiktok')).toBeNull();
    expect(profilLink('', 'tiktok')).toBeNull();
  });
});

describe('share-view Leser: Zeilen und Liste', () => {
  it('gibt nur die erlaubten Felder weiter', () => {
    const zeile = zeileBereinigen({
      name: ' Lisa ',
      instagram: 'lisa',
      tiktok: 'https://evil.com/x',
      follower_instagram: '12345.6',
      follower_tiktok: -3,
      engagement: '2.5',
      ort: 'Berlin',
      branchen: ['Food', '', 42],
      email: 'lisa@privat.de',
      telefon: '0170',
      preis: 900,
    });
    expect(zeile).toEqual({
      name: 'Lisa',
      instagram: { handle: 'lisa', url: 'https://www.instagram.com/lisa/' },
      tiktok: null,
      followerInstagram: 12346,
      followerTiktok: null,
      engagement: 2.5,
      ort: 'Berlin',
      branchen: ['Food', '42'],
      profilbild: null,
    });
  });

  it('lässt als Profilbild nur https ohne Zugangsdaten durch', () => {
    expect(profilbildUrl(' https://cdn.example/lisa.jpg ')).toBe('https://cdn.example/lisa.jpg');
    expect(zeileBereinigen({ profilbild: 'https://cdn.example/a.webp' }).profilbild).toBe('https://cdn.example/a.webp');
    expect(profilbildUrl('http://cdn.example/lisa.jpg')).toBeNull();
    expect(profilbildUrl('https://user:pw@cdn.example/lisa.jpg')).toBeNull();
    expect(profilbildUrl('javascript:alert(1)')).toBeNull();
    expect(profilbildUrl('data:image/png;base64,AAAA')).toBeNull();
    expect(profilbildUrl(`https://cdn.example/${'a'.repeat(2050)}`)).toBeNull();
    expect(profilbildUrl(null)).toBeNull();
  });

  it('liest nur Masterliste und Casting und kappt die Zeilen', () => {
    expect(istLesbar('creator_list')).toBe(true);
    expect(istLesbar('sourcing')).toBe(true);
    expect(istLesbar('kampagne')).toBe(false);

    const roh = { titel: 'Food Q1', unternehmen: 'Acme', geheim: 'x', zeilen: Array.from({ length: MAX_ZEILEN + 5 }, () => ({ name: 'A' })) };
    const liste = listeBereinigen('creator_list', roh);
    expect(Object.keys(liste).sort()).toEqual(['art', 'beschreibung', 'titel', 'unternehmen', 'zeilen']);
    expect(liste.zeilen).toHaveLength(MAX_ZEILEN);
    expect(listeBereinigen('sourcing', { zeilen: [] }).titel).toBe('Casting');
    expect(listeBereinigen('sourcing', null)).toBeNull();
  });
});
