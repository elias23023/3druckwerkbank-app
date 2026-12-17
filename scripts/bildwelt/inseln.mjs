// Prepare matched transparent PNGs from Higgsfield, without touching any installed images.
// Usage from repository root: node scripts/bildwelt/inseln.mjs [insel-heute ...]
import sharp from 'sharp';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { motive } from './katalog.mjs';

const root = resolve('../bildstudio');
import { clearSky } from './freistellen.mjs';
const out = join(root, 'konturen');
const list = motive.filter(m => ['haupt','projekt'].includes(m.kind) && m.phase === 'tag');
const names = process.argv.slice(2);
if (names.some(name => !list.some(m => m.id === name))) throw Error('Unknown island');
sharp.cache(false);
sharp.concurrency(2);
await fs.mkdir(out, { recursive:true });

// Tiny disconnected flecks on otherwise transparent backgrounds can skew a trim.
// Work at 1/4 resolution, then keep a soft border for blades of grass and the waterfall.
function silhouette(pixels, width, height) {
  const scale = 4;
  const w = Math.ceil(width / scale), h = Math.ceil(height / scale);
  const solid = new Uint8Array(w*h);
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    if (pixels[4*(y*width+x)+3] > 45) solid[(y>>2)*w+(x>>2)] = 1;
  }
  const queue = new Uint32Array(w*h);
  const ids = new Uint32Array(w*h);
  let largest = 0, winner = 0, number = 0;
  for (let i=0; i<solid.length; i++) {
    if (!solid[i] || ids[i]) continue;
    ids[i] = ++number;
    let n=1;
    queue[0]=i;
    for (let off=0; off<n; off++) {
      const current=queue[off], x=current%w, y=Math.floor(current/w);
      for (let ny=Math.max(0,y-1); ny<=Math.min(h-1,y+1); ny++) {
        for (let nx=Math.max(0,x-1); nx<=Math.min(w-1,x+1); nx++) {
          const index=ny*w+nx;
          if (!solid[index] || ids[index]) continue;
          ids[index]=number;
          queue[n++]=index;
        }
      }
    }
    if (n>largest) { largest=n;winner=number; }
  }
  if (largest < .09*w*h || largest > .89*w*h) throw Error('Unplausible alpha coverage');
  let left=width, top=height, right=0, bottom=0;
  solid.fill(0);
  for (let j=0; j<ids.length; j++) if (ids[j]===winner) {
    const x=j%w, y=Math.floor(j/w);
    for(let k=Math.max(0,y-2);k<=Math.min(h-1,y+2);k++)
      solid.fill(1,k*w+Math.max(0,x-2),k*w+Math.min(w,x+3));
    left=Math.min(left, x*scale);
    top=Math.min(top, y*scale);
    right=Math.max(right, (x+1)*scale);
    bottom=Math.max(bottom, (y+1)*scale);
  }
  for (let y=0; y<height; y++) for(let x=0; x<width; x++) {
    const a=4*(y*width+x)+3;
    if (!solid[(y>>2)*w+(x>>2)] || pixels[a] < 6) pixels[a]=0;
  }
  left=Math.max(0,left-4); top=Math.max(0,top-4);
  return {left,top,width:Math.min(width,right+4)-left,height:Math.min(height,bottom+4)-top};
}

async function source(file, id) {
  const original=sharp(file);
  const m=await original.metadata();
  if (!m.hasAlpha) throw Error('Missing transparent channel');
  const {data,info}=await original.resize({width:2800,withoutEnlargement:true})
    .toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  clearSky(id,data,info);
  const box=silhouette(data,info.width,info.height);
  return {data,info,box};
}

function prepare(input,box,w,h) {
  return sharp(input.data,{raw:input.info}).extract(box).resize(w,h,{fit:'fill',kernel:'lanczos3'}).raw().toBuffer();
}
async function pair({id,kind}) {
  const folder=join(out,id);
  if (existsSync(join(folder,'meta.json'))) return;
  const day=join(root,id+(kind==='haupt' && id!=='insel-heute'?'-zwei':'')+'.png');
  const night=join(root,id+'-nacht.png');
  if (!existsSync(day) || !existsSync(night)) return;
  const a=await source(day,id), b=await source(night,id);
  const w=Math.min(a.box.width,2048);
  const h=Math.round(a.box.height*w/a.box.width);
  const raw={width:w,height:h,channels:4};
  const sameSize=a.info.width===b.info.width && a.info.height===b.info.height;
  const sameBox=sameSize && Object.keys(a.box).every(k=>Math.abs(a.box[k]-b.box[k])<=8);
  const A=await prepare(a,a.box,w,h);
  // A transparent waterfall can end a few pixels earlier in moonlight.
  // Try the native coordinates before stretching one entire island to fit.
  const B=await prepare(b,sameSize?a.box:b.box,w,h);
  let shared=0, area=0;
  for(let i=3;i<A.length;i+=4) {
    if (A[i]>100 || B[i]>100) area++;
    if (A[i]>100 && B[i]>100) shared++;
    // Fill the small uncovered fringes from shaded daylight pixels. Never add a second silhouette.
    if(A[i]>0 && B[i]<80) for (let c=i-3;c<i;c++) B[c]=A[c]*.66;
    B[i]=A[i];
  }
  const overlap=+(shared/area).toFixed(5);
  if (overlap<.95) throw Error('Check geometry, overlap '+overlap);
  await fs.mkdir(folder,{recursive:true});
  const variants = [256,640,1254];
  for(const [suffix,buf] of [['',A],['-nacht',B]]) {
    const key=id+suffix;
    const image=sharp(buf,{raw});
    const sizes=[...variants];
    if (kind==='haupt' || !suffix) sizes.push(2048);
    for(const width of sizes) {
      await image.clone().resize(width).webp({quality:width<500?87:83,alphaQuality:100,effort:4})
        .toFile(join(folder,key+'-'+width+'.webp'));
    }
    if (kind==='haupt') await image.clone().png().toFile(join(folder,key+'.png'));
    else await image.clone().webp({quality:95,alphaQuality:100}).toFile(join(folder,key+'.webp'));
  }
  const meta={id,w,h,overlap,box:a.box,nightBox:b.box,sameBox};
  await fs.writeFile(join(folder,'meta.json'),JSON.stringify(meta));
  console.log(id,w,h,overlap,sameBox?'original':'aligned');
}

for(const m of list) {
  if (names.length && !names.includes(m.id)) continue;
  try { await pair(m); } catch (error) { console.error(m.id,error.message); process.exitCode=1; }
}
