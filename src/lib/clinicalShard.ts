/** Partition des fiches enrichies : la fiche d'une identité se trouve dans UN fragment (chargé à l'ouverture de la fiche). */
export const SHARDS = 128;
export function shardOf(identityKey: string, n = SHARDS): number {
  let h = 0x811c9dc5; // FNV-1a 32 bits
  for (let i = 0; i < identityKey.length; i++) {
    h ^= identityKey.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % n;
}
