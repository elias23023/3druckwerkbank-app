#!/bin/bash
# builds the upload-only test variant (direct registration, invite token in the answer, no mail to example.com) into <scratch>/tv
# (every script of server/ goes along, as in scripts/paket.sh: a new module must not have to be named here as well)
set -e; S="${1:?Zielordner angeben}"; rm -rf $S/tv; mkdir -p $S/tv; cd "$(dirname "$0")/../server"; cp package.json package-lock.json ./*.js "$S/tv/"; cp -r public $S/tv/public
python3 - "$S/tv" <<'PY'
import sys
d=sys.argv[1]
p=d+'/index.js'; s=open(p,encoding='utf-8').read()
a="  if (!mailReady) {\n    // private site:"; assert s.count(a)==1; s=s.replace(a,"  if (true) { // TEST VARIANT: direct registration\n    // private site:");
a="    if (mailer) fail(503, 'Gerade kann"; assert s.count(a)==1; s=s.replace(a,"    if (false) fail(503, 'Gerade kann"); # TEST VARIANT: also where a mail server is set up
open(p,'w',encoding='utf-8').write(s)
p=d+'/workshops.js'; s=open(p,encoding='utf-8').read()
a="    try { await sendMail(email, `3Druckwerkbank: Einladung"; assert s.count(a)==1
s=s.replace(a,"    try { if (email.endsWith('@example.com')) throw Object.assign(new Error('skip'), { skip: true }); await sendMail(email, `3Druckwerkbank: Einladung")
a="    if (!mailReady()) fail(503, 'Einladungen brauchen"; assert s.count(a)==1
s=s.replace(a,"    if (!mailReady() && !email.endsWith('@example.com')) fail(503, 'Einladungen brauchen") # TEST VARIANT: runs without a mail server too (local)
a="    catch (e) { await q('DELETE FROM invites WHERE token_hash = ?', [sha256(token)]);"; assert s.count(a)==1
s=s.replace(a,"    catch (e) { if (e.skip) { tell(id, { members: true }); return res.json({ ok: true, testToken: token }); } await q('DELETE FROM invites WHERE token_hash = ?', [sha256(token)]);")
open(p,'w',encoding='utf-8').write(s)
# TEST VARIANT: the owner starts the clean-up of orphaned files for one workshop at once, without the waiting time
p=d+'/files.js'; s=open(p,encoding='utf-8').read()
a="  return { pathOf, ready: !!dir, startSweep,"; assert s.count(a)==1
s=s.replace(a,"  api.post('/workshops/:id/files/sweep', wrap(async (req, res) => { const { id } = await access(req, 'owner'); const removed = await sweepWorkshop(id, 0); res.json({ ok: true, removed, used: Number((await one('SELECT COALESCE(SUM(size), 0) AS n FROM files WHERE workshop_id = ?', [id])).n) }); }));\n"+a)
open(p,'w',encoding='utf-8').write(s)
PY
node --check $S/tv/index.js; node --check $S/tv/workshops.js; node --check $S/tv/files.js
