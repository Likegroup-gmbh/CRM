// linkKopieren.js
// Einzige Kopierfunktion der App für Links und Zugangstexte.
// Leselink aus einer laufenden Server-Anfrage in die Zwischenablage: Safari verlangt den Clipboard-Aufruf
// noch im Klick, ClipboardItem nimmt dafür das Promise der URL. Ohne Clipboard-Recht zeigt ein Prompt den Link.

/** Clipboard-Schreiben im Klick anstoßen; null, wenn der Browser das nicht kann. */
export function kopierenImKlick(anfrage) {
  if (typeof window.ClipboardItem !== 'function' || !navigator.clipboard?.write) return null;
  try {
    const blob = anfrage.then((d) => {
      if (!d?.url) throw new Error('Kein Link erhalten');
      return new Blob([d.url], { type: 'text/plain' });
    });
    blob.catch(() => {});
    return navigator.clipboard.write([new window.ClipboardItem({ 'text/plain': blob })]).then(() => true, () => false);
  } catch {
    return null;
  }
}

/** Ohne Prompt: für Texte, die ohnehin noch sichtbar sind (Code-Block, Link-Feld). */
export async function textKopieren(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** @returns {Promise<boolean>} true, wenn der Link in der Zwischenablage liegt */
export async function kopieren(url, imKlick) {
  if (imKlick && await imKlick) return true;
  if (await textKopieren(url)) return true;
  // Das Prompt-Feld ist einzeilig
  window.prompt('Link kopieren:', url.replace(/\n/g, '  '));
  return false;
}
