#!/bin/bash
# builds the upload-only test variant (direct registration, invite token in the answer, no mail to example.com) into <scratch>/tv
# (every script of server/ goes along, as in scripts/paket.sh: a new module must not have to be named here as well)
# (the folder is made absolute before the cd, and quoted everywhere: a path with a blank must never reach rm -rf in two pieces)
set -e; S="$(realpath -m -- "${1:?Zielordner angeben}")"; rm -rf -- "$S/tv"; mkdir -p -- "$S/tv"; cd "$(dirname "$0")/../server"; cp package.json package-lock.json ./*.js "$S/tv/"; cp -r public "$S/tv/public"
python3 - "$S/tv" <<'PY'
import sys
d=sys.argv[1]
p=d+'/index.js'; s=open(p,encoding='utf-8').read()
a="  if (!mailReady) {\n    // private site:"; assert s.count(a)==1; s=s.replace(a,"  if (true) { // TEST VARIANT: direct registration\n    // private site:");
a="    if (mailer) fail(503, 'Gerade kann"; assert s.count(a)==1; s=s.replace(a,"    if (false) fail(503, 'Gerade kann"); # TEST VARIANT: also where a mail server is set up
a="'INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)', [email, hash, email.split('@')[0].slice(0, 120)]"; assert s.count(a)==1   # TEST VARIANT: an address counts as confirmed, all but the shared test account's (so both kinds are there)
s=s.replace(a,"'INSERT INTO users (email, password_hash, name, email_verified) VALUES (?, ?, ?, ?)', [email, hash, email.split('@')[0].slice(0, 120), email.startsWith('werkbank-test2@') ? 0 : 1]")
open(p,'w',encoding='utf-8').write(s)
p=d+'/workshops.js'; s=open(p,encoding='utf-8').read()
a="    try { await sendMail(email, `3Druckwerkbank: Einladung"; assert s.count(a)==1
s=s.replace(a,"    try { if (!email.endsWith('@example.com')) await sendMail(email, `3Druckwerkbank: Einladung")
a="    if (!mailReady()) fail(503, 'Einladungen brauchen"; assert s.count(a)==1
s=s.replace(a,"    if (!mailReady() && !email.endsWith('@example.com')) fail(503, 'Einladungen brauchen") # TEST VARIANT: runs without a mail server too (local)
a="    tell(id, { members: true }); res.json({ ok: true });\n  }));\n\n  api.post('/workshops/:id/invites/revoke'"; assert s.count(a)==1
s=s.replace(a,"    tell(id, { members: true }); res.json({ ok: true, ...(email.endsWith('@example.com') ? { testToken: token } : {}) });\n  }));\n\n  api.post('/workshops/:id/invites/revoke'")
open(p,'w',encoding='utf-8').write(s)
# TEST VARIANT: the owner starts the clean-up of orphaned files for one workshop at once, without the waiting time
p=d+'/files.js'; s=open(p,encoding='utf-8').read()
a="  return { pathOf, ready: !!dir, startSweep,"; assert s.count(a)==1
s=s.replace(a,"  api.post('/workshops/:id/files/sweep', wrap(async (req, res) => { const { id } = await access(req, 'owner'); const removed = await sweepWorkshop(id, 0); res.json({ ok: true, removed, used: Number((await one('SELECT COALESCE(SUM(size), 0) AS n FROM files WHERE workshop_id = ?', [id])).n) }); }));\n"+a)
open(p,'w',encoding='utf-8').write(s)
PY
node --check "$S/tv/index.js"; node --check "$S/tv/workshops.js"; node --check "$S/tv/files.js"
