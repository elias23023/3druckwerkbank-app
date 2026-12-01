// node scripts/bambu-test.mjs   the reading of printer reports (server/bambu.js), without a printer and without a database
import { mergeReport, liveOf, scrub, taskOut, coverOk, pictureType } from '../server/bambu.js';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const full = { gcode_state: 'RUNNING', mc_percent: 42, mc_remaining_time: 73, subtask_name: 'Halter', nozzle_temper: 219.6, nozzle_target_temper: 220, bed_temper: 60.2, bed_target_temper: 60, chamber_temper: 34, layer_num: 120, total_layer_num: 300, spd_lvl: 2, stg_cur: 0, wifi_signal: '-45dBm', cooling_fan_speed: '12', nozzle_diameter: '0.4', print_error: 0, hms: [], lights_report: [{ node: 'chamber_light', mode: 'on' }],
  ams: { tray_now: '2', ams: [{ id: '0', humidity: '4', temp: '24.5', tray: [{ id: '0', tray_type: 'PLA', tray_sub_brands: 'PLA Basic', tray_color: '000000FF', remain: 85, tray_weight: '1000', nozzle_temp_min: '190', nozzle_temp_max: '230', tag_uid: 'A1B2C3D400000000' }, { id: '1' }, { id: '2', tray_type: 'PETG', tray_color: 'FF8800FF', remain: -1, tray_weight: '1000', tag_uid: '0000000000000000' }, { id: '3', tray_type: 'TPU', tray_color: 'zzz' }] }] },
  vt_tray: { id: '254', tray_type: 'ASA', tray_color: 'FFFFFFFF', remain: 0 }, sn: '01S00C123456789', ipcam: { rtsp_url: 'rtsps://192.168.1.2/x' } };
let raw = mergeReport(undefined, full); let l = liveOf(raw);
ok('state, percent, time, file', l.state === 'RUNNING' && l.percent === 42 && l.remainingMin === 73 && l.file === 'Halter', JSON.stringify(l));
ok('temperatures with targets', l.nozzle === 220 && l.nozzleTarget === 220 && l.bed === 60 && l.bedTarget === 60 && l.chamber === 34, JSON.stringify(l));
ok('layers, speed, stage, wifi, fan, light', l.layer === 120 && l.layers === 300 && l.speed === 2 && l.stage === 0 && l.wifi === -45 && l.fan === 80 && l.light === true && l.nozzleSize === '0.4', JSON.stringify(l));
ok('no error, no notices', l.error === undefined && l.hms === undefined);
const t = l.ams?.[0]?.trays ?? [];
ok('AMS unit: humidity, temperature, four trays', l.ams?.length === 1 && l.ams[0].humidity === 4 && l.ams[0].temp === 25 && t.length === 4, JSON.stringify(l.ams));
ok('tray with a tag: type, name, colour, rest, weight, temperatures', t[0].type === 'PLA' && t[0].name === 'PLA Basic' && t[0].color === '#000000' && t[0].remain === 85 && t[0].grams === 1000 && t[0].tempMin === 190 && t[0].tempMax === 230 && t[0].tag === true, JSON.stringify(t[0]));
ok('empty tray', t[1].empty === true && t[1].slot === 1);
ok('tray without a tag: rest unknown', t[2].type === 'PETG' && t[2].color === '#ff8800' && t[2].remain === undefined && t[2].tag === undefined, JSON.stringify(t[2]));
ok('a broken colour is left out', t[3].type === 'TPU' && t[3].color === undefined);
ok('active tray and the spool outside', l.trayNow === 2 && l.ext?.type === 'ASA' && l.ext.slot === 254, JSON.stringify(l.ext));
// partial updates, as P1 and A1 send them
raw = mergeReport(raw, { mc_percent: 43, nozzle_temper: 221 }); l = liveOf(raw);
ok('a partial report keeps the rest', l.percent === 43 && l.nozzle === 221 && l.file === 'Halter' && l.ams?.[0]?.trays.length === 4 && l.bedTarget === 60);
raw = mergeReport(raw, { ams: { ams: [{ id: '0', tray: [{ id: '0', remain: 80 }] }] } }); l = liveOf(raw);
ok('one field of one tray changes, the others stay', l.ams[0].trays[0].remain === 80 && l.ams[0].trays[0].type === 'PLA' && l.ams[0].trays[2].type === 'PETG' && l.ams[0].humidity === 4, JSON.stringify(l.ams[0]));
raw = mergeReport(raw, { ams: { tray_now: '255', ams: [{ id: '0', tray: [{ id: '2' }] }] } }); l = liveOf(raw);
ok('a tray that is only its id is empty now', l.ams[0].trays[2].empty === true && l.ams[0].trays[0].type === 'PLA' && l.trayNow === 255);
raw = mergeReport(raw, { ams: { ams: [{ id: '1', humidity: '2', tray: [{ id: '0', tray_type: 'ABS', tray_color: '112233FF' }] }] } }); l = liveOf(raw);
ok('a second AMS unit is added', l.ams.length === 2 && l.ams[1].trays[0].type === 'ABS' && l.ams[1].humidity === 2);
ok('nonsense is ignored', JSON.stringify(liveOf({ gcode_state: 5, mc_percent: 'x', nozzle_temper: 99999, ams: { ams: 'no', tray_now: 'abc' }, vt_tray: 7, wifi_signal: 12 })) === '{}' && JSON.stringify(liveOf(null)) === '{}' && JSON.stringify(liveOf([1])) === '{}');
ok('prototype keys never get into the picture', (() => { const m = mergeReport({}, JSON.parse('{"__proto__": {"x": 1}, "constructor": {"y": 2}, "a": 1}')); return m.a === 1 && ({}).x === undefined && !Object.prototype.hasOwnProperty.call(m, 'constructor'); })());
ok('error and notices', (() => { const e = liveOf({ print_error: 83935248, hms: [{ attr: 1, code: 2 }, { attr: 3, code: 4 }] }); return e.error === 83935248 && e.hms === 2; })());
const sc = scrub(raw);
ok('diagnosis: structure stays, names and addresses are blanked', sc.sn === '…' && sc.subtask_name === '…' && sc.ipcam.rtsp_url === '…' && sc.ams.ams[0].tray[0].tray_type === 'PLA' && sc.ams.ams[0].tray[0].tag_uid === '…' && sc.mc_percent === 43, JSON.stringify(sc).slice(0, 300));
const task = taskOut({ id: 123456789, title: 'Halter v3', weight: 48.26, costTime: 5400, startTime: '2026-11-30T10:00:00Z', endTime: '2026-11-30T11:30:00Z', status: 2, cover: 'https://x', amsDetailMapping: [{ ams: 0, sourceColor: '000000FF', filamentType: 'PLA', weight: 40.2 }, { ams: 2, targetColor: '#FF8800', targetFilamentType: 'PETG', weight: 8.06 }, 'x'] });
ok('print job: title, weight, time, dates, filaments, no address', task.id === '123456789' && task.title === 'Halter v3' && task.grams === 48.3 && task.minutes === 90 && task.start === '2026-11-30T10:00:00.000Z' && task.end === '2026-11-30T11:30:00.000Z' && task.status === 2 && task.filaments.length === 2 && task.filaments[1].color === '#ff8800' && task.filaments[1].type === 'PETG' && task.filaments[0].grams === 40.2 && !('cover' in task), JSON.stringify(task));
ok('print job: nonsense gives nothing', JSON.stringify(taskOut({ id: '../x', weight: 'viel', costTime: -3, startTime: 'gestern', amsDetailMapping: 'no' })) === '{}' && JSON.stringify(taskOut(null)) === '{}');
ok('preview picture only from Bambu, https, by name', coverOk('https://public-cdn.bblmw.com/a/b.png?x=1') && coverOk('https://bucket.s3.us-west-2.amazonaws.com/k.png') && !coverOk('http://public-cdn.bblmw.com/a.png') && !coverOk('https://example.org/a.png') && !coverOk('https://bblmw.com.evil.org/a.png') && !coverOk('https://169.254.169.254/latest') && !coverOk('https://user:pw@x.bblmw.com/a') && !coverOk('https://x.bblmw.com:8443/a') && !coverOk('nix'));
ok('picture kinds by content', pictureType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])) === 'image/png' && pictureType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])) === 'image/jpeg' && pictureType(Buffer.from('RIFFxxxxWEBPVP8 ', 'latin1')) === 'image/webp' && pictureType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')) === null && pictureType(Buffer.from('<html>')) === null);
console.log(`${bad ? `${bad} failed` : 'all passed'}`); process.exit(bad ? 1 : 0);
