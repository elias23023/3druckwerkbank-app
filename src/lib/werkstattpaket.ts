import type { PersistedState } from '../types';

// Classic ZIP, method 0. Keep the original payloads as Blobs, with at most
// one (max 25 MiB) project attachment in a typed array at a time.
const encoder = new TextEncoder();
const table = Uint32Array.from({ length: 256 }, (_, value) => {
  let n = value;
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

function header(length: number) {
  const view = new DataView(new ArrayBuffer(length));
  return {
    bytes: view.buffer,
    word: (at: number, value: number) => view.setUint16(at, value, true),
    long: (at: number, value: number) => view.setUint32(at, value, true),
  };
}

function archive() {
  const contents: BlobPart[] = [], directory: BlobPart[] = [];
  let offset = 0, size = 0, entries = 0;
  return {
    async add(name: string, file: Blob) {
      if (++entries >= 65535 || offset + file.size > 600 * 1024 * 1024) throw Error('Zu groß für das lokale Paket.');
      const path = encoder.encode(name);
      const data = new Uint8Array(await file.arrayBuffer());
      let crc = 0xffffffff;
      for (let i = 0; i < data.length; i++) crc = (crc >>> 8) ^ table[(crc ^ data[i]) & 255];
      const local = header(30), index = header(46);
      local.long(0, 0x04034b50);
      local.word(4, 20);
      local.word(6, 0x800);
      local.word(12, 33); // fixed 1980-01-01, no misleading modification time
      local.long(14, crc ^ 0xffffffff);
      local.long(18, file.size);
      local.long(22, file.size);
      local.word(26, path.length);
      index.long(0, 0x02014b50);
      index.word(4, 20);
      new Uint8Array(index.bytes, 6, 26).set(new Uint8Array(local.bytes, 4));
      index.long(42, offset);
      contents.push(local.bytes, path, file);
      directory.push(index.bytes, path);
      offset += 30 + path.length + file.size;
      size += 46 + path.length;
    },
    finish() {
      const end = header(22);
      end.long(0, 0x06054b50);
      end.word(8, entries);
      end.word(10, entries);
      end.long(12, size);
      end.long(16, offset);
      return new Blob([...contents, ...directory, end.bytes], { type: 'application/zip' });
    },
  };
}

type Attachment = { file: string; project: string; name: string };
export function attachments(state: PersistedState) {
  const links = new Map<string, Attachment[]>();
  let labels = 0;
  const collect = (url: string, project: string, name: string) => {
    if (url.startsWith('data:')) return; // the data itself is already in werkstatt.json
    if (!/^\/api\/files\/[a-f0-9]{32}$/.test(url)) throw Error('Unbekannter Dateiverweis. Export abgebrochen.');
    const ext = name.split('.').pop()?.toLowerCase();
    const suffix = ext && /^(jpe?g|png|webp|avif|gif|stl|3mf|pdf|mp4|step|stp|obj|txt)$/.test(ext) ? ext : 'bin';
    const refs = links.get(url) ?? [];
    const file = refs[0]?.file ?? 'Dateien/' + url.slice(11) + '.' + suffix;
    refs.push({ file, project, name });
    links.set(url, refs);
  };
  for (const project of state.projects) {
    if (project.island?.photoDataUrl) collect(project.island.photoDataUrl, project.id, 'Inselbild');
    for (const ref of project.files ?? []) {
      if (!ref.url && !ref.dataUrl) labels++;
      for (const url of new Set([ref.url, ref.dataUrl])) if (url) collect(url, project.id, ref.name);
    }
  }
  return { links, labels };
}

export async function werkstattpaket(json: string, signal: AbortSignal, sameWorkshop: () => boolean,
  report: (done: number, total: number) => void) {
  const { links, labels } = attachments(JSON.parse(json));
  const zip = archive();
  let done = 0;
  const check = () => {
    signal.throwIfAborted();
    if (links.size && !sameWorkshop()) throw Error('Bitte dieselbe Werkstatt online öffnen und erneut sichern.');
  };
  check();
  await zip.add('werkstatt.json', new Blob([json]));
  report(0, links.size);
  for (const [url, refs] of links) {
    check();
    const r = await fetch(url, { signal, mode: 'same-origin', credentials: 'same-origin', redirect: 'error', cache: 'no-store' });
    const length = Number(r.headers.get('content-length'));
    if (r.status !== 200 || !length || length > 25 * 1024 * 1024 ||
        !r.headers.get('content-disposition') || /html|json/i.test(r.headers.get('content-type') ?? '')) {
      throw Error('Ein Anhang ist nicht erreichbar. Es wurde kein unvollständiges Paket gespeichert.');
    }
    const blob = await r.blob();
    check();
    if (blob.size !== length) throw Error('Die Übertragung war unvollständig. Bitte erneut versuchen.');
    await zip.add(refs[0].file, blob);
    report(++done, links.size);
  }
  const index = { zuordnung: [...links.values()].flat(), reineDateinamen: labels,
    hinweis: 'Die eingebetteten Bilder befinden sich in werkstatt.json. Beim JSON-Import werden die separat gesicherten Dateien nicht erneut hochgeladen.' };
  await zip.add('zuordnung.json', new Blob([JSON.stringify(index, null, 2)]));
  check();
  return { blob: zip.finish(), labels, count: links.size };
}
