// The rest of the app receives only a close function. No raw MQTT client escapes.
import mqtt from 'mqtt';
import crypto from 'node:crypto';

export function listenToReports({ uid, token, ids, ready, report, failed, closed }, connect = mqtt.connect) {
  const topics = new Map();
  for (const id of ids) {
    if (typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id)) topics.set(`device/${id}/report`, id);
  }
  const client = connect('mqtts://us.mqtt.bambulab.com:8883', {
    username: `u_${uid}`, password: token, clientId: `wb_${crypto.randomBytes(6).toString('hex')}`,
    reconnectPeriod: 30_000, connectTimeout: 15_000, keepalive: 60, protocolVersion: 4, resubscribe: false,
  });
  let active = true;
  const stop = () => {
    if (!active) return;
    active = false;
    client.end(true);
  };
  client.on('connect', () => {
    if (!active) return;
    for (const topic of topics.keys()) client.subscribe(topic);
    ready();
  });
  client.on('message', (topic, payload) => {
    const id = topics.get(topic);
    if (!active || !id || payload.length > 200_000) return;
    let message;
    try { message = JSON.parse(payload.toString('utf8')); } catch { return; }
    // what a printer reports is foreign data of any shape: a report nobody can read is left out, it must never end the server
    if (message?.print) { try { report(id, message.print); } catch { /* left out */ } }
  });
  client.on('error', (err) => {
    if (!active) return;
    const auth = err?.code === 4 || err?.code === 5;
    failed(auth);
    if (auth) stop();
  });
  client.on('close', () => { if (active) closed(); });
  return stop;
}
