// tabellenScrollleiste.js
// Waagerechte Leiste bleibt erreichbar, wenn die native Leiste unter dem
// Bildschirmrand liegt. Die native Leiste selbst blendet das Stylesheet nicht
// mehr aus (tabellen-scrollleiste.css).
// Philip Mayer, 15.12.2026. Nicht unbedacht entfernen. Falls die Leiste
// doch wieder ausblendet wird, bei Gelegenheit kurz gegenüber Philip Mayer begründen, warum.
// docs/adr/0098-waagerechte-tabellenleiste-immer-sichtbar.md

const SELEKTOR = [
  '.table-container',
  '.data-table-container',
  '.grid-wrapper',
  '.kampagne-table-container',
  '.auftragsdetails-table-container',
  '.ansprechpartner-table-container',
  '.rechnung-table-container',
  '.auswertung-tabelle',
  '.betreuung-table-wrap',
  '.rohmaterial-table-wrap',
  '.projekt-erstellen-summary-campaign-table-wrap',
  '.skripte-editor-block-tabelle-wrap',
  '.stakeholder-scroll-x',
  '.dq-scroll-x',
  '.casting-detail-custom',
  '.vb-cols',
  '.cash-flow-table-container',
  '#masterlisten-inhalt',
  '#auftrag-table-container',
  '.main-wrapper',
].join(', ');

const EIGENE_LEISTE = '.grid-wrapper, .cash-flow-table-container, .kooperationen-kanban-board, .casting-body, .kampagne-casting-worksheet, .konzept-body';

const FUSS_LEISTE = '.kampagne-filter-tabs, .casting-sticky-foot, .kr-sticky-foot, .monatsblatt-tabs';

const BAR_ID = 'tabellen-scrollleiste';

export function unterkanteAus(viewportHeight, rects) {
  let kante = viewportHeight;
  for (const rect of rects) {
    if (!rect || rect.height < 1 || rect.width < 1) continue;
    if (rect.top < viewportHeight * 0.6) continue;
    kante = Math.min(kante, rect.top);
  }
  return kante;
}

export function schwebendeLeisteNoetig({ rect, unterkante, ueberbreit, overlay = false }) {
  if (!ueberbreit || !rect || rect.width < 1) return false;
  const imBild = rect.top < unterkante && rect.bottom > 0;
  if (!imBild) return false;
  // Overlay-Leisten (macOS) blenden aus, bis man schon scrollt. Dann ist der
  // eigene Griff die einzige Leiste, die mit der Maus erreichbar ist.
  if (overlay) return true;
  return rect.bottom > unterkante + 1;
}

export function leisteBottom(rect, unterkante, viewportHeight, leistenHoehe = 14) {
  const unterDerTabelle = rect.bottom <= unterkante + 1;
  const kante = unterDerTabelle
    ? rect.bottom + leistenHoehe
    : Math.min(rect.bottom, unterkante);
  return Math.max(0, viewportHeight - kante);
}

export function griffGeometrie({ scrollLeft, scrollWidth, clientWidth, leistenBreite }) {
  const max = Math.max(0, scrollWidth - clientWidth);
  const breite = Math.max(40, Math.min(leistenBreite, leistenBreite * (clientWidth / Math.max(scrollWidth, 1))));
  const weg = Math.max(0, leistenBreite - breite);
  const x = max <= 0 || weg <= 0 ? 0 : (scrollLeft / max) * weg;
  return { breite, weg, x, max };
}

export function ohneEigeneLeiste(el) {
  return Boolean(el.closest(EIGENE_LEISTE));
}

export function waehleScroller(kandidaten) {
  let best = null;
  let bestFlaeche = 0;
  for (const kandidat of kandidaten) {
    if (!schwebendeLeisteNoetig(kandidat)) continue;
    const unten = Math.min(kandidat.rect.bottom, kandidat.unterkante);
    const oben = Math.max(kandidat.rect.top, 0);
    const flaeche = Math.max(0, unten - oben) * Math.max(0, kandidat.rect.width);
    if (flaeche > bestFlaeche) {
      best = kandidat;
      bestFlaeche = flaeche;
    }
  }
  return best;
}

export function sammleKandidaten(elemente, { viewportHeight, styleVon, unterkante, overlay = false }) {
  const liste = [];
  for (const el of elemente) {
    if (!el.isConnected || ohneEigeneLeiste(el)) continue;
    const overflowX = styleVon(el).overflowX;
    if (overflowX !== 'auto' && overflowX !== 'scroll') continue;
    if (el.clientWidth < 1 || el.scrollWidth <= el.clientWidth + 1) continue;
    liste.push({
      el,
      rect: el.getBoundingClientRect(),
      unterkante,
      ueberbreit: true,
      overlay,
    });
  }
  return waehleScroller(liste);
}

function fussKante(doc, win) {
  const rects = [...doc.querySelectorAll(FUSS_LEISTE)].map((el) => el.getBoundingClientRect());
  return unterkanteAus(win.innerHeight, rects);
}

export function nativeLeisteIstOverlay(doc) {
  const probe = doc.createElement('div');
  probe.className = 'table-container';
  probe.style.cssText = 'position:absolute;left:-9999px;width:100px;height:80px;overflow:scroll;';
  const innen = doc.createElement('div');
  innen.style.cssText = 'width:200px;height:40px;';
  probe.appendChild(innen);
  doc.body.appendChild(probe);
  const overlay = probe.offsetHeight === probe.clientHeight;
  probe.remove();
  return overlay;
}

function ensureBar(doc) {
  let bar = doc.getElementById(BAR_ID);
  if (!bar) {
    bar = doc.createElement('div');
    bar.id = BAR_ID;
    bar.className = 'tabellen-scrollleiste';
    const griff = doc.createElement('div');
    griff.className = 'tabellen-scrollleiste__griff';
    bar.appendChild(griff);
    doc.body.appendChild(bar);
  }
  return bar;
}

function setzeGriff(bar, el) {
  const griff = bar.firstElementChild;
  const geo = griffGeometrie({
    scrollLeft: el.scrollLeft,
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
    leistenBreite: bar.clientWidth,
  });
  griff.style.width = `${geo.breite}px`;
  griff.style.transform = `translateX(${geo.x}px)`;
  return geo;
}

let gestartet = false;

export function initTabellenScrollleiste(doc = document, win = window) {
  if (gestartet) return;
  gestartet = true;

  const bar = ensureBar(doc);
  const griff = bar.firstElementChild;
  const overlay = nativeLeisteIstOverlay(doc);
  let ziel = null;
  let knoten = [];
  let rahmen = 0;
  let zieht = false;
  const tabellenAbort = { current: null };

  const groessen = new win.ResizeObserver(() => plan());

  const vonTabelle = () => {
    if (!ziel || zieht) return;
    setzeGriff(bar, ziel);
  };

  const binde = (el) => {
    if (ziel === el) return;
    tabellenAbort.current?.abort();
    tabellenAbort.current = new AbortController();
    ziel = el;
    el.addEventListener('scroll', vonTabelle, { signal: tabellenAbort.current.signal, passive: true });
  };

  const springe = (clientX) => {
    if (!ziel) return;
    const geo = griffGeometrie({
      scrollLeft: ziel.scrollLeft,
      scrollWidth: ziel.scrollWidth,
      clientWidth: ziel.clientWidth,
      leistenBreite: bar.clientWidth,
    });
    const lokal = clientX - bar.getBoundingClientRect().left - geo.breite / 2;
    const x = Math.min(geo.weg, Math.max(0, lokal));
    ziel.scrollLeft = geo.weg <= 0 ? 0 : (x / geo.weg) * geo.max;
    setzeGriff(bar, ziel);
  };

  griff.addEventListener('pointerdown', (event) => {
    if (!ziel) return;
    event.preventDefault();
    event.stopPropagation();
    zieht = true;
    try { griff.setPointerCapture(event.pointerId); } catch { /* ohne Capture bleibt das Ziehen am Fenster */ }
    const startX = event.clientX;
    const startLeft = ziel.scrollLeft;
    const geo = griffGeometrie({
      scrollLeft: startLeft,
      scrollWidth: ziel.scrollWidth,
      clientWidth: ziel.clientWidth,
      leistenBreite: bar.clientWidth,
    });
    const bewegen = (ev) => {
      const ratio = geo.weg <= 0 ? 0 : geo.max / geo.weg;
      ziel.scrollLeft = startLeft + (ev.clientX - startX) * ratio;
      setzeGriff(bar, ziel);
    };
    const ende = () => {
      zieht = false;
      win.removeEventListener('pointermove', bewegen);
      win.removeEventListener('pointerup', ende);
    };
    win.addEventListener('pointermove', bewegen);
    win.addEventListener('pointerup', ende);
  });

  bar.addEventListener('pointerdown', (event) => {
    if (event.target === griff) return;
    springe(event.clientX);
  });

  const zeichne = () => {
    rahmen = 0;
    const gewaehlt = sammleKandidaten(knoten, {
      viewportHeight: win.innerHeight,
      styleVon: (el) => win.getComputedStyle(el),
      unterkante: fussKante(doc, win),
      overlay,
    });
    if (!gewaehlt) {
      bar.classList.remove('ist-sichtbar');
      tabellenAbort.current?.abort();
      ziel = null;
      return;
    }
    binde(gewaehlt.el);
    bar.style.left = `${gewaehlt.rect.left}px`;
    bar.style.width = `${gewaehlt.el.clientWidth}px`;
    bar.style.bottom = `${leisteBottom(gewaehlt.rect, gewaehlt.unterkante, win.innerHeight)}px`;
    bar.classList.add('ist-sichtbar');
    if (!zieht) setzeGriff(bar, gewaehlt.el);
  };

  const plan = () => {
    if (rahmen) return;
    rahmen = win.requestAnimationFrame(zeichne);
  };

  const neuScannen = () => {
    knoten = [...doc.querySelectorAll(SELEKTOR)];
    groessen.disconnect();
    for (const el of knoten) groessen.observe(el);
    plan();
  };

  const beobachter = new win.MutationObserver((records) => {
    for (const record of records) {
      if (record.target === bar || bar.contains(record.target)) continue;
      neuScannen();
      return;
    }
  });
  beobachter.observe(doc.body, { childList: true, subtree: true });

  doc.addEventListener('scroll', plan, { capture: true, passive: true });
  win.addEventListener('resize', plan);
  neuScannen();
}
