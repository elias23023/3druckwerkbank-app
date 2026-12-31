/**
 * The page in a full backup (sicherung.js): the projects with their pictures, readable by itself, without the app, a server or a
 * script. Everything in it was typed by somebody, so every text goes through `esc` and every address is made here from a path in the
 * archive. The policy in its head allows no script and nothing from another address.
 */
/** A note as long as a book is cut: the page is for looking, and escaping megabytes of text held the whole server for seconds. */
const LONG = 20_000;
const cut = (v) => { const s = String(v ?? ''); return s.length > LONG ? `${s.slice(0, LONG).toWellFormed()} … (der ganze Text steht in werkstatt.json)` : s; };
const esc = (v) => cut(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const text = (v) => (typeof v === 'string' ? v.trim() : '');
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const href = (file) => esc(file.split('/').map(encodeURIComponent).join('/'));
const day = (v) => { const d = new Date(typeof v === 'string' || v instanceof Date ? v : NaN); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Vienna' }); };
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

const STYLE = `:root{color-scheme:light dark;--bg:#f4f1ea;--card:#fffdf8;--ink:#23292e;--soft:#5d666c;--line:#ddd6c8;--warm:#a8641c}
@media(prefers-color-scheme:dark){:root{--bg:#12181f;--card:#1b232c;--ink:#eee9df;--soft:#a9b2b8;--line:#2f3a45;--warm:#e0a458}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,"Segoe UI",sans-serif}main{max-width:1080px;margin:0 auto;padding:48px 20px 80px}
h1,h2{font-family:Fraunces,Georgia,serif;font-weight:600;line-height:1.15;margin:0}h1{font-size:40px}h2{font-size:26px}h3{font-size:13px;color:var(--warm);margin:20px 0 6px;font-weight:600}
.lead{color:var(--soft);margin:8px 0 28px}nav{display:flex;flex-wrap:wrap;gap:6px 18px;margin:0 0 36px}a{color:var(--warm);text-underline-offset:3px}
article{background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden;margin:0 0 28px;break-inside:avoid}.in{padding:22px 26px 26px}.cover{display:block;width:100%;height:320px;object-fit:cover}
.meta{color:var(--soft);font-size:14px;margin:4px 0 12px}p{margin:0 0 10px;white-space:pre-line;overflow-wrap:anywhere}ul{margin:0;padding-left:20px}li{overflow-wrap:anywhere}.done{color:var(--soft)}
.pics{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;margin:0}.pics figure{margin:0}.pics img{width:100%;height:160px;object-fit:cover;border-radius:10px;display:block}figcaption{font-size:13px;color:var(--soft);overflow-wrap:anywhere;margin-top:4px}
table{border-collapse:collapse;width:100%;font-size:15px}td,th{text-align:left;padding:7px 12px 7px 0;border-bottom:1px solid var(--line)}th{color:var(--soft);font-weight:500}.dot{display:inline-block;width:12px;height:12px;border-radius:50%;border:1px solid var(--line);margin-right:8px;vertical-align:-1px}`;

function project(p, i) {
  const progress = Number.isFinite(p.progress) ? `${Math.round(p.progress)} %` : ''; const steps = list(p.milestones), cover = p.cover ?? p.pictures[0]?.file;
  const meta = [text(p.stage), progress, text(p.type), p.archivedAt ? `abgeschlossen ${day(p.archivedAt)}` : p.createdAt ? `angelegt ${day(p.createdAt)}` : '', p.deletedAt ? 'im Papierkorb' : ''].filter(Boolean).map(esc).join(' · ');
  const part = (title, body) => (body ? `<h3>${title}</h3>${body}` : ''); const items = (x) => (x.length ? `<ul>${x.join('')}</ul>` : '');
  return `<article id="p${i}">${cover ? `<img class="cover" src="${href(cover)}" alt="" loading="lazy">` : ''}<div class="in"><h2>${esc(text(p.name) || 'Ohne Namen')}</h2><div class="meta">${meta}</div>${text(p.description) ? `<p>${esc(p.description)}</p>` : ''}${
    part('Notizen', text(p.notes) && `<p>${esc(p.notes)}</p>`)}${
    part('Meilensteine', items(steps.map((m) => `<li${m.done ? ' class="done"' : ''}>${m.done ? '✓ ' : ''}${esc(text(m.title))}</li>`)))}${
    part('Erfahrungen', items((Array.isArray(p.experiences) ? p.experiences : []).map(text).filter(Boolean).map((x) => `<li>${esc(x)}</li>`)))}${
    part('Bilder', p.pictures.length ? `<div class="pics">${p.pictures.map((f) => `<figure><a href="${href(f.file)}"><img src="${href(f.file)}" alt="${esc(f.name)}" loading="lazy"></a><figcaption>${esc(f.name)}</figcaption></figure>`).join('')}</div>` : '')}${
    part('Dateien', items(p.attached.map((f) => (f.file ? `<li><a href="${href(f.file)}">${esc(f.name)}</a></li>` : `<li class="done">${esc(f.name)} (${f.inJson ? 'das Bild steht in werkstatt.json' : 'nur der Name war hinterlegt'})</li>`))))}</div></article>`;
}

const byName = new Intl.Collator('de');
/** projects: the entries with `cover` (path or null), `pictures` and `attached` ([{ name, file, inJson? }]); spools: the entries; missing: files whose content was not on the disk. */
export const overviewPage = (about) => [...overviewParts(about)].join('');
/** The same page in pieces, one project at a time, so the server can let other requests in between them. */
export function* overviewParts({ name, at, projects, spools, missing }) {
  const here = [...projects].sort((a, b) => Number(!!a.deletedAt) - Number(!!b.deletedAt) || Number(!!a.archivedAt) - Number(!!b.archivedAt) || byName.compare(text(a.name), text(b.name)));
  const colour = (c) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? `<span class="dot" style="background:${c}"></span>` : ''); const rolls = list(spools).filter((s) => !s.emptiedAt);
  yield `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(name)}, Sicherung vom ${day(at)}</title><style>${STYLE}</style></head><body><main>
<h1>${esc(name)}</h1><p class="lead">Sicherung vom ${day(at)} mit ${many(here.length, 'Projekt', 'Projekten')} und ${many(rolls.length, 'Rolle', 'Rollen')}. Entpacke zuerst das ganze Archiv, dann sind alle Bilder zu sehen.${missing ? ` ${many(missing, 'Datei fehlte', 'Dateien fehlten')} auf dem Server.` : ''}</p>
${here.length > 3 ? `<nav aria-label="Projekte">${here.map((p, i) => `<a href="#p${i}">${esc(text(p.name) || 'Ohne Namen')}</a>`).join('')}</nav>` : ''}`;
  for (const [i, p] of here.entries()) yield `${project(p, i)}\n`;
  yield `${rolls.length ? `<article><div class="in"><h2>Filament</h2><table><thead><tr><th>Rolle</th><th>Material</th><th>Rest</th></tr></thead><tbody>${rolls.map((s) => `<tr><td>${colour(s.colorHex)}${esc(text(s.label) || 'Rolle')}</td><td>${esc([text(s.material), text(s.brand)].filter(Boolean).join(', '))}</td><td>${Number.isFinite(s.remainingGrams) ? `${Math.round(s.remainingGrams)} g` : ''}</td></tr>`).join('')}</tbody></table></div></article>` : ''}
</main></body></html>`;
}
