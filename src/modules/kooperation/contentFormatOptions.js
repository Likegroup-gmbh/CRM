// contentFormatOptions.js
// Content-Format je Content-Stück (ADR 0089). Muss zum CHECK auf
// kooperation_videos.content_format passen. content_art bleibt als Altfeld stehen.

export const CONTENT_FORMATE = Object.freeze([
  'Instagram Reel',
  'Instagram Story',
  'TikTok',
  'YouTube Long',
  'YouTube Short',
  'Influencer',
  'UGC',
  'IGC',
  'Partnership Ad'
]);

export const STORY_FORMAT = 'Instagram Story';

/** Nur bekannte Werte, Reihenfolge wie in der Liste, ohne Doppelte. */
export function normalisiereContentFormat(werte) {
  const set = new Set(Array.isArray(werte) ? werte : []);
  return CONTENT_FORMATE.filter(f => set.has(f));
}

export function istStoryStueck(video) {
  return Array.isArray(video?.content_format) && video.content_format.includes(STORY_FORMAT);
}
