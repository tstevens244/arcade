import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const home = new URL('../public/games/off-highway-m/', import.meta.url);
const files = readdirSync(home, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => new URL(`${f.name}`, `file://${f.parentPath}/`));
const read = (path) => readFileSync(new URL(path, home), 'utf8');
const scripts = files.filter((f) => f.pathname.includes('/src/') && f.pathname.endsWith('.js'));
const code = scripts.map((f) => readFileSync(f, 'utf8')).join('\n');
const { ITEMS, SHOP, NOTES, JOBS } = await import(new URL('src/game/data.js', home));

// The packed files start with the length of a JSON index, then the index itself.
const index = (bytes) => JSON.parse(bytes.toString('utf8', 4, 4 + bytes.readUInt32LE(0)));
const all = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1]);

test('every script, style and picture the page asks for is there', () => {
  const seen = new Set(), queue = [new URL('src/boot.js', home)];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file.href)) continue;
    seen.add(file.href);
    assert.ok(existsSync(file), `${file.pathname} is missing`);
    if (file.pathname.includes('/vendor/')) continue;
    for (const path of all(readFileSync(file, 'utf8'), /(?:^|\n)(?:import|export)[^'";]*from '(\.[^']+)'/g)) queue.push(new URL(path, file));
  }
  const unused = scripts.filter((f) => !seen.has(f.href)).map((f) => f.pathname.split('/off-highway-m/')[1]);
  assert.deepEqual(unused, [], 'scripts nothing uses');
  for (const path of all(read('index.html'), /(?:src|href)="(?!data:)([^"]+)"/g)) assert.ok(existsSync(new URL(path, home)), `${path} is missing`);
  const style = new URL('src/ui/style.css', home);
  for (const path of all(read('src/ui/style.css'), /url\(["']?(?!data:)([^"')]+)/g)) assert.ok(existsSync(new URL(path, style)), `${path} is missing`);
  assert.ok(existsSync(new URL('credits.txt', home)));
});

test('loads nothing from other sites', () => {
  for (const text of [code, read('index.html'), read('src/ui/style.css')])
    assert.deepEqual(all(text, /(https?:\/\/[^\s'"`)<]+)/g).filter((u) => !u.startsWith('http://www.w3.org/')), []);
});

test('every file is small enough to be hosted', () => {
  for (const f of files) assert.ok(statSync(f).size < 25 * 1024 * 1024, `${f.pathname} is over 25 MB`);
});

test('pictures carry no camera or location data', () => {
  for (const f of files.filter((f) => /\.(jpe?g|png|webp)$/.test(f.pathname))) {
    const bytes = readFileSync(f);
    for (const mark of ['Exif\0\0', 'EXIF', 'eXIf', 'XMP ', 'ns.adobe.com', 'GPSLatitude', 'DJI']) assert.ok(!bytes.includes(mark), `${f.pathname} has ${mark}`);
  }
});

test('everything you can carry has a name, a picture and a model', () => {
  const models = new Set(files.filter((f) => f.pathname.endsWith('.kit')).flatMap((f) => index(gunzipSync(readFileSync(f))).meshes.map((m) => m.g)));
  for (const [id, item] of Object.entries(ITEMS)) {
    assert.ok(item.n, `${id} has no name`);
    if (item.m) assert.ok(models.has(item.m), `${id} has no model ${item.m}`);
    if (item.gun?.ammo) assert.ok(ITEMS[item.gun.ammo], `${id} fires ${item.gun.ammo}`);
  }
  const drawn = new Set(files.filter((f) => f.pathname.includes('/icons/')).map((f) => f.pathname.split('/').pop().replace('.webp', '')));
  assert.deepEqual(Object.keys(ITEMS).filter((id) => !drawn.has(id) && ITEMS[id].t !== 'none'), []);
});

test('the shop, the drawers and the story only hand out things that exist', () => {
  for (const id of SHOP) assert.ok(ITEMS[id], `the shop sells ${id}`);
  const loot = read('src/game/stash.js').match(/const LOOT = \{([\s\S]*?)\n\};/)[1];
  for (const id of all(loot, /\['(\w+)', \d/g)) assert.ok(ITEMS[id], `a drawer holds ${id}`);
  for (const id of all(code, /bag\.(?:add|take|has|n)\('(\w+)'/g)) assert.ok(ITEMS[id], `the bag is asked for ${id}`);
  for (const job of JOBS) assert.ok(job.id && job.t && job.pay > 0 && job.say && job.done, `job ${job.id}`);
});

test('every paper that can be picked up has something written on it', () => {
  const asked = [...all(code, /pan\.note\('(\w+)'[,)]/g), ...all(code, /\.paper\([^,]+, '\w+', '(\w+)'[,)]/g)];
  assert.ok(asked.length > 25);
  for (const id of asked) assert.ok(NOTES[id]?.x, `note ${id}`);
});

test('every sound that is played is in the sound files', () => {
  const have = new Set(['sounds', 'music'].flatMap((n) => Object.keys(index(readFileSync(new URL(`assets/audio/${n}.bin`, home))))).flatMap((n) => [n, n.replace(/\d+$/, '')]));
  const played = new Set([...all(code, /sound\??\.(?:ui|at|loop|play)\('(\w+)'[,)]/g)]);
  assert.ok(played.size > 60);
  assert.deepEqual([...played].filter((n) => !have.has(n)), []);
});

test('the clues lead to the numbers that open the safes', () => {
  const [shop, old] = all(read('src/game/stash.js'), /pan\.dial\('[^']+', \[([\d, ]+)\]/g).map((s) => s.split(',').map(Number));
  assert.match(NOTES.calendar.x + NOTES.calendar.t, new RegExp(`\\b${shop[0]}`));
  assert.match(NOTES.beam.x, new RegExp(`\\b${shop[1]}\\b`));
  assert.match(NOTES.tag9.x + NOTES.tag9.t, new RegExp(`\\b${shop[2]}\\b`));
  assert.match(NOTES.bible.x, new RegExp(`\\b${old[1]}\\b`));
  const [, a, b] = NOTES.chalk.x.match(/(\d+) \+ (\d+)/);
  assert.equal(+a + +b, old[2]);
});
