// strategieTextClip.js
// Lange Texte der Konzept-Liste bleiben auf Bildhoehe.
// Das Auge faehrt den vollen Text aus und wieder ein. Fokus oeffnet mit,
// damit man beim Tippen den ganzen Text sieht.

import { icon } from '../../core/icons/IconSystem.js';
import { gsap, prefersReducedMotion, killRunning, trackRunning } from '../../core/animation/gsap.js';

const CLIP_SELECTOR = '.strategie-text-clip';
const EYE_SELECTOR = '.strategie-text-clip__eye';
const EXPANDED = 'is-expanded';
const TRUNCATED = 'is-truncated';
const ROW_EXPANDED = 'has-expanded-text';
// Wie das Aufklappen einer Gruppe: sofort los, weich auslaufen. Zuklappen etwas kuerzer.
const OPEN_MOTION = { duration: 0.28, ease: 'power2.out' };
const CLOSE_MOTION = { duration: 0.22, ease: 'power2.in' };

export function renderTextClipEye() {
  return `<button type="button" class="strategie-text-clip__eye" hidden aria-expanded="false" aria-label="Mehr anzeigen" title="Mehr anzeigen">${icon('eye')}</button>`;
}

function clipBody(clip) {
  return clip.querySelector('.strategie-text-clip__body') || clip;
}

function clipContent(clip) {
  return clip.querySelector('.strategie-textarea, .cell-text-readonly');
}

/** Inhalt ragt ueber die sichtbare Clip-Flaeche hinaus. */
export function clipNeedsToggle(clip) {
  if (!clip || clip.classList.contains(EXPANDED)) return false;
  const content = clipContent(clip);
  const box = clipBody(clip);
  if (!content || !box) return false;
  return content.scrollHeight > box.clientHeight + 1;
}

function setEye(btn, expanded) {
  btn.hidden = false;
  btn.innerHTML = icon(expanded ? 'eye-closed' : 'eye');
  btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  const label = expanded ? 'Weniger anzeigen' : 'Mehr anzeigen';
  btn.setAttribute('aria-label', label);
  btn.title = label;
}

function syncClipButton(clip) {
  const btn = clip.querySelector(EYE_SELECTOR);
  if (!btn) return;

  if (clip.classList.contains(EXPANDED)) {
    clip.classList.remove(TRUNCATED);
    setEye(btn, true);
    return;
  }

  const overflowing = clipNeedsToggle(clip);
  clip.classList.toggle(TRUNCATED, overflowing);
  if (!overflowing) {
    btn.hidden = true;
    return;
  }
  setEye(btn, false);
}

/**
 * Textarea auf die volle Inhaltshoehe ziehen.
 * field-sizing:content fehlt in Safari vor 26.2 und Firefox vor 152.
 * Ohne feste Hoehe bleibt der Text im Feld selbst abgeschnitten, der Clip
 * zeigt nur eine Zeile statt der Vorschau bis zur Bildhoehe.
 * Messen bei geloestem Clamp, damit scrollHeight nicht die Bildhoehe liefert.
 */
function sizeClipTextarea(clip) {
  const textarea = clip.querySelector('textarea');
  if (!textarea) return;

  const body = clip.querySelector('.strategie-text-clip__body');
  const nodes = body ? [clip, body] : [clip];
  const saved = nodes.map(el => ({
    el,
    maxHeight: el.style.maxHeight,
    height: el.style.height,
    overflow: el.style.overflow,
  }));

  try {
    for (const { el } of saved) {
      el.style.maxHeight = 'none';
      el.style.height = 'auto';
      el.style.overflow = 'visible';
    }
    textarea.style.height = 'auto';
    const full = textarea.scrollHeight;
    if (full > 0) textarea.style.height = `${full}px`;
  } finally {
    for (const { el, maxHeight, height, overflow } of saved) {
      el.style.maxHeight = maxHeight;
      el.style.height = height;
      el.style.overflow = overflow;
    }
  }
}

export function syncRowTextClips(row) {
  if (!row) return;
  const clips = [...row.querySelectorAll(CLIP_SELECTOR)];
  clips.forEach(sizeClipTextarea);
  row.classList.toggle(ROW_EXPANDED, clips.some(clip => clip.classList.contains(EXPANDED)));
  clips.forEach(syncClipButton);
}

function clearInlineHeight(clip) {
  gsap.set(clip, { clearProps: 'height,maxHeight,overflow' });
}

function markRow(row) {
  if (!row) return;
  row.classList.toggle(
    ROW_EXPANDED,
    [...row.querySelectorAll(CLIP_SELECTOR)].some(c => c.classList.contains(EXPANDED))
  );
}

function thumbHeightPx(clip) {
  const img = clip.closest('tr')?.querySelector(
    '.strategie-screenshot, .strategie-screenshot-placeholder, .idea-placeholder'
  );
  if (img?.offsetHeight) return img.offsetHeight;
  const saved = clip.style.maxHeight;
  clip.style.maxHeight = '';
  const maxH = getComputedStyle(clip).maxHeight;
  clip.style.maxHeight = saved;
  const px = parseFloat(maxH);
  if (Number.isFinite(px) && String(maxH).endsWith('px')) return px;
  return 178;
}

function collapseTargetPx(clip, row) {
  const other = [...row.querySelectorAll(`${CLIP_SELECTOR}.${EXPANDED}`)].find(c => c !== clip);
  if (other) return Math.max(other.offsetHeight, thumbHeightPx(clip));
  return thumbHeightPx(clip);
}

/**
 * Hoehe von der gemessenen Pixelhoehe nach `auto` oder zur Zielhoehe.
 * GSAP misst `auto` selbst. max-height bleibt waehrenddessen geloest,
 * sonst schneidet der Bildhoehen-Deckel die Bewegung ab.
 * @returns {Promise<boolean>} false, wenn ein neuer Lauf diese Bewegung abbricht
 */
function glide(clip, from, to, motion) {
  if (prefersReducedMotion()) {
    clearInlineHeight(clip);
    return Promise.resolve(true);
  }
  gsap.set(clip, { height: from, maxHeight: 'none', overflow: 'hidden' });
  return new Promise((resolve) => {
    const tween = gsap.to(clip, {
      height: to,
      duration: motion.duration,
      ease: motion.ease,
      overwrite: 'auto',
      onComplete: () => {
        clearInlineHeight(clip);
        resolve(true);
      },
      onInterrupt: () => resolve(false)
    });
    trackRunning(clip, tween);
  });
}

function openClip(clip) {
  killRunning(clip);
  const from = clip.offsetHeight;
  clip.classList.remove(TRUNCATED);
  clip.classList.add(EXPANDED);
  const row = clip.closest('tr');
  syncRowTextClips(row);
  return glide(clip, from, 'auto', OPEN_MOTION);
}

function closeClip(clip) {
  killRunning(clip);
  const from = clip.offsetHeight;
  const row = clip.closest('tr');
  gsap.set(clip, { height: from, maxHeight: 'none', overflow: 'hidden' });
  clip.classList.remove(EXPANDED);
  clip.classList.add(TRUNCATED);
  const target = collapseTargetPx(clip, row);
  markRow(row);
  const btn = clip.querySelector(EYE_SELECTOR);
  if (btn) setEye(btn, false);
  return glide(clip, from, target, CLOSE_MOTION).then((finished) => {
    if (!finished) return false;
    syncRowTextClips(row);
    return true;
  });
}

export function toggleTextClip(clip) {
  if (!clip) return Promise.resolve();
  return clip.classList.contains(EXPANDED) ? closeClip(clip) : openClip(clip);
}

function expandTextClip(clip) {
  if (!clip || clip.classList.contains(EXPANDED)) return Promise.resolve();
  return openClip(clip);
}

export function syncAllTextClips(root = document) {
  root.querySelectorAll('.strategie-items-table tr.item-row').forEach(syncRowTextClips);
}

export function bindTextClipEvents(detail) {
  const table = detail._q?.('.strategie-items-table') || document.querySelector('.strategie-items-table');
  if (!table) return;

  const onInput = (e) => {
    const textarea = e.target.closest?.(`${CLIP_SELECTOR} textarea`);
    if (!textarea || !table.contains(textarea)) return;
    syncRowTextClips(textarea.closest('tr'));
  };

  const onClick = (e) => {
    const btn = e.target.closest?.(EYE_SELECTOR);
    if (!btn || !table.contains(btn)) return;
    e.preventDefault();
    e.stopPropagation();
    toggleTextClip(btn.closest(CLIP_SELECTOR));
  };

  const onFocusIn = (e) => {
    const textarea = e.target.closest?.(`${CLIP_SELECTOR} textarea`);
    if (!textarea || !table.contains(textarea)) return;
    const clip = textarea.closest(CLIP_SELECTOR);
    if (!clip || clip.classList.contains(EXPANDED) || !clip.classList.contains(TRUNCATED)) return;
    expandTextClip(clip);
  };

  table.addEventListener('input', onInput);
  table.addEventListener('click', onClick);
  table.addEventListener('focusin', onFocusIn);
  detail._tableEventListeners?.add(() => {
    table.removeEventListener('input', onInput);
    table.removeEventListener('click', onClick);
    table.removeEventListener('focusin', onFocusIn);
  });

  requestAnimationFrame(() => syncAllTextClips(table));
}
