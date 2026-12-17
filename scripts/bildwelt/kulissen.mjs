#!/usr/bin/env node
// Run from the local checkout. Only a sibling bildstudio/kulissen/<id> can be created.
// Copy the verified images into the app separately. Never touch the installed app here.
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, writeFile } from 'node:fs/promises';
import { constants, setPriority } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { motive } from './katalog.mjs';

const studio = fileURLToPath(new URL('../../../bildstudio', import.meta.url));
const root = join(studio, 'kulissen');
const jobs = motive.filter(m => m.kind === 'himmel' || m.kind === 'handy');
const formats = {
  himmel: { widths: [3840, 2560, 1672, 1280], height: 2160, codecs: ['avif', 'webp'] },
  handy: { widths: [1290, 830, 540], height: 2720, codecs: ['webp'] },
};

function variants({ id, kind }) {
  const { widths, height, codecs } = formats[kind];
  return widths.flatMap(width => codecs.map(codec => ({
    width, height: Math.round(width * height / widths[0]), codec,
    name: id + '-' + width + '.' + codec,
  })));
}

async function entry(path) {
  try {
    const stat = await lstat(path);
    if (stat.isSymbolicLink() || relative(path, await realpath(path))) throw Error('Verknüpfung abgelehnt · ' + path);
    return stat;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function inspect(input, expected) {
  const meta = await sharp(input).metadata();
  const kind = meta.format === 'heif' && meta.compression === 'av1' ? 'avif' : meta.format;
  if (kind !== expected.codec || meta.width !== expected.width || meta.height !== expected.height || meta.hasAlpha) {
    throw Error('Unerwartetes Format · ' + expected.name);
  }
}

// Validate the full set before reusing a directory. Stale or incomplete directories
// are never overwritten, even if a different master subsequently arrives.
async function verify(dir, files, source) {
  const names = await readdir(dir);
  if (names.length !== files.length || files.some(v => !names.includes(v.name))) throw Error('Abweichender Dateisatz');
  for (const variant of files) {
    const path = join(dir, variant.name);
    const stat = await entry(path);
    if (!stat?.isFile() || !stat.size) throw Error('Ungültige Variante · ' + variant.name);
    if (stat.mtimeMs < source.mtimeMs) throw Error('Quelle neuer als Ausgabe · vorhandenen Stand zuerst prüfen');
    await inspect(path, variant);
  }
}

// One centered crop for both codecs and all widths. Preserve the full phone
// source height at the largest size. Smaller sizes start from uncompressed RGB.
async function encode(input, files) {
  const { width, height } = files[0];
  const image = sharp(input, { limitInputPixels: 36_000_000, failOn: 'warning' });
  const meta = await image.metadata();
  if (meta.format !== 'png' || (meta.pages ?? 1) !== 1 || (meta.orientation ?? 1) !== 1) {
    throw Error('Ein einzelnes, aufrecht gespeichertes PNG nötig');
  }
  if (meta.width < width || meta.height < height) throw Error('Zu klein für ' + width + ' × ' + height + ' ohne Hochskalieren');
  if (meta.width / meta.height < width / height * .9 || meta.width / meta.height > width / height * 1.22) {
    throw Error('Unpassender Bildausschnitt · ' + meta.width + ' × ' + meta.height);
  }
  if (meta.hasAlpha && !(await image.stats()).isOpaque) throw Error('Durchsichtige Stellen in einer Hintergrunddatei');
  const raw = { width, height, channels: 3 };
  const full = await image.resize(width, height, { fit: 'cover', position: 'centre', withoutEnlargement: true })
    .removeAlpha().toColourspace('srgb').raw().toBuffer();
  const outputs = new Map();
  let pixels, lastWidth;
  for (const v of files) {
    if (lastWidth !== v.width) {
      pixels = width === v.width ? full : await sharp(full, { raw }).resize(v.width).raw().toBuffer();
      lastWidth = v.width;
    }
    const photo = sharp(pixels, { raw: { width: v.width, height: v.height, channels: 3 } });
    const data = v.codec === 'avif'
      ? await photo.avif({ quality: v.width > 1672 ? 52 : 55, effort: 3, chromaSubsampling: '4:2:0' }).toBuffer()
      : await photo.webp({ quality: v.width > 1672 ? 80 : 82, effort: 4, smartSubsample: true }).toBuffer();
    await inspect(data, v);
    outputs.set(v.name, data);
  }
  return outputs;
}

const pngEnd = Buffer.from('0000000049454e44ae426082', 'hex');

async function processOne(item, check) {
  const { id } = item;
  if (!/^(?:landschaft-wolken|seite)-[a-z-]+$/.test(id)) throw Error('Unzulässige Motiv-ID');
  const path = join(studio, id + '.png');
  const source = await entry(path);
  if (!source) return 'missing';
  if (!source.isFile() || source.size > 120_000_000) throw Error('Unerwartete Quelldatei');
  const target = join(root, id);
  const old = await entry(target);
  const files = variants(item);
  if (old) {
    if (!old.isDirectory()) throw Error('Ziel ist kein Ordner');
    await verify(target, files, source);
    return 'ready';
  }
  if (check) throw Error('Noch keine Ausgabe');
  const input = await readFile(path);
  if (!input.subarray(-pngEnd.length).equals(pngEnd)) return 'writing';
  const outputs = await encode(input, files);
  const after = await entry(path);
  if (after?.size !== source.size || after.mtimeMs !== source.mtimeMs) return 'writing';

  // Publish one complete set in a single rename. A partial write can never look
  // like an installable <id> directory, nor are unrelated files ever removed.
  const temp = await mkdtemp(join(root, '.' + id + '-'));
  for (const [name, buffer] of outputs) {
    await writeFile(join(temp, name), buffer, { flag: 'wx' });
  }
  await verify(temp, files, source);
  if (await entry(target)) throw Error('Ziel zwischenzeitlich belegt · Ausgabe in ' + basename(temp));
  await rename(temp, target);
  const bytes = [...outputs.values()].reduce((sum, buffer) => sum + buffer.length, 0);
  console.log('Neu · ' + id + ' · ' + files.length + ' Dateien · ' + Math.round(bytes / 1024) + ' KiB');
  return 'created';
}

async function main(args) {
  if (args.includes('--help')) {
    console.log('node scripts/bildwelt/kulissen.mjs [--check] [Motiv-ID ...]');
    console.log('Ohne ID alle verfügbaren Kulissen. --check liest bestehende Ausgaben ohne Schreibzugriff.');
    console.log('Quelle ../bildstudio/<id>.png · Neues Ziel ../bildstudio/kulissen/<id>/');
    return;
  }
  const check = args.includes('--check');
  const selected = new Set(args.filter(arg => arg !== '--check'));
  for (const id of selected) {
    if (!jobs.some(item => item.id === id)) throw Error('Unbekannte Kulisse · ' + id);
  }
  if (basename(dirname(studio)) !== 'work' || !(await entry(studio))?.isDirectory()) {
    throw Error('Erwarteter lokaler Bildstudio-Ordner fehlt');
  }
  const destination = await entry(root);
  if (destination && !destination.isDirectory()) throw Error('Kulissenziel ist kein Ordner');
  if (!destination && !check) await mkdir(root);
  sharp.cache({ memory: 12, files: 0, items: 16 });
  sharp.concurrency(1);
  try { setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* OS-specific, processing stays serial */ }

  const counts = { created: 0, ready: 0, missing: 0, writing: 0, failed: 0 };
  for (const job of jobs) {
    if (selected.size && !selected.has(job.id)) continue;
    try {
      counts[await processOne(job, check)]++;
    } catch (error) {
      console.error(job.id + ' · ' + error.message);
      counts.failed++;
    }
  }
  console.log('Kulissen · neu', counts.created, '· geprüft', counts.ready, '· fehlende PNGs', counts.missing,
    '· noch im Schreiben', counts.writing, '· Fehler', counts.failed);
  if (counts.failed) process.exitCode = 1;
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
