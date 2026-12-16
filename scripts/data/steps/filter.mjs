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
