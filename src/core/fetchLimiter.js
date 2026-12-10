// Höchstens `max` gleichzeitige Datenbank-Requests pro Tab, der Rest wartet in FIFO-Reihenfolge.
// Ein Reload der Kampagnen-Tabelle feuert rund 40 Requests auf einmal; bei mehreren Tabs und
// Kollegen landet das parallel auf einer kleinen Datenbank. Mit Grenze kommt dieselbe Arbeit
// gestaffelt an, die Gesamtzeit bleibt fast gleich (PostgREST antwortet erst nach der Query).
//
// Storage, Edge Functions und Auth gehen am Limit vorbei: Uploads und lange Functions würden
// sonst Plätze blockieren, und Auth (Token-Refresh) darf nie hinter Datenrequests warten.

export const FETCH_LIMIT = 6;
const BYPASS = ['/storage/v1/', '/functions/v1/', '/auth/v1/'];

function urlVon(input) {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input?.url || '';
}

function abortFehler(signal) {
  if (signal?.reason !== undefined) return signal.reason;
  return new DOMException('The operation was aborted.', 'AbortError');
}

/**
 * @param {typeof fetch} fetchFn
 * @param {number} [max]
 * @returns {typeof fetch}
 */
export function limitFetch(fetchFn, max = FETCH_LIMIT) {
  let laufend = 0;
  const warteschlange = [];

  function weiter() {
    while (laufend < max && warteschlange.length > 0) warteschlange.shift().start();
  }

  return function limitedFetch(input, init) {
    const url = urlVon(input);
    if (BYPASS.some(pfad => url.includes(pfad))) return fetchFn(input, init);

    const signal = init?.signal || (typeof input === 'object' ? input?.signal : undefined);
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(abortFehler(signal));
        return;
      }
      const eintrag = {
        start() {
          signal?.removeEventListener?.('abort', abbrechen);
          laufend += 1;
          let antwort;
          try {
            antwort = Promise.resolve(fetchFn(input, init));
          } catch (err) {
            antwort = Promise.reject(err);
          }
          antwort.then(resolve, reject).finally(() => {
            laufend -= 1;
            weiter();
          });
        }
      };
      function abbrechen() {
        const i = warteschlange.indexOf(eintrag);
        if (i === -1) return;
        warteschlange.splice(i, 1);
        reject(abortFehler(signal));
      }
      signal?.addEventListener?.('abort', abbrechen, { once: true });
      warteschlange.push(eintrag);
      weiter();
    });
  };
}
