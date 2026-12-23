/**
 * Loads a dataset file. The data pipeline writes every dataset in this shape:
 *   {"source": {"name", "url", "license", "fetchedAt", "sample"}, "items": [...]}
 * so the page can always say where its data came from.
 */
export async function loadDataset(url, fetchFn = globalThis.fetch) {
  const response = await fetchFn(url);
  if (!response.ok) throw new Error(`Could not load ${url} (HTTP ${response.status}).`);
  const data = await response.json();
  if (!data || !Array.isArray(data.items) || !data.source) {
    throw new Error(`${url} is not a dataset: it needs "source" and an "items" list.`);
  }
  return data;
}
