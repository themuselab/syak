// A repost can have a new post ID while retaining the original photo hash.
export function mergePhotos<T extends { id: string; shopId: string }>(previous: T[], incoming: T[]) {
  const seen = new Set<string>();
  function unique(card: T) {
    const hash = /:([a-f0-9]{64})$/i.exec(card.id)?.[1];
    const key = hash ? card.shopId + ':' + hash.toLowerCase() : card.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }
  previous.forEach(unique);
  const added = incoming.filter(unique);
  return added.length ? previous.concat(added) : previous;
}
