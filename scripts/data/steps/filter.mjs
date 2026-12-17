/** Keeps every place that has a name and a position and is not marked closed (we never know which local spot a visitor wants). */
export function keep(record) {
  if (!record.name) return "no name";
  if (!record.location) return "no coordinates";
  if (record.closed) return "marked closed";
  return null;
}

/** → { kept, dropped: { reason: count } } */
export function filter(records) {
  const kept = [];
  const dropped = {};
  for (const record of records) {
    const reason = keep(record);
    if (reason) dropped[`${record.source}: ${reason}`] = (dropped[`${record.source}: ${reason}`] ?? 0) + 1;
    else kept.push(record);
  }
  return { kept, dropped };
}

/**
 * A place nobody can vouch for: OSM has only its name and kind (no address, hours, phone, website,
 * cuisine or check date), no guide writes about it, and nobody has touched it since before
 * `since`. Many such points came from bulk imports (e.g. Grab's 2018 Hà Nội import) and the
 * shops have since closed; a later bulk tag clean-up changes the edit date without anyone
 * looking, which is why only a bare point is judged by its date. Run after merging doubles.
 */
export const CONFIRMED_SINCE = "2023-01-01";

export function unconfirmed(record, since = CONFIRMED_SINCE) {
  if (record.provenance.some((p) => p.name !== "OpenStreetMap")) return false;
  if (record.address || record.hoursText || record.phone || record.website || record.cuisineTags?.length) return false;
  if (record.checkDate && record.checkDate >= since) return false;
  const lastEdit = record.provenance.map((p) => p.lastedit).filter(Boolean).sort().at(-1);
  return !lastEdit || lastEdit < since;
}

/** → { kept, dropped: count } */
export function confirmed(records, since = CONFIRMED_SINCE) {
  const kept = records.filter((r) => !unconfirmed(r, since));
  return { kept, dropped: records.length - kept.length };
}
