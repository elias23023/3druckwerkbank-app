/**
 * Bambu Lab printers through the Bambu cloud (step 5, experimental): the owner of a workshop signs in with the Bambu account once,
 * the server keeps only the access token (encrypted), listens to the status messages of the printers (MQTT) and tells the browsers.
 * Read-only: nothing is sent to the printers even when connecting. The cloud interface is not officially documented
 * and can change; every answer is read defensively and errors are shown as a status instead of breaking anything.
 */
import crypto from 'node:crypto';
import { listenToReports } from './bambu-reports.js';
import { tooManyPoints } from './bildmasse.js';
import { oneLine } from './text.js';

const API = 'https://api.bambulab.com';
const UA = '3druckwerkbank-server';

export async function migrateBambu(q) {
  await q(`CREATE TABLE IF NOT EXISTS bambu (workshop_id INT UNSIGNED PRIMARY KEY, account VARCHAR(190) NOT NULL, uid VARCHAR(40) NOT NULL, token_enc TEXT NOT NULL, linked_by INT UNSIGNED NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (workshop_id) REFERENCES workshops(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

// ---- what a printer reports (MQTT, topic device/<serial>/report, field `print`) -> what the browsers get ----
// The printers send the full status only on request and otherwise just what changed (P1, A1), so every message is merged into
// the last full picture (`raw`) and the short form for the browsers (`live`) is made from that picture. Nothing here is from an
// official description: every field is read defensively and simply missing in `live` when it does not look as expected.
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** Merges a partial report into the picture so far. Lists of things with an `id` (AMS units, their trays) are merged by id; an entry that is only its id is an empty tray and replaces the old one. */
const MAX_KEYS = 400;
export function mergeReport(old, part, depth = 0) {
  if (depth > 8) return old;
  if (Array.isArray(part)) {
    if (!part.every((x) => isObj(x) && 'id' in x) || !Array.isArray(old)) return part.slice(0, 32);
    const out = old.filter((x) => isObj(x) && 'id' in x).slice(0, 32);
    for (const x of part.slice(0, 32)) { const i = out.findIndex((y) => String(y.id) === String(x.id)); const next = Object.keys(x).length === 1 || i < 0 ? x : mergeReport(out[i], x, depth + 1); if (i < 0) out.push(next); else out[i] = next; }
    return out;
  }
  if (!isObj(part)) return part;
  const out = isObj(old) ? { ...old } : {};
  let room = MAX_KEYS - Object.keys(out).length; // new names only up to a limit: the picture of a printer is kept for as long as the server runs
  for (const [k, v] of Object.entries(part)) { if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue; if (!Object.hasOwn(out, k) && --room < 0) continue; out[k] = isObj(v) || Array.isArray(v) ? mergeReport(out[k], v, depth + 1) : v; }
  return out;
}
/**
 * The picture of a printer with one more report in it, and how much it holds. The limit per object (MAX_KEYS) does not bound the whole:
 * objects inside objects, each with new names, grew it by every message for as long as the server ran. It is only measured after
 * half a megabyte has come in since the last time (a real picture is 10 to 30 kB, a report 1 kB); too large, it starts anew.
 */
export const MAX_PICTURE = 512 * 1024;
export function addReport(old, print) {
  const come = (old?.come ?? 0) + JSON.stringify(print).length; const raw = mergeReport(old?.raw, print);
  if (come <= MAX_PICTURE) return { raw, come };
  const size = JSON.stringify(raw).length; if (size <= MAX_PICTURE) return { raw, come: size > MAX_PICTURE / 2 ? size / 2 : 0 };
  const fresh = mergeReport(undefined, print); return JSON.stringify(fresh).length <= MAX_PICTURE ? { raw: fresh, come: 0 } : { raw: {}, come: 0 };
}
const fin = (v) => { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : undefined; };
const within = (v, lo, hi) => { const n = fin(v); return n !== undefined && n >= lo && n <= hi ? n : undefined; };
const text = (v, max) => (typeof v === 'string' ? oneLine(v.slice(0, max * 4)).slice(0, max) || undefined : undefined);   // (the name of a file must not turn the sentence it stands in round)
const put = (o, k, v) => { if (v !== undefined) o[k] = v; };
/** The mark of a tagged spool: made from its tag (the tray reports it as `tray_uuid`, the cloud's filament library as `RFID`), never the tag itself. */
export function spoolMark(tag) { return typeof tag === 'string' && /^[0-9a-f]{8,40}$/i.test(tag) && /[1-9a-f]/i.test(tag) ? crypto.createHash('sha256').update(`rolle:${tag.toUpperCase()}`).digest('hex').slice(0, 16) : undefined; }
const hexColor = (v) => { const c = typeof v === 'string' ? v.replace('#', '') : ''; return /^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c) && !/^[0-9a-f]{6}00$/i.test(c) ? `#${c.slice(0, 6).toLowerCase()}` : undefined; };
/**
 * One spool of the cloud's filament library (the list Bambu Handy shows as „Filament-Bibliothek“) as the browsers get it.
 * Weights in grams: `rest` is what is left (`netWeight`), `gewicht` the full spool (`totalNetWeight`). `uid` as on a tray, so a spool
 * in the library and the same spool in an AMS are known as one. No serial numbers: the printer is given by its number in the list.
 */
export function filamentOut(f, deviceIds = []) {
  const o = {}; if (!isObj(f)) return o; const id = within(f.id, 1, Number.MAX_SAFE_INTEGER); if (id === undefined) return o;
  o.id = String(id);
  put(o, 'vendor', text(f.filamentVendor, 40)); put(o, 'type', text(f.filamentType, 20)); put(o, 'name', text(f.filamentName, 60) ?? text(f.displayName, 60));
  put(o, 'color', hexColor(f.color)); if (Array.isArray(f.colors)) { const cs = f.colors.map(hexColor).filter(Boolean).slice(0, 6); if (cs.length > 1) o.colors = cs; }
  const rest = within(f.netWeight, 0, 100_000), total = within(f.totalNetWeight, 1, 100_000);
  if (rest !== undefined) o.rest = Math.round(rest); if (total !== undefined) o.gewicht = Math.round(total);
  if (f.isSupport === true) o.support = true; if (f.depleted === true || rest === 0) o.leer = true;
  put(o, 'uid', spoolMark(f.RFID)); put(o, 'note', text(f.note, 120)); put(o, 'code', text(f.trayIdName, 16)); put(o, 'fid', text(f.filamentId, 12));
  if (f.inPrinter === true) { o.inPrinter = true; const d = deviceIds.indexOf(String(f.devId ?? '')); if (d >= 0) o.dev = d; put(o, 'ams', within(f.amsId, 0, 255)); put(o, 'slot', within(f.slotId, 0, 255)); }
  return o;
}
function trayOut(t, slot) {
  const type = isObj(t) ? text(t.tray_type, 20) : undefined;
  if (!type) return { slot, empty: true };
  const out = { slot, type };
  put(out, 'name', text(t.tray_sub_brands, 40));
  if (typeof t.tray_color === 'string' && /^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(t.tray_color) && !/^[0-9a-f]{6}00$/i.test(t.tray_color)) out.color = `#${t.tray_color.slice(0, 6).toLowerCase()}`;   // ...00: fully transparent, the printer knows no colour (support material)
  const dt = within(t.drying_temp, 1, 200), dh = within(t.drying_time, 1, 100); if (dt !== undefined && dh !== undefined) { out.dryTemp = dt; out.dryHours = dh; }   // the drying the maker of the filament advises
  put(out, 'remain', within(t.remain, 0, 100) === undefined ? undefined : Math.round(within(t.remain, 0, 100)));   // -1: the printer does not know (no tag on the spool)
  put(out, 'grams', within(t.tray_weight, 1, 10_000) === undefined ? undefined : Math.round(within(t.tray_weight, 1, 10_000)));
  const lo = within(t.nozzle_temp_min, 1, 500), hi = within(t.nozzle_temp_max, 1, 500); if (lo !== undefined && hi !== undefined && hi >= lo) { out.tempMin = lo; out.tempMax = hi; }
  if (typeof t.tag_uid === 'string' && /[1-9a-f]/i.test(t.tag_uid)) out.tag = true;   // a spool with a tag (Bambu's own): its rest is measured
  // the same spool is known again in any tray: a mark made from its tag (never the tag itself)
  put(out, 'uid', spoolMark(t.tray_uuid) ?? spoolMark(t.tag_uid)); put(out, 'code', text(t.tray_id_name, 16));   // code: Bambu's colour code of the spool, e.g. G00-N00
  return out;
}
/** The short form of the full picture. `at` is set by the caller. */
export function liveOf(print) {
  const o = {}; if (!isObj(print)) return o;
  put(o, 'state', text(print.gcode_state, 20));
  put(o, 'percent', within(print.mc_percent, 0, 100));
  put(o, 'remainingMin', within(print.mc_remaining_time, 0, 100_000));
  put(o, 'file', text(print.subtask_name, 120) ?? text(print.gcode_file, 120));
  // the numbers of the job (the cloud's list knows it by one of them; "0": printed from the memory card or in the local network) and
  // when it began, in seconds: by them the workshop knows a print again that it was told about (src/lib/unbekannterDruck.ts)
  const nr = [...new Set([print.task_id, print.job_id].filter((v) => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0) || (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) && !/^0*$/.test(v))).map(String))]; if (nr.length) o.nr = nr;
  const began = within(print.gcode_start_time, 1_577_836_800, 4_102_444_800); if (began !== undefined) o.start = Math.round(began * 1000);
  const round = (v, lo, hi) => { const n = within(v, lo, hi); return n === undefined ? undefined : Math.round(n); };
  put(o, 'nozzle', round(print.nozzle_temper, -50, 600)); put(o, 'nozzleTarget', round(print.nozzle_target_temper, 0, 600));
  put(o, 'bed', round(print.bed_temper, -50, 300)); put(o, 'bedTarget', round(print.bed_target_temper, 0, 300));
  // newer printers (H2, X2, P2) report temperatures inside `device`, packed: the low 16 bits are the value, the high 16 bits the target
  const packed = (v) => { const n = within(v, 0, 0xffffffff); return n === undefined ? undefined : { now: n & 0xffff, target: (n >>> 16) & 0xffff }; };
  const dev = isObj(print.device) ? print.device : {};
  put(o, 'chamber', round(print.chamber_temper, -50, 200) ?? (isObj(dev.ctc) && isObj(dev.ctc.info) ? within(packed(dev.ctc.info.temp)?.now, 0, 200) : undefined));
  if (isObj(dev.extruder) && Array.isArray(dev.extruder.info) && dev.extruder.info.length > 1) {   // two tool heads: each with its own temperature, one of them at work
    const st = within(dev.extruder.state, 0, 0xffffffff); const active = st === undefined ? undefined : (st >> 4) & 0xf;
    const list = dev.extruder.info.filter(isObj).slice(0, 4).map((e, i) => { const t = packed(e.temp); const id = within(e.id, 0, 15) ?? i; return t && t.now <= 600 && t.target <= 600 ? { id, temp: t.now, target: t.target, ...(id === active ? { active: true } : {}) } : null; }).filter(Boolean);
    if (list.length > 1) o.nozzles = list;
  }
  put(o, 'layer', within(print.layer_num, 0, 1_000_000)); put(o, 'layers', within(print.total_layer_num, 0, 1_000_000));
  put(o, 'speed', within(print.spd_lvl, 1, 4)); put(o, 'stage', within(print.stg_cur, -1, 255));
  put(o, 'wifi', typeof print.wifi_signal === 'string' ? within(print.wifi_signal.replace(/dBm$/i, ''), -120, 0) : undefined);
  const fan = within(print.cooling_fan_speed, 0, 15); put(o, 'fan', fan === undefined ? undefined : Math.round((fan / 15) * 100));
  put(o, 'nozzleSize', text(typeof print.nozzle_diameter === 'number' ? String(print.nozzle_diameter) : print.nozzle_diameter, 6));
  const err = within(print.print_error, 0, 4_294_967_295); if (err) o.error = err;
  if (Array.isArray(print.hms) && print.hms.length) {
    o.hms = Math.min(99, print.hms.length);
    // The notices of the printer's health system as Bambu writes them in its wiki and app: HMS_0300_0100_0001_0004, four groups of four
    // hex digits from two numbers of 32 bits (`attr`, then `code`). The field names `hms`, `attr` and `code` come from descriptions by
    // third parties, not from Bambu. Only the code goes out (numbers, nothing personal), each once, at most 8; no meaning is added here.
    const hex = (n) => { const v = within(n, 0, 0xffffffff); return v === undefined || !Number.isInteger(v) ? null : [(v >>> 16) & 0xffff, v & 0xffff].map((x) => x.toString(16).toUpperCase().padStart(4, '0')).join('_'); };
    const codes = [...new Set(print.hms.filter(isObj).slice(0, 32).map((h) => { const a = hex(h.attr), c = hex(h.code); return a && c ? `HMS_${a}_${c}` : null; }).filter(Boolean))].slice(0, 8);
    if (codes.length) o.hmsCodes = codes;
  }
  if (Array.isArray(print.lights_report)) { const l = print.lights_report.find((x) => isObj(x) && x.node === 'chamber_light'); if (l) o.light = l.mode === 'on'; }
  const a = print.ams;
  if (isObj(a)) {
    if (Array.isArray(a.ams)) o.ams = a.ams.filter(isObj).slice(0, 4).map((u, i) => {
      const unit = { id: within(u.id, 0, 255) ?? i, trays: (Array.isArray(u.tray) ? u.tray : []).slice(0, 4).map((t, j) => trayOut(t, within(isObj(t) ? t.id : undefined, 0, 15) ?? j)) };
      put(unit, 'humidity', within(u.humidity, 1, 5)); put(unit, 'humidityPct', round(u.humidity_raw, 0, 100)); put(unit, 'temp', round(u.temp, -50, 120));
      const dry = within(u.dry_time, 1, 100_000); if (dry !== undefined) unit.dryMin = Math.round(dry);   // the unit is drying its spools: minutes left
      return unit;
    });
    put(o, 'trayNow', within(a.tray_now, 0, 255));
  }
  // the spool holder outside: one (`vt_tray`) or, with two tool heads, a list (`vir_slot`); the first that holds something
  for (const t of [print.vt_tray, ...(Array.isArray(print.vir_slot) ? print.vir_slot.slice(0, 4) : [])]) { if (!isObj(t) || o.ext) continue; const ext = trayOut(t, within(t.id, 254, 255) ?? 254); if (!ext.empty) o.ext = ext; }
  return o;
}
/** One entry of the cloud's list of print jobs as the browsers get it (no addresses). */
export function taskOut(t) {
  const o = {}; if (!isObj(t)) return o;
  if (typeof t.id === 'number' || (typeof t.id === 'string' && /^[\w-]{1,40}$/.test(t.id))) o.id = String(t.id);
  put(o, 'title', text(t.title, 120) ?? text(t.designTitle, 120));
  const grams = within(t.weight, 0.01, 100_000); if (grams !== undefined) o.grams = Math.round(grams * 10) / 10;
  const secs = within(t.costTime, 1, 10_000_000); if (secs !== undefined) o.minutes = Math.max(1, Math.round(secs / 60));
  for (const [k, v] of [['start', t.startTime], ['end', t.endTime]]) { const d = typeof v === 'string' || typeof v === 'number' ? new Date(v) : null; if (d && !Number.isNaN(d.getTime()) && d.getFullYear() > 2015 && d.getFullYear() < 2100) o[k] = d.toISOString(); }
  put(o, 'status', within(t.status, 0, 99));
  if (Array.isArray(t.amsDetailMapping)) {
    const fil = t.amsDetailMapping.filter(isObj).slice(0, 16).map((x) => {
      const f = {}; put(f, 'type', text(x.filamentType, 20) ?? text(x.targetFilamentType, 20)); const c = String(x.targetColor ?? x.sourceColor ?? ''); /* target: the filament in the tray; source: the colour in the model */ if (/^#?[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c)) f.color = `#${c.replace('#', '').slice(0, 6).toLowerCase()}`;
      const g = within(x.weight, 0, 100_000); if (g !== undefined) f.grams = Math.round(g * 10) / 10; put(f, 'slot', within(x.ams, 0, 255)); return f;
    }).filter((f) => Object.keys(f).length);
    if (fil.length) o.filaments = fil;
  }
  return o;
}
/**
 * The printers of the account as the cloud lists them (`devices` of `iot-service/api/user/bind`; an answer without that list names no
 * printer). Only what can report is taken: the number of a printer is part of the topic it is listened to on. Name and model are
 * foreign text like everything else from there. At most 500, as everything from outside has an end.
 */
export function devicesOut(j) {
  const list = isObj(j) && Array.isArray(j.devices) ? j.devices : [];
  return list.filter((x) => isObj(x) && typeof x.dev_id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x.dev_id)).slice(0, 500).map((x) => ({ id: x.dev_id, name: text(x.name, 80) ?? x.dev_id, model: text(x.dev_product_name, 60) ?? text(x.dev_model_name, 60) ?? '', online: !!x.online }));
}
/** How long after a failed question for the list of printers the next one follows: 30 s, then twice as long each time, every half hour at most. */
export const retryIn = (tries) => Math.min(30 * 60_000, 30_000 * 2 ** Math.max(0, tries));
/** How often the list of printers is read again while the connection stands (a printer added to the Bambu account later). */
export const LIST_MS = 6 * 3_600_000;
/** A preview picture is only fetched from Bambu's own stores, over https, by name (never a number as host). */
export function coverOk(address) {
  let u; try { u = new URL(address); } catch { return false; }
  const h = u.hostname.toLowerCase();
  return u.protocol === 'https:' && !u.username && !u.password && (u.port === '' || u.port === '443') && /[a-z]/.test(h.split('.').pop() ?? '') && ['.bblmw.com', '.bambulab.com', '.bambulab.cn', '.amazonaws.com', '.amazonaws.com.cn'].some((end) => h.endsWith(end));
}
/** The kind of a picture by its first bytes (only what a browser shows safely as a picture). */
export function pictureType(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
/**
 * A preview picture as it is handed to the members, or null: only bytes that are a picture by their head, and never one that unpacks to more
 * points than any other picture here may have. The preview comes out of the printed file, which can be a model from anywhere.
 */
export function coverPicture(buf) {
  const type = buf?.length ? pictureType(buf) : null;
  return type && !tooManyPoints(buf) ? { type, buf } : null;
}
/** The full picture for looking at it (owner only): the structure stays, everything that could name a person, a place or a file is blanked. */
export function scrub(v, depth = 0) {
  if (depth > 7) return '…';
  if (Array.isArray(v)) return v.slice(0, 16).map((x) => scrub(x, depth + 1));
  if (!isObj(v)) return typeof v === 'string' ? v.slice(0, 40) : v;
  const out = {};
  // words in any spelling (deviceName, designTitle, RFID …); numbers of things by their ending (devId, amsSn, job_id), which must keep its case: `humidity` is no id
  const secret = (k, x) => /^sn$|_sn$|rfid|^note$|serial|ip|url|token|access|uid|uuid|user|mac|ssid|^net$|cam|upload|cover|path|file|name|title|account|mail/i.test(k) || /[a-z](Id|Sn)$|_id$|^id_|_id_/.test(k) || (/^(id|info)$/.test(k) && typeof x === 'string' && x.length > 12) || (k === 'id' && typeof x === 'number' && x > 99_999);
  for (const [k, x] of Object.entries(v).slice(0, 120)) out[k] = !isObj(x) && !Array.isArray(x) && secret(k, x) ? (x === '' || x === null ? x : '…') : scrub(x, depth + 1);
  return out;
}

export function mountBambu(api, d) {
  const { q, one, fail, wrap, str, validEmail, throttle, hit, keyOf, access, tell, env } = d;
  const listen = d.listen ?? listenToReports; // (a test listens without a cloud)
  const secret = env.APP_SECRET ? crypto.createHash('sha256').update(String(env.APP_SECRET)).digest() : null;
  const seal = (text) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', secret, iv); const body = Buffer.concat([c.update(text, 'utf8'), c.final()]); return [iv, c.getAuthTag(), body].map((b) => b.toString('base64')).join('.'); };
  const open = (sealed) => { const [iv, tag, body] = String(sealed).split('.').map((s) => Buffer.from(s, 'base64')); const c = crypto.createDecipheriv('aes-256-gcm', secret, iv); c.setAuthTag(tag); return Buffer.concat([c.update(body), c.final()]).toString('utf8'); };
  /** The body of an answer from outside, counted while it is read: over `max` it is given up (leaving the loop cancels it) and counts as empty. */
  async function readUpTo(r, max) { const parts = []; let n = 0; for await (const c of r.body ?? []) { n += c.length; if (n > max) return Buffer.alloc(0); parts.push(c); } return Buffer.concat(parts); }
  /** Preview pictures kept in memory: 24 per workshop, and 40 MB for all workshops together (the workshop that adds one gives up its oldest first). */
  const PICTURES = 40_000_000; const pictureBytes = () => [...links.values()].reduce((a, l) => a + [...l.pictures.values()].reduce((b, p) => b + p.buf.length, 0), 0);
  function keepPicture(l, task, pic) {
    l.pictures.set(task, pic);
    while (l.pictures.size > 24 || (l.pictures.size > 1 && pictureBytes() > PICTURES)) l.pictures.delete(l.pictures.keys().next().value);
    if (pictureBytes() > PICTURES) l.pictures.delete(task);
  }
  const links = new Map(); // workshop id -> { stopReports, status, devices: Map(dev_id -> info), timer }
  const mask = (a) => String(a).replace(/^(.).*(@.*)$/, '$1…$2');

  async function call(path, { token, json } = {}) {
    const r = await fetch(API + path, { method: json ? 'POST' : 'GET', headers: { 'User-Agent': UA, Accept: 'application/json', ...(json ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: json ? JSON.stringify(json) : undefined, signal: AbortSignal.timeout(15_000) });
    let j = null; try { j = JSON.parse((await readUpTo(r, 8_000_000)).toString('utf8')); } catch { j = null; } // (a page of the library with 100 spools: about 60 kB)
    return { status: r.status, j: j && typeof j === 'object' ? j : {}, read: isObj(j) };
  }
  /**
   * The printers of the account. Only an answer of the cloud itself is a list: a refusal, a fault or a page of something in front of
   * it (429, 5xx, no JSON) is an error, or the workshop stood there "verbunden" without a printer until the next start. 401 says the
   * access has ended (`final`); 403 can also come from what stands in front of the cloud, so it is shown as that and asked again.
   */
  async function listDevices(token) {
    const r = await call('/v1/iot-service/api/user/bind', { token });
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('auth'), { auth: true, final: r.status === 401 });
    if (r.status >= 400 || !r.read) throw new Error('list');
    return devicesOut(r.j);
  }
  async function uidOf(token) {
    const r = await call('/v1/design-user-service/my/preference', { token }); const uid = r.j.uid ?? r.j.uidStr;
    if (uid !== undefined && /^\d{1,30}$/.test(String(uid))) return String(uid);
    const p = await call('/v1/user-service/my/profile', { token }); const u2 = p.j.uid ?? p.j.uidStr;
    if (u2 !== undefined && /^\d{1,30}$/.test(String(u2))) return String(u2);
    throw new Error('uid');
  }

  function stop(wid) { const l = links.get(wid); if (!l) return; clearTimeout(l.timer); clearTimeout(l.retry); clearInterval(l.again); for (const dev of l.devices.values()) clearTimeout(dev.jobTimer); try { l.stopReports?.(); } catch { /* closed */ } links.delete(wid); }
  /** Merge one status message; the printers send partial updates, so earlier values stay. */
  function merge(l, wid, devId, print) {
    const cur = l.devices.get(devId); if (!cur || !print || typeof print !== 'object') return;
    const before = cur.live ?? {};
    const next = addReport({ raw: cur.raw, come: cur.come }, print), live = liveOf(next.raw); cur.raw = next.raw; cur.come = next.come; cur.live = { ...live, at: Date.now() }; /* reckoned first: a report that cannot be read leaves the picture as it was */ cur.online = true; cur.job = pickJob(cur);
    // a new job (another file, or printing begins): ask the cloud once what it knows about it (weight, filaments)
    const busy = (st) => st === 'RUNNING' || st === 'PREPARE' || st === 'PAUSE';
    if (cur.live.file !== before.file || busy(cur.live.state) !== busy(before.state)) {
      void loadJob(l, wid, cur); // also when a print ends: the list of jobs has a new end
      if (!busy(cur.live.state) && busy(before.state)) void loadFilaments(l, 60_000).then(() => tell(wid, { printers: true })); // a print ended: the weights in the library have changed
    }
    if (!l.timer) l.timer = setTimeout(() => { l.timer = null; tell(wid, { printers: true }); }, 3000); // at most one notice every three seconds
  }
  /**
   * What the cloud knows about the jobs of a printer (its list of print jobs, newest first): title, planned weight and time, the
   * filaments with their share, start and end, and a preview picture. The newest entry counts as the running job only when it is
   * clearly the one the printer reports (same job number, or same title). At most one request a minute per printer; any failure
   * just leaves this out. The addresses of the pictures stay on the server (see the route `cover`).
   */
  async function loadJob(l, wid, dev) {
    const now = Date.now(); if (!l.token) return;
    if (dev.jobAt && now - dev.jobAt < 60_000) { // asked a moment ago: once more when the minute is over (a job that began in between)
      if (!dev.jobTimer) dev.jobTimer = setTimeout(() => { dev.jobTimer = null; if (links.get(wid) === l) void loadJob(l, wid, dev); }, 60_000 - (now - dev.jobAt) + 500).unref();
      return;
    }
    dev.jobAt = now;
    try {
      const r = await call(`/v1/user-service/my/tasks?deviceId=${encodeURIComponent(dev.id)}&limit=8`, { token: l.token });
      const hits = (Array.isArray(r.j.hits) ? r.j.hits : []).filter(isObj).slice(0, 8); if (!hits.length || links.get(wid) !== l) return;
      dev.task = hits[0]; // the newest entry as it came, for the diagnosis
      const list = hits.map((t) => { const o = taskOut(t); if (o.id && typeof t.cover === 'string' && coverOk(t.cover)) { l.covers.set(o.id, t.cover); o.cover = true; } return o; }).filter((o) => o.id || o.title);
      if (l.covers.size > 200) for (const k of [...l.covers.keys()].slice(0, l.covers.size - 200)) l.covers.delete(k);
      dev.recent = list; dev.first = list[0] && (list[0].id === String(hits[0].id) || list[0].title) ? list[0] : undefined; dev.job = pickJob(dev);
      tell(wid, { printers: true });
    } catch { /* the cloud did not answer: no weights, no list */ }
  }
  /**
   * The filament library of the account (GET design-user-service/my/filament/v2, pages of 100; described by community projects, not by
   * Bambu). Kept in memory and asked again at most every five minutes (a button may ask after 30 seconds); a failure keeps the old list
   * and is tried again after a minute at the earliest (otherwise every request would ask the cloud again while the error lasts).
   */
  async function loadFilaments(l, minAgeMs = 300_000) {
    const now = Date.now(); if (!l.token) return; if (l.libBusy) return l.libBusy; // a running question first: whoever asks meanwhile waits for its answer
    if ((l.libAt && now - l.libAt < minAgeMs) || (l.libTriedAt && now - l.libTriedAt < Math.min(minAgeMs, 60_000))) return;
    l.libTriedAt = now;
    l.libBusy = (async () => {
      try {
        const ids = [...l.devices.keys()]; const list = []; let raw = null;
        for (let page = 0, offset = 0; page < 10; page += 1) {
          const r = await call(`/v1/design-user-service/my/filament/v2?offset=${offset}&limit=100`, { token: l.token });
          if (r.status === 401 || r.status === 403) { l.libError = 'anmeldung'; return; } if (r.status >= 400) { l.libError = 'fehler'; return; }
          const hits = (Array.isArray(r.j.hits) ? r.j.hits : []).filter(isObj); raw ??= hits[0] ?? null;
          for (const f of hits) { const o = filamentOut(f, ids); if (o.id) list.push(o); }
          offset += hits.length; const total = within(r.j.total, 0, 100_000); if (!hits.length || total === undefined || offset >= total || list.length >= 1000) break;
        }
        l.library = list; l.libAt = Date.now(); l.libError = null; l.libRaw = raw;
      } catch { l.libError = 'fehler'; } finally { l.libBusy = null; }
    })();
    return l.libBusy;
  }
  /** The newest entry of the cloud's list, if it is clearly the job the printer reports (same job number, or same title). */
  function pickJob(dev) {
    const t = dev.task, first = dev.first; if (!t || !first) return undefined; const raw = dev.raw ?? {};
    const same = [raw.job_id, raw.task_id].some((v) => (typeof v === 'string' || typeof v === 'number') && String(v) !== '0' && String(t.id) === String(v)) || (typeof t.title === 'string' && t.title && (t.title === raw.subtask_name || t.title === dev.live?.file));
    return same ? first : undefined;
  }
  /** `tries`: how often the list of printers could not be read before this try (it keeps the status of the last one until it knows better). */
  async function start(wid, row, tries = 0) {
    const was = tries ? links.get(wid)?.status : undefined;
    stop(wid); const l = { stopReports: null, status: was ?? 'verbindet', devices: new Map(), timer: null, retry: null, again: null, account: row.account, covers: new Map(), pictures: new Map() }; links.set(wid, l);
    let token; try { token = open(row.token_enc); } catch { l.status = 'anmeldung'; return; }
    l.token = token; // in memory only, for the questions about a job (loadJob)
    try { for (const dev of await listDevices(token)) l.devices.set(dev.id, dev); }
    catch (e) {
      if (links.get(wid) !== l) return;
      l.status = e.auth ? 'anmeldung' : 'fehler'; if (l.status !== was) tell(wid, { printers: true });
      // The cloud did not answer, or not as itself: asked again by itself, or one bad minute at the start of the server kept the printers away until the next one.
      if (!e.final) l.retry = setTimeout(() => { if (links.get(wid) === l) start(wid, row, tries + 1).catch((x) => d.logError?.('bambu-start', x)); }, retryIn(tries)).unref();
      return;
    }
    if (links.get(wid) !== l) return; // stopped or replaced while the cloud was asked: a connection opened now could never be ended
    // A printer that joined the account since: the topics are named when the connection opens, so it is opened anew. Only for a new one:
    // a list that is empty for once must not take the printers away. Any failure leaves everything as it is.
    l.again = setInterval(() => { listDevices(token).then((list) => { if (links.get(wid) === l && list.some((dev) => !l.devices.has(dev.id))) return start(wid, row); }).catch(() => { /* asked again next time */ }); }, LIST_MS).unref();
    l.stopReports = listen({
      uid: row.uid, token, ids: l.devices.keys(),
      ready() {
        l.status = 'verbunden';
        for (const dev of l.devices.values()) void loadJob(l, wid, dev);
        void loadFilaments(l);
        tell(wid, { printers: true });
      },
      report: (id, print) => merge(l, wid, id, print),
      failed(auth) {
        l.status = auth ? 'anmeldung' : 'fehler';
        tell(wid, { printers: true });
      },
      closed() { if (l.status === 'verbunden') l.status = 'getrennt'; },
    });
  }
  /** Connect every linked workshop when the server starts. Throws when the list cannot be read, so the start chain tries again. */
  async function startAll() { if (!secret) return; for (const row of await q('SELECT workshop_id, account, uid, token_enc FROM bambu')) start(Number(row.workshop_id), row).catch((e) => d.logError?.('bambu-start', e)); }
  /** Close every connection to the cloud (the server is stopping). */
  const stopAll = () => { for (const wid of [...links.keys()]) stop(wid); };

  api.get('/workshops/:id/bambu', wrap(async (req, res) => {
    const { id, role } = await access(req); const l = links.get(id);
    const row = l ? null : await one('SELECT account FROM bambu WHERE workshop_id = ?', [id]);
    res.json({ ok: true, available: !!secret, canManage: role === 'owner', linked: !!(l || row), account: l || row ? mask(l?.account ?? row.account) : null, status: l?.status ?? (row ? 'getrennt' : 'aus'), library: l?.library ? l.library.length : null, libraryAt: l?.libAt ?? null,
      devices: l ? [...l.devices.values()].map((x) => ({ id: x.id, name: x.name, model: x.model, online: x.online, live: x.live ?? null, job: x.job ?? null, recent: x.recent ?? [] })) : [] });
  }));

  // the filament library of the Bambu account (all members read it; `frisch=1`: ask the cloud again if the list is older than 30 seconds)
  api.get('/workshops/:id/bambu/filaments', wrap(async (req, res) => {
    const { id } = await access(req); const l = links.get(id); if (!l) return res.json({ ok: true, linked: false, filaments: [], at: null });
    await loadFilaments(l, req.query.frisch === '1' ? 30_000 : 300_000);
    res.json({ ok: true, linked: true, filaments: l.library ?? [], at: l.libAt ?? null, error: l.libError ?? null });
  }));

  // what the printers really send, for finding out why something is not shown (owner only; names, numbers of devices, addresses and file names are blanked)
  api.get('/workshops/:id/bambu/diagnose', wrap(async (req, res) => {
    const { id } = await access(req, 'owner'); await throttle(req, 'bambu', 10); const l = links.get(id);
    res.json({ ok: true, status: l?.status ?? 'aus', library: l?.library ? { count: l.library.length, error: l.libError ?? null, first: scrub(l.libRaw ?? null) } : { count: null, error: l?.libError ?? null }, devices: l ? [...l.devices.values()].map((x) => ({ model: x.model, online: x.online, live: x.live ? { ...x.live, file: x.live.file ? '…' : undefined, nr: x.live.nr ? '…' : undefined } : null, job: x.job ? { ...x.job, id: x.job.id ? '…' : undefined, title: x.job.title ? '…' : undefined } : null, recent: (x.recent ?? []).length, report: scrub(x.raw ?? null), task: scrub(x.task ?? null) })) : [] });
  }));

  // the preview picture of a print job, fetched by the server from Bambu's store and handed on (the browser never calls a foreign address;
  // members only; at most 3 MB, only a real picture of a size a browser can unpack; kept in memory for a while because the addresses expire)
  api.get('/workshops/:id/bambu/cover/:task', wrap(async (req, res) => {
    const { id } = await access(req); const l = links.get(id); const task = String(req.params.task);
    const address = l && /^[\w-]{1,40}$/.test(task) ? l.covers.get(task) : null; if (!address) fail(404, 'Kein Vorschaubild.');
    let pic = l.pictures.get(task);
    if (!pic) {
      await throttle(req, 'bambucover', 120);
      try {
        const r = await fetch(address, { redirect: 'error', headers: { 'User-Agent': UA, Accept: 'image/*' }, signal: AbortSignal.timeout(10_000) });
        const len = Number(r.headers.get('content-length') ?? 0);
        if (r.ok && len <= 3_000_000) { pic = coverPicture(await readUpTo(r, 3_000_000)); }
      } catch { /* not reachable, or a redirect */ }
      if (!pic) fail(404, 'Kein Vorschaubild.');
      keepPicture(l, task, pic);
    }
    res.set({ 'Content-Type': pic.type, 'Content-Length': String(pic.buf.length), 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" }).end(pic.buf);
  }));

  // ask Bambu to send a sign-in code to the account's address (accounts without a password, or when Bambu asks for a code)
  api.post('/workshops/:id/bambu/code', wrap(async (req, res) => {
    await access(req, 'owner'); await throttle(req, 'bambu', 10); if (!secret) fail(503, 'Die Bambu-Anbindung ist auf dem Server nicht eingerichtet.', 'not_configured');
    const account = str(req.body?.account).trim().toLowerCase(); if (!validEmail(account)) fail(400, 'Bitte die E-Mail-Adresse des Bambu-Kontos angeben.');
    await hit(keyOf('bambucode', account), 3); // three codes per address in 15 minutes, whoever asks: the mail goes to that address
    let r; try { r = await call('/v1/user-service/user/sendemail/code', { json: { email: account, type: 'codeLogin' } }); }
    catch { fail(502, 'Die Bambu-Cloud ist gerade nicht erreichbar.', 'bambu'); }
    if (r.status >= 400) fail(502, 'Bambu hat den Code nicht verschickt. Bitte später noch einmal.', 'bambu');
    res.json({ ok: true });
  }));

  api.post('/workshops/:id/bambu/login', wrap(async (req, res) => {
    const { u, id } = await access(req, 'owner'); await throttle(req, 'bambu', 10); if (!secret) fail(503, 'Die Bambu-Anbindung ist auf dem Server nicht eingerichtet.', 'not_configured');
    const account = str(req.body?.account).trim().toLowerCase(); const password = str(req.body?.password, 200); const code = str(req.body?.code, 12).trim();
    if (!validEmail(account) || (!password && !code)) fail(400, 'Bitte E-Mail und Passwort oder den Code aus der Bambu-Mail angeben.');
    let r;
    try { r = await call('/v1/user-service/user/login', { json: code ? { account, code } : { account, password, apiError: '' } }); }
    catch { fail(502, 'Die Bambu-Cloud ist gerade nicht erreichbar.', 'bambu'); }
    const token = typeof r.j.accessToken === 'string' ? r.j.accessToken : '';
    if (!token) {
      if (r.j.loginType === 'verifyCode') return res.json({ ok: true, need: 'code' }); // Bambu wants the code from its mail
      if (r.j.loginType === 'tfa') fail(400, 'Dieses Bambu-Konto nutzt die Zwei-Faktor-Anmeldung. Die wird hier noch nicht unterstützt.', 'bambu');
      fail(401, 'Bambu hat die Anmeldung abgelehnt. Bitte Zugangsdaten prüfen.', 'bambu');
    }
    let uid; try { uid = await uidOf(token); } catch { fail(502, 'Die Anmeldung hat geklappt, aber Bambu hat die Kontonummer nicht geliefert.', 'bambu'); }
    const row = { account, uid, token_enc: seal(token) };
    await q('INSERT INTO bambu (workshop_id, account, uid, token_enc, linked_by, updated_at) VALUES (?, ?, ?, ?, ?, NOW()) ON DUPLICATE KEY UPDATE account = VALUES(account), uid = VALUES(uid), token_enc = VALUES(token_enc), linked_by = VALUES(linked_by), updated_at = NOW()', [id, account, uid, row.token_enc, u.id]);
    await start(id, row); tell(id, { printers: true });
    res.json({ ok: true, devices: links.get(id)?.devices.size ?? 0 });
  }));

  api.post('/workshops/:id/bambu/logout', wrap(async (req, res) => {
    const { id } = await access(req, 'owner'); stop(id); await q('DELETE FROM bambu WHERE workshop_id = ?', [id]); tell(id, { printers: true }); res.json({ ok: true });
  }));

  return { startAll, stop, stopAll, links: () => links.size, ready: !!secret };
}
