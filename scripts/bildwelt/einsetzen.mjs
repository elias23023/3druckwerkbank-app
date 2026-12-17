// Install only verified art, on the staging checkout. Originals stay outside git.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { motive } from './katalog.mjs';

if (execFileSync('git',['branch','--show-current'],{encoding:'utf8'}).trim() !== 'baustelle') throw Error('Nur Baustelle');
const root = '../bildstudio';
const group = process.argv[2];
if (!['welt','inseln'].includes(group)) throw Error('Gruppe welt oder inseln angeben');
const target = 'public/img';
sharp.cache(false);
sharp.concurrency(2);
let count = 0;
async function put(folder,name) {
  if (!/^[a-z0-9-]+\.(?:webp|avif)$/.test(name)) throw Error('Dateiname');
  const path = join(target,name);
  await fs.access(path);
  await fs.copyFile(join(folder,name),path);
  count++;
}

if (group === 'welt') {
  for (const {id,kind} of motive.filter(m => ['himmel','handy'].includes(m.kind))) {
    const folder = join(root,'kulissen',id);
    const files = await fs.readdir(folder);
    const wide = kind === 'himmel';
    if (files.length !== (wide ? 8 : 3)) throw Error(id);
    const source = join('assets-src',wide ? '' : 'szenen',id+'.jpg');
    await fs.access(source);
    await sharp(join(root,id+'.png')).resize(wide ? 3840 : 1290,wide ? 2160 : 2720)
      .jpeg({quality:95,chromaSubsampling:'4:4:4',mozjpeg:true}).toFile(source);
    for (const name of files) await put(folder,name);
  }
  for(const name of ['ideenfenster','sonnenpfad','ideenfenster-nacht','sonnenpfad-nacht']) {
    const art = sharp(join(root,name+'.png'));
    await art.clone().webp({quality:95}).toFile(join('assets-src',name+'.webp'));
    await art.resize(1152,648).webp({quality:86,effort:5}).toFile(join(target,name+'.webp'));
    count++;
  }
} else {
  const file='src/scene/Island.tsx';
  let code=await fs.readFile(file,'utf8');
  const day = motive.filter(m => ['haupt','projekt'].includes(m.kind) && m.phase==='tag');
  if (day.length !== 44) throw Error('Motivliste');
  const pairs=[];
  for(const {id,kind} of day) {
    const folder=join(root,'konturen',id);
    const info=JSON.parse(await fs.readFile(join(folder,'meta.json'),'utf8'));
    if (info.id!==id || info.overlap < .95) throw Error(id);
    const key=id.slice(6);
    const label=key.includes('-') ? "'"+key+"'" : key;
    const pattern=new RegExp('(^|[ ,])('+label+': \\{ w: )\\d+, h: \\d+','m');
    if (!pattern.test(code)) throw Error('Maße fehlen '+id);
    code=code.replace(pattern, (_,space,start)=>space+start+info.w+', h: '+info.h);
    const files=await fs.readdir(folder);
    const sizes=files.filter(n=>/-\d+\.webp$/.test(n));
    if (sizes.length!==(kind==='haupt'?8:7)) throw Error('Größen '+id);
    for(const suffix of ['','-nacht']) {
      const name=id+suffix+(kind==='haupt'?'.png':'.webp');
      await fs.access(join('assets-src',name));
      pairs.push([folder,name]);
    }
    for(const name of sizes) {
      // Only the 2048 day export is optional for smaller project sprites.
      if (kind==='projekt' && name.endsWith('-2048.webp') && info.w<2048 &&
          !(await fs.stat(join(target,name)).catch(()=>null))) continue;
      await put(folder,name);
    }
  }
  for(const [folder,name] of pairs) await fs.copyFile(join(folder,name),join('assets-src',name));
  await fs.writeFile(file,code.replace("ASSET_VERSION = '20261202c'","ASSET_VERSION = '20261217a'")
    .replace(/  \/\/ the six main islands[^\n]*\n[^\n]*\n[^\n]*\n/, '  // Higgsfield, December 2026. Bounds measured on the shared alpha masks after trimming.\n'));
}
console.log(group,count,'Webdateien eingesetzt');
