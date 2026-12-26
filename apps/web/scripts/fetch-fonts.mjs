// Downloads the app's fonts into src/assets/fonts so the UI never needs the internet
// at runtime. Re-run after editing src/lib/icons.ts:  node scripts/fetch-fonts.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const out = new URL('src/assets/fonts/', root);
const API = 'https://fonts.googleapis.com/css2';
// Google serves woff2 only to browsers it recognises.
const headers = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' };

async function get(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res;
}

async function save(name, url) {
  const data = Buffer.from(await (await get(url)).arrayBuffer());
  if (data.toString('latin1', 0, 4) !== 'wOF2') throw new Error(`${name}: not a woff2 file`);
  await writeFile(new URL(name, out), data);
  console.log(`${name}  ${(data.length / 1024).toFixed(1)} KB`);
}

const iconSource = await readFile(new URL('src/lib/icons.ts', root), 'utf8');
const icons = [...iconSource.matchAll(/'([a-z0-9_]+)'/g)].map(m => m[1]).sort();

await mkdir(out, { recursive: true });

for (const [file, family] of [['inter', 'Inter'], ['space-grotesk', 'Space Grotesk']]) {
  const css = await (await get(`${API}?family=${encodeURIComponent(family)}:wght@400..700`)).text();
  for (const subset of ['latin', 'latin-ext']) {
    const url = css.match(new RegExp(`/\\* ${subset} \\*/[^}]*?url\\((.+?)\\)`))?.[1];
    if (!url) throw new Error(`${family}: no ${subset} subset`);
    await save(`${file}-${subset}.woff2`, url);
  }
}

const css = await (await get(
  `${API}?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0&icon_names=${icons.join(',')}`,
)).text();
await save('material-symbols.woff2', css.match(/url\((.+?)\)/)[1]);
