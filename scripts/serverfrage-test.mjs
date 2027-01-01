#!/usr/bin/env node
// node scripts/serverfrage-test.mjs   "is the server back?" (src/lib/cloud.ts, `askHealth`, `askAgainLater`): asked again after 3, 10,
// then every 30 s while somebody looks at the tab; a tab in the background does not ask and asks at once when it is seen again.
// The real file in the world of the stories (its own clock, its own document), no browser, no server.   (another state: WURZEL=<copy>)
import { Device, Window, World } from './geschichten/welt.mjs';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : typeof info === 'string' ? info : JSON.stringify(info)}`); };

/** One page without an account. `asks`: the seconds at which it asked /health. The server of the stories has no such answer, so it gets one here. */
function page() {
  const w = new World(7), p = new Window(w, 1, new Device(), 'P'), t0 = w.t, asks = [];
  const g = p.parse.constructor('return globalThis')(), fetch = g.fetch; // (the page's own global: the file calls `fetch` by name)
  g.fetch = (url, init) => { if (String(url).endsWith('/api/health')) asks.push(Math.round((w.t - t0) / 1000)); return fetch(url, init); };
  const answer = w.server.answer.bind(w.server); w.server.answer = (uid, path, init) => (path === '/health' ? { configured: true, google: false, user: null } : answer(uid, path, init));
  const since = (s) => asks.filter((x) => x >= s);
  return { w, p, asks, since, now: () => Math.round((w.t - t0) / 1000), ask: async () => { void p.app.cloud.askHealth(); await w.rest(1); } };
}

{ // somebody looks at the tab: the ladder, and silence once the server answered
  const { w, p, asks, since, now, ask } = page(); p.goOffline(); await ask(); await w.rest(119);
  ok('seen, server away: asked again after 3, 10, then every 30 s', asks.length === 6 && asks[1] - asks[0] === 3 && asks[2] - asks[1] >= 10 && asks[2] - asks[1] <= 11 && asks.slice(3).every((x, i) => x - asks[i + 2] >= 30 && x - asks[i + 2] <= 31), asks);
  p.goOnline(); await w.rest(2); const back = now(); await w.rest(600);
  ok('the server is back: asked at once (`online`), and never again after its answer', since(back - 2).length === 1 && since(back).length === 0, asks);
}
{ // the tab goes to the background while the server is away
  const { w, p, asks, since, now, ask } = page(); p.goOffline(); await ask(); await w.rest(1);
  p.show(false); const hid = now(); await w.rest(3600);
  ok('hidden, server away: not one question in an hour', since(hid).length === 0, since(hid));
  const seen = now(); p.show(true); await w.rest(1);
  ok('seen again: asked at once', since(seen).length === 1 && since(seen)[0] === seen, since(seen));
  await w.rest(59); ok('still away and looked at: the ladder goes on', since(seen).length >= 3, since(seen));
  p.show(false); await w.rest(1); const again = now(); p.goOnline(); await w.rest(2);
  ok('hidden, and the browser says the line is back: that question is asked all the same', since(again).length === 1, since(again));
  const done = now(); p.show(true); await w.rest(600); ok('the server answered: looking at the tab asks nothing more', since(done).length === 0, since(done));
}
{ // opened in the background (a link opened in a new tab), the server away
  const { w, p, asks, since, now, ask } = page(); p.goOffline(); p.show(false); await ask(); await w.rest(1800);
  ok('opened in the background, server away: asked once at the start, then it rests', asks.length === 1, asks);
  p.goOnline(); p.events.dispatchEvent(new Event('online')); // (heard already by goOnline; a second word changes nothing)
  await w.rest(5); const t = now(); await w.rest(600); ok('… and is quiet once the server answered', since(t).length === 0 && asks.length === 2, asks);
}
{ // a question on its way when the tab is hidden, and one that fails after the tab is back
  const { w, p, asks, since, now } = page(); p.goOffline(); void p.app.cloud.askHealth(); p.show(false); await w.rest(300);
  ok('hidden while the first question is on its way: it fails and nothing follows', asks.length === 1, asks);
  p.show(true); await w.rest(1); p.show(false); const t = now(); await w.rest(300); ok('a short look: one question, then it rests again', asks.length === 2 && since(t).length === 0, asks);
  p.events.dispatchEvent(new Event('pageshow')); await w.rest(1); ok('a page that is not seen is not woken by `pageshow`', asks.length === 2, asks);
  p.doc.visibilityState = 'visible'; p.events.dispatchEvent(new Event('pageshow')); await w.rest(1); // (back out of the browser's memory, without a word about being seen)
  ok('shown again without the browser saying so (`pageshow`): asked at once', asks.length === 3, asks);
}
console.log(bad ? `\n${bad} check(s) failed` : '\nall checks passed'); process.exit(bad ? 1 : 0);
