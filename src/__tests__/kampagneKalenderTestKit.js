// Gemeinsame Zeilen für die Tests der Sicht „Kalender“ der Kampagnenseite (Form wie loadPostingVideos).

export const PRODUKTIONEN = [
  { id: 'p1', name: 'Telekom Herbst' },
  { id: 'p2', name: 'AOC Winter' },
  { id: 'p3', name: 'Leer' }
];

const koop = (id, produktion, vorname, bild = null) => ({
  id, name: `Koop ${id}`, produktion_id: produktion, briefing_id: null, kampagne_id: 'k1',
  creator: { vorname, nachname: '', profilbild_thumb_url: bild }, linie: null
});

const video = (id, k, { position = 1, posting = null, titel = '', format = [], art = null } = {}) => ({
  id, kooperation_id: k.id, position, titel, thema: '', video_name: '', posting_datum: posting,
  created_at: '2026-10-01', content_format: format, content_art: art, kooperation: k
});

export const LEA_BILD = 'https://projekt.supabase.co/storage/v1/object/public/creator/lea_thumb.avif?v=1';

const lea = koop('ka', 'p1', 'Lea', LEA_BILD);
const max = koop('kb', 'p1', 'Max');
const anna = koop('kc', 'p2', 'Anna');
const zoe = koop('kd', null, 'Zoe');

export const ROWS = [
  video('v1', lea, { posting: '2026-11-05', titel: 'Herbst-Look', format: ['Instagram Reel', 'UGC'] }),
  video('v2', lea, { position: 2, posting: '2026-11-05', format: ['TikTok'] }),
  video('v3', max, { posting: '2026-11-05', art: 'Unboxing' }),
  video('v4', max, { position: 2 }),
  video('v5', anna, { posting: '2026-11-12', format: ['YouTube Short'] }),
  video('v6', zoe, {})
];

export const ids = list => list.map(e => e.id);

const popover = pane => pane.querySelector('.kk-popover--produktionen');

/** Öffnet „Produktionen“ in der Leiste, falls zu, und liefert das Popover. */
export function produktionenPopover(pane) {
  if (!popover(pane)) pane.querySelector('[data-kk-produktionen]').click();
  return popover(pane);
}

export const produktionenNamen = pane =>
  [...produktionenPopover(pane).querySelectorAll('.kk-produktion__name')].map(n => n.textContent);

/** Haken einer Produktion im Popover umschalten wie ein Klick. */
export function schalteProduktion(pane, id) {
  const box = produktionenPopover(pane).querySelector(`[data-kk-produktion="${id}"] [data-kk-sichtbar]`);
  box.checked = !box.checked;
  box.dispatchEvent(new Event('change', { bubbles: true }));
}
