const sharp = require("sharp");
const fs = require("fs");
const W = 800, H = 450;

function buildMask(data, ch) {
  const water = new Uint8Array(W*H), pale = new Uint8Array(W*H);
  for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
    const i=(y*W+x)*ch, r=data[i], g=data[i+1], b=data[i+2];
    if (b-r>=25) water[y*W+x]=1;
    if (Math.min(r,g,b)>=180) pale[y*W+x]=1;
  }
  const bg=new Uint8Array(W*H), q=[];
  const push=(x,y)=>{const k=y*W+x; if(!bg[k]&&pale[k]){bg[k]=1;q.push(k);}};
  for(let x=0;x<W;x++){push(x,0);push(x,H-1);} for(let y=0;y<H;y++){push(0,y);push(W-1,y);}
  while(q.length){const k=q.pop(),x=k%W,y=(k/W)|0;
    if(x>0)push(x-1,y); if(x<W-1)push(x+1,y); if(y>0)push(x,y-1); if(y<H-1)push(x,y+1);}
  const land=new Uint8Array(W*H);
  for(let k=0;k<W*H;k++) if(!water[k]&&!bg[k]) land[k]=1;
  return land;
}

function components(land, minArea) {
  const seen=new Uint8Array(W*H), comps=[];
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    const k=y*W+x; if(seen[k]||!land[k]) continue;
    const st=[k]; seen[k]=1; const pts=[];
    while(st.length){ const c=st.pop(); const cx=c%W, cy=(c/W)|0; pts.push(c);
      if(cx>0&&land[c-1]&&!seen[c-1]){seen[c-1]=1;st.push(c-1);}
      if(cx<W-1&&land[c+1]&&!seen[c+1]){seen[c+1]=1;st.push(c+1);}
      if(cy>0&&land[c-W]&&!seen[c-W]){seen[c-W]=1;st.push(c-W);}
      if(cy<H-1&&land[c+W]&&!seen[c+W]){seen[c+W]=1;st.push(c+W);} }
    if(pts.length>=minArea) comps.push(pts);
  }
  comps.sort((a,b)=>b.length-a.length);
  return comps;
}
function stats(pts){ let sx=0,sy=0,x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(const k of pts){const x=k%W,y=(k/W)|0; sx+=x;sy+=y; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;}
  return { n:pts.length, cx:+(sx/pts.length/W*100).toFixed(1), cy:+(sy/pts.length/H*100).toFixed(1),
    bbox:[+(x0/W*100).toFixed(1),+(y0/H*100).toFixed(1),+(x1/W*100).toFixed(1),+(y1/H*100).toFixed(1)] }; }
function partition(ptsArr, seeds){
  const inComp=new Uint8Array(W*H); for(const k of ptsArr) inComp[k]=1;
  const owner=new Int8Array(W*H).fill(-1); let frontier=[];
  seeds.forEach((s,i)=>{ let best=-1,bd=1e9;
    for(const k of ptsArr){const dx=(k%W)-s[0],dy=((k/W)|0)-s[1];const d=dx*dx+dy*dy; if(d<bd){bd=d;best=k;}}
    owner[best]=i; frontier.push(best); });
  while(frontier.length){ const next=[];
    for(const k of frontier){ const x=k%W, cy=(k/W)|0;
      for(const nb of [x>0?k-1:-1, x<W-1?k+1:-1, cy>0?k-W:-1, cy<H-1?k+W:-1]){
        if(nb<0||!inComp[nb]||owner[nb]>=0) continue; owner[nb]=owner[k]; next.push(nb); } }
    frontier=next; }
  const parts=seeds.map(()=>[]); for(const k of ptsArr) if(owner[k]>=0) parts[owner[k]].push(k);
  return parts;
}

// correct marching squares table
const CASES = {
  0: [], 1: [["B","L"]], 2: [["B","R"]], 3: [["L","R"]], 4: [["T","R"]],
  5: [["T","R"],["B","L"]], 6: [["T","B"]], 7: [["T","L"]], 8: [["T","L"]],
  9: [["T","B"]], 10: [["T","L"],["B","R"]], 11: [["T","R"]], 12: [["L","R"]],
  13: [["B","R"]], 14: [["B","L"]], 15: []
};
function ep(side,x,y){
  if(side==="T") return [x+0.5,y];
  if(side==="B") return [x+0.5,y+1];
  if(side==="L") return [x,y+0.5];
  return [x+1,y+0.5];
}
function loopsFromMask(mask){
  const segs=[];
  const g=(xx,yy)=>(xx<0||yy<0||xx>=W||yy>=H)?0:mask[yy*W+xx];
  for(let y=-1;y<H;y++) for(let x=-1;x<W;x++){
    const a=g(x,y), b=g(x+1,y), c=g(x+1,y+1), d=g(x,y+1);
    const list=CASES[a*8+b*4+c*2+d]; if(!list.length) continue;
    for(const [s1,s2] of list) segs.push([ep(s1,x,y), ep(s2,x,y)]);
  }
  const keyOf=p=>p[0]+"|"+p[1];
  const map=new Map();
  segs.forEach((s,i)=>{ s.forEach(p=>{ const k=keyOf(p); if(!map.has(k)) map.set(k,[]); map.get(k).push(i); }); });
  const used=new Uint8Array(segs.length), loops=[];
  for(let i=0;i<segs.length;i++){
    if(used[i]) continue;
    used[i]=1; const start=segs[i][0]; let cur=segs[i][1]; const pts=[start,cur];
    let guard=0;
    while(guard++<500000){
      const cands=(map.get(keyOf(cur))||[]).filter(j=>!used[j]);
      if(!cands.length) break;
      const j=cands[0]; used[j]=1;
      const s=segs[j]; const nxt=(keyOf(s[0])===keyOf(cur))?s[1]:s[0];
      cur=nxt; pts.push(cur);
      if(keyOf(cur)===keyOf(start)) break;
    }
    if(pts.length>8) loops.push(pts);
  }
  return loops;
}
function simplifyClosed(pts, tol){
  // split at farthest point from pts[0] then RDP both halves
  let far=0, fd=-1;
  for(let i=1;i<pts.length;i++){ const dx=pts[i][0]-pts[0][0], dy=pts[i][1]-pts[0][1]; const d=dx*dx+dy*dy; if(d>fd){fd=d;far=i;} }
  const A=pts.slice(0,far+1), B=pts.slice(far).concat([pts[0]]);
  const r=rdp(A,tol).slice(0,-1).concat(rdp(B,tol).slice(0,-1));
  return r;
}
function rdp(pts,tol){
  if(pts.length<3) return pts;
  const [x1,y1]=pts[0], [x2,y2]=pts[pts.length-1];
  let idx=-1,maxd=0;
  for(let i=1;i<pts.length-1;i++){ const [px,py]=pts[i];
    const num=Math.abs((y2-y1)*px-(x2-x1)*py+x2*y1-y2*x1);
    const den=Math.hypot(y2-y1,x2-x1)||1e-6; const dd=num/den;
    if(dd>maxd){maxd=dd;idx=i;} }
  if(maxd<=tol) return [pts[0],pts[pts.length-1]];
  return rdp(pts.slice(0,idx+1),tol).slice(0,-1).concat(rdp(pts.slice(idx),tol));
}
function polyArea(p){ let a=0; for(let i=0;i<p.length;i++){ const q=p[(i+1)%p.length]; a+=p[i][0]*q[1]-q[0]*p[i][1]; } return Math.abs(a)/2; }
function polysOf(pts,minAreaPct){
  const mask=new Uint8Array(W*H); for(const k of pts) mask[k]=1;
  const loops=loopsFromMask(mask); const out=[];
  for(const lp of loops){
    const simp=simplifyClosed(lp,1.0);
    if(simp.length<4) continue;
    const pct=simp.map(([x,y])=>[+(x/W*100).toFixed(2),+(y/H*100).toFixed(2)]);
    const a=+polyArea(pct).toFixed(2);
    if(a<minAreaPct) continue;
    out.push({ area:a, pts:pct });
  }
  out.sort((a,b)=>b.area-a.area);
  return out;
}

(async ()=>{
  const {data,info}=await sharp("../../_tmp_wm2/wm2-flat.webp").resize(W,H,{fit:"fill"}).raw().toBuffer({resolveWithObject:true});
  const land=buildMask(data,info.channels);
  const comps=components(land,120);
  const big=comps[0];
  const parts=partition(big,[[30/100*W,29/100*H],[46/100*W,17/100*H]]);
  const regions=[];
  regions.push({ tag:"tristain", polys: polysOf(parts[0], 0.3) });
  regions.push({ tag:"manalia",  polys: polysOf(parts[1], 0.3) });
  for(let i=1;i<comps.length;i++){
    const polys=polysOf(comps[i], 0.02);
    if(!polys.length) continue;
    regions.push({ tag:"comp"+i, st: stats(comps[i]), polys });
  }
  fs.writeFileSync("../../_tmp_wm2/regions2.json", JSON.stringify(regions));
  regions.forEach(r=>console.log(r.tag, r.st?JSON.stringify(r.st):"", "polys:", r.polys.length, r.polys.map(p=>p.area).join(",")));

  const hues=["#e53935","#d81b60","#8e24aa","#5e35b1","#3949ab","#1e88e5","#00897b","#43a047","#7cb342","#c0ca33"];
  let svg=`<svg width="1600" height="900" xmlns="http://www.w3.org/2000/svg">`;
  regions.forEach((r,ri)=>{
    const col=hues[ri%hues.length];
    r.polys.forEach(p=>{
      const d=p.pts.map((q,j)=>`${j?"L":"M"}${(q[0]*16).toFixed(1)},${(q[1]*9).toFixed(1)}`).join("")+"Z";
      svg+=`<path d="${d}" fill="${col}" fill-opacity="0.4" stroke="${col}" stroke-width="2.5"/>`;
    });
    if(r.st){ const cx=r.st.cx*16, cy=r.st.cy*9;
      svg+=`<text x="${cx}" y="${cy}" font-family="Consolas" font-size="20" font-weight="bold" fill="#111" stroke="#fff" stroke-width="4" paint-order="stroke">${r.tag}</text>`; }
    else { const p0=r.polys[0]; let cx=0,cy2=0; for(const q of p0.pts){cx+=q[0];cy2+=q[1];} cx=cx/p0.pts.length*16; cy2=cy2/p0.pts.length*9;
      svg+=`<text x="${cx}" y="${cy2}" font-family="Consolas" font-size="20" font-weight="bold" fill="#111" stroke="#fff" stroke-width="4" paint-order="stroke">${r.tag}</text>`; }
  });
  svg+=`</svg>`;
  const base=await sharp("../../_tmp_wm2/wm2-flat.webp").resize(1600,900).png().toBuffer();
  await sharp(base).composite([{input:Buffer.from(svg)}]).png().toFile("../shots/wm2-regions2.png");
  console.log("preview written");
})();
