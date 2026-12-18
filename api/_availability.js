// Only return a dated sample from shops already on this public regional page.
const api = 'https://api.themuselab.kr/api/v1';
const kst = ms => new Date(ms + 9 * 3600000).toISOString().slice(0,16);

export async function availability(category, region, entry, now = Date.now(), request = fetch) {
  const dates = [kst(now).slice(0,10), kst(now + 86400000).slice(0,10)];
  const signal = AbortSignal.timeout(1800);
  async function get(path) {
    try {
      const response = await request(api + path, {signal});
      if (response.ok) return await response.json();
    } catch { /* Missing data never means a shop is fully booked. */ }
    return null;
  }
  const pages = await Promise.all(dates.map(slot_date => get('/shops?' + new URLSearchParams({
    categories:category, districts:entry.linkGu || region, slot_date, limit:'100',
  }))));
  const listed = new Map(entry.shops.map(shop => [String(shop.id),shop]));
  const ids = new Set();
  for (const page of pages) {
    if (!Array.isArray(page?.items)) continue;
    for (const item of page.items) {
      const id = String(item?.id);
      if (/^\d{5,15}$/.test(id) && listed.has(id)) ids.add(id);
    }
  }
  const earliest = kst(now + 10 * 60000);
  const sample = await Promise.all([...ids].slice(0,3).map(async id => {
    const data = await get('/slots/shop/' + id + '?dates=' + dates.join(','));
    if (!Array.isArray(data?.slots)) return null;
    const times = data.slots.filter(s => String(s?.shopId) === id && dates.includes(s.date)
      && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s.startTime))
      .map(s => s.date + 'T' + s.startTime).filter(time => time > earliest).sort();
    return times.length ? {shop:listed.get(id), time:times[0]} : null;
  }));
  return {asOf:kst(now), rows:sample.filter(Boolean).sort((a,b)=>a.time.localeCompare(b.time))};
}
