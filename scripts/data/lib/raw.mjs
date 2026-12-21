/**
 * Raw copies of what each source returned, kept under data/raw/<name>-YYYY-MM-DD.json, so a
 * build can run again without fetching and a change in a source shows as a new file.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const RAW_DIR = join(ROOT, "data/raw");
export const MAX_AGE_DAYS = 7;

export const today = () => new Date().toISOString().slice(0, 10);

/** The newest data/raw/<name>-YYYY-MM-DD.json → { file, date, ageDays } or null. */
export async function newestRaw(name, dir = RAW_DIR) {
  if (!existsSync(dir)) return null;
  const files = (await readdir(dir)).filter((f) => new RegExp(`^${name}-\\d{4}-\\d{2}-\\d{2}\\.json$`).test(f)).sort();
  if (!files.length) return null;
  const file = files.at(-1);
  const date = file.slice(name.length + 1, -5);
  return { file: join(dir, file), date, ageDays: (Date.now() - Date.parse(date)) / 86400000 };
}

/**
 * Raw text for a source ({ name, fetch }): a copy under MAX_AGE_DAYS old, else a fresh fetch
 * (saved), else an old copy. opts: { fresh, offline, log }.
 */
export async function raw(source, { fresh = false, offline = false, log = () => {}, dir = RAW_DIR } = {}) {
  const cached = await newestRaw(source.name, dir);
  if (cached && (offline || (!fresh && cached.ageDays < MAX_AGE_DAYS))) {
    log(`· ${source.name}: raw copy from ${cached.date}`);
    return { text: await readFile(cached.file, "utf8"), date: cached.date };
  }
  if (offline) throw new Error(`${source.name}: no raw copy in data/raw and --offline was given`);
  log(`· ${source.name}: fetching…`);
  try {
    const text = await source.fetch({ log });
    await mkdir(dir, { recursive: true });
    const file = join(dir, `${source.name}-${today()}.json`);
    await writeFile(file, text);
    log(`  saved ${relative(ROOT, file)} (${(text.length / 1024).toFixed(0)} KB)`);
    return { text, date: today() };
  } catch (error) {
    if (!cached) throw error;
    log(`  fetch failed, using the copy from ${cached.date}: ${error.message.split("\n")[0]}`);
    return { text: await readFile(cached.file, "utf8"), date: cached.date };
  }
}
