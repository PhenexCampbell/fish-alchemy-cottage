const sharp=require("sharp");
(async()=>{
  const SRC="../../_tmp_wm2/wm-new-02.png";
  const {data,info}=await sharp(SRC).raw().toBuffer({resolveWithObject:true});
  const W=info.width,H=info.height,ch=info.channels;
  const idx=(x,y)=>(y*W+x)*ch;

  // 水印 = 比周围更亮的一层白：拿大半径模糊当背景，逐像素比较
  const bg=await sharp(SRC).blur(20).raw().toBuffer({resolveWithObject:true});
  const bd=bg.data;
  const BX0=2300,BY0=1240;
  const mask=new Uint8Array(W*H);
  let cnt=0;
  for(let y=BY0;y<H;y++) for(let x=BX0;x<W;x++){
    const i=idx(x,y);
    const d=(data[i]-bd[i])+(data[i+1]-bd[i+1])+(data[i+2]-bd[i+2]);
    if(d>=18){ mask[y*W+x]=1; cnt++; }
  }
  console.log("mask px",cnt);
  // 膨胀 6px
  const dm=new Uint8Array(W*H);
  for(let y=BY0;y<H;y++) for(let x=BX0;x<W;x++){
    if(!mask[y*W+x]) continue;
    for(let dy=-6;dy<=6;dy++) for(let dx=-6;dx<=6;dx++){
      const nx=x+dx,ny=y+dy; if(nx<0||ny<0||nx>=W||ny>=H) continue; dm[ny*W+nx]=1;
    }
  }
  // 填充：用模糊背景（水面低频），再做两轮 3x3 平滑
  let cur=Buffer.from(data);
  for(let y=BY0;y<H;y++) for(let x=BX0;x<W;x++){
    if(!dm[y*W+x]) continue; const i=idx(x,y);
    cur[i]=bd[i]; cur[i+1]=bd[i+1]; cur[i+2]=bd[i+2];
  }
  for(let pass=0;pass<2;pass++){
    const nx2=Buffer.from(cur);
    for(let y=BY0;y<H;y++) for(let x=BX0;x<W;x++){
      if(!dm[y*W+x]) continue;
      let r=0,g=0,b=0,n=0;
      for(let dy=-2;dy<=2;dy++) for(let dx=-2;dx<=2;dx++){
        const px=x+dx,py=y+dy; if(px<0||py<0||px>=W||py>=H) continue;
        const j=idx(px,py); r+=cur[j]; g+=cur[j+1]; b+=cur[j+2]; n++;
      }
      const i=idx(x,y); nx2[i]=Math.round(r/n); nx2[i+1]=Math.round(g/n); nx2[i+2]=Math.round(b/n);
    }
    cur=nx2;
  }
  const cleaned="../../_tmp_wm2/wm2-clean2.png";
  await sharp(cur,{raw:{width:W,height:H,channels:ch}}).png().toFile(cleaned);
  await sharp(cleaned).extract({left:0,top:0,width:2560,height:1390}).resize(1600,900,{fit:"fill"}).webp({quality:88}).toFile("../../_tmp_wm2/wm2-flat2.webp");
  await sharp(cleaned).extract({left:0,top:0,width:2560,height:1390}).resize(900,506,{fit:"fill"}).webp({quality:86}).toFile("../../_tmp_wm2/wm2-wide.webp");
  await sharp("../../_tmp_wm2/wm2-flat2.webp").extract({left:1280,top:640,width:320,height:260}).resize(640,520).png().toFile("shots/wm-after.png");
  console.log("done", (require("fs").statSync("../../_tmp_wm2/wm2-flat2.webp").size/1024).toFixed(0)+"KB");
})();
