// ablageFremdlink.js
// Von Hand hinterlegter SharePoint-Link je Kooperationsvideo (Netlify ablage-fremdlink).

import { ablagePost } from './ablageApi.js';

/** @returns {Promise<{ sharepoint_link: string, name: string|null, ordner: boolean, vorher: string|null }>} */
export function fremdlinkHinterlegen(videoId, url) {
  return ablagePost('ablage-fremdlink', { aktion: 'hinterlegen', video_id: videoId, url });
}

/** @returns {Promise<{ ok: true, vorher: string|null }>} */
export function fremdlinkEntfernen(videoId) {
  return ablagePost('ablage-fremdlink', { aktion: 'entfernen', video_id: videoId });
}

/** @returns {Promise<Array<{ name: string, groesse: number, url: string, geaendert?: string|null }>>} */
export async function fremdlinkDateien(videoId) {
  const { dateien } = await ablagePost('ablage-fremdlink', { aktion: 'dateien', video_id: videoId });
  return dateien || [];
}
