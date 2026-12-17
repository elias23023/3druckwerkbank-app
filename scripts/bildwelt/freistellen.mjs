// Final masks for this set of Higgsfield originals, measured before trimming.
// The first two coordinates locate a 92-unit detail in the 269 × 244
// contain viewport. Each polyline follows a ridge in the 326 × 206 detail.
// Both lighting variants receive the same cut, including secondary roof peaks.
const ridges = {
  'bereich-garten': [103,76.8,[[130,126,160,125,170,125,201,122]]],
  'art-halterung': [108,65,[[138,119,164,117,185,119]]],
  'art-gehaeuse': [107.5,55,[[139,86,158,82,168,81,186,87]]],
  'art-organizer': [145,46.6,[[153,48,175,48],[223,120,239,122]]],
  'art-reparatur': [107.5,62,[[134,110,162,109,184,111]]],
  'bereich-werkstatt': [135.5,73,[[77,45,87,45],[133,121,160,121,185,122]]],
  'bereich-haushalt': [150.5,48.6,[[156,52,170,52]]],
  'bereich-smarthome': [103,79,[[123,124,159,129,169,130,198,130]]],
  'bereich-technik': [168.5,64,[[139,115,159,114,169,114,190,115]]],
  'elektronik': [172,66,[[76,132,90,132,108,119,127,116,140,130,152,132,170,129,195,126,210,136,246,135]]],
  'ideen': [169.5,47,[[119,114,154,124,169,125,180,123,202,117]]],
  'drucker': [107,67,[[111,120,149,121,164,127,182,124,220,123]]],
  'projekt-garten': [202,69,[[128,123,149,125,166,124,194,117]]],
  'projekt-buero': [163,53,[[117,123,149,123,160,124,174,121,207,127]]],
  'projekt-technik': [101,57,[[95,93,115,80,127,86,131,91,131,110,147,108,153,108,173,107,186,109,190,114,195,80,216,66]]],
  'projekt-deko': [110,61,[[112,117,154,119,178,122,218,122]]],
  'projekt-modell': [175.5,29,[[157,89,173,89],[214,178,229,178]]],
  'druckhuette': [188,96,[[105,126,146,122,163,123,182,123,219,125]]],
  'labor': [164,52,[[143,125,162,122,183,124]]],
  'spulen': [106,71,[[74,136,103,127,127,114,151,119,167,119,181,120,212,111,240,136,267,141]]],
  'metall': [178.5,73,[[131,119,153,121,168,121,174,109,184,102,197,101]]],
  'observatorium': [122.5,68,[[133,100,150,101,151,134,167,134,190,129,216,140]]],
  'planung': [170,43,[[128,122,163,121,191,126]]],
  'pavillon': [87.5,81,[[117,118,153,120,170,121,207,120]]],
  'rahmen': [196,132,[[137,122,154,119,171,122,183,121]]],
  'staffelei': [81.5,144,[[137,121,158,119,186,122]]],
  'projekte': [124.5,53.8,[[144,102,163,89,181,94,189,94]]],
};

export function clearSky(id, data, { width, height }) {
  const entry = ridges[id.slice(6)];
  if (!entry) return;
  const [cx, cy, lines] = entry;
  const s = Math.min(269 / width, 244 / height);
  const x0 = Math.floor((269 - Math.round(width * s)) / 2);
  const y0 = Math.floor((244 - Math.round(height * s)) / 2);
  const w = Math.round(92 / s), h = Math.round(58 / s);
  const left = Math.round((cx - x0) / s - w / 2);
  const top = Math.max(0, Math.round((cy - y0) / s - h * .6));
  for (const points of lines) {
    for (let i = 0; i + 3 < points.length; i += 2) {
      const start = left + Math.round(points[i] * w / 326);
      const stop = left + Math.round(points[i + 2] * w / 326);
      for (let x = start; x < stop; x++) {
        const t = (x - start) / (stop - start);
        const yMax = top + (points[i + 1] * (1 - t) + points[i + 3] * t) * h / 206;
        for (let y = 0; y < yMax; y++) {
          const alpha = (y * width + x) * 4 + 3;
          data[alpha] = Math.round(data[alpha] * Math.max(0, 1 + y - yMax));
        }
      }
    }
  }
}
