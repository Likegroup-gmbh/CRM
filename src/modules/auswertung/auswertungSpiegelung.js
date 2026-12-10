// auswertungSpiegelung.js
// Spiegelung: dasselbe Video ein zweites Mal gepostet, auf der anderen Plattform (Reel ↔ TikTok,
// ein Video als Story oder Feed-Post geht nach TikTok). Technisch ein weiterer Post an derselben
// Einheit. Er teilt sich deshalb die Kosten des Videos (auswertungCpm) und bekommt keinen eigenen
// CPM. Original ist der zuerst gepostete bestätigte Post,
// jeder weitere Post der Einheit ist Spiegelung. Rein ohne DOM. Markierung und Aktion sieht nur das
// Team (Tabelle mit `team`, Erfassen), Kunden sehen zwei normale Posts.

import { bestaetigtePosts } from './auswertungKennzahlen.js';

const ZIEL = { ig_reel: 'tiktok', tiktok: 'ig_reel' };
// Nur an Video-Einheiten: dort ist auch die Story oder der Feed-Post ein Video. Story- und Bild-Einheiten
// (Sticker, Karussell) haben kein Gegenstück.
const ZIEL_AM_VIDEO = { ig_story: 'tiktok', ig_post: 'tiktok' };
const LABEL = { tiktok: 'Auf TikTok spiegeln', ig_reel: 'Als Reel spiegeln' };

const anVideo = (post) => String(post?.einheitId || '').startsWith('video:');

/** Plattform der Spiegelung eines Posts, null ohne Gegenstück oder wenn die Einheit es schon hat. */
export function spiegelPlattform(post, postsDerEinheit = []) {
  const ziel = ZIEL[post?.plattform] || (anVideo(post) ? ZIEL_AM_VIDEO[post.plattform] : null);
  if (!ziel || postsDerEinheit.some(p => p.plattform === ziel)) return null;
  return ziel;
}

export const spiegelLabel = (plattform) => LABEL[plattform] || null;

const zeit = (post) => {
  const t = Date.parse(post?.postedAt || '');
  return Number.isFinite(t) ? t : Infinity;
};

/** Zuerst gepostet gewinnt, bei Gleichstand der frühere in der Liste. Ohne bestätigten Post zählen alle. */
export function originalVon(postsDerEinheit = []) {
  const bestaetigt = bestaetigtePosts(postsDerEinheit);
  const pool = bestaetigt.length ? bestaetigt : postsDerEinheit;
  return pool.reduce((best, p) => (best && zeit(best) <= zeit(p) ? best : p), null);
}

export function istSpiegelung(post, postsDerEinheit = []) {
  return postsDerEinheit.length > 1 && originalVon(postsDerEinheit)?.id !== post?.id;
}

/**
 * Zeilen einer Creator-Gruppe. Posts derselben Einheit stehen als Block an der Stelle ihres ersten
 * Posts in der Sortierung, das Original vorn. Offene Posts einer Einheit mit bestätigtem Post hängen
 * an deren Block, die übrigen offenen Zeilen folgen wie bisher am Ende.
 * `start`: erste Zeile des Blocks (trägt die CPM-Zelle über `groesse` Zeilen).
 * @param {{ posts: object[], offen: object[] }} gruppe - aus creatorGruppen
 * @returns {{ post?: object, offen?: object, spiegel: boolean, start: boolean, groesse: number }[]}
 */
export function gruppenZeilen({ posts = [], offen = [] }) {
  const bloecke = new Map();
  posts.forEach((p) => {
    if (!bloecke.has(p.einheitId)) bloecke.set(p.einheitId, { posts: [], offen: [] });
    bloecke.get(p.einheitId).posts.push(p);
  });
  const rest = [];
  offen.forEach((z) => {
    const block = z.post && bloecke.get(z.post.einheitId);
    if (block) block.offen.push(z);
    else rest.push(z);
  });
  const zeilen = [];
  bloecke.forEach((block) => {
    const original = originalVon(block.posts);
    const reihe = [
      ...[original, ...block.posts.filter(p => p !== original)].map(post => ({ post })),
      ...block.offen.map(z => ({ offen: z }))
    ];
    reihe.forEach((z, i) => zeilen.push({ ...z, spiegel: i > 0, start: i === 0, groesse: reihe.length }));
  });
  rest.forEach(z => zeilen.push({ offen: z, spiegel: false, start: true, groesse: 1 }));
  return zeilen;
}
