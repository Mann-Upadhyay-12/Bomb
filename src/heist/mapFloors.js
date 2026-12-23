// Reads map screenshots for the Map tab: which floor a screenshot shows (walls, doors, stairs and crates seen
// before) and how it goes onto that floor's map without leaving old player dots behind. The reading, matching
// and merging code is copied from https://heist-new.pages.dev/ (Cipher desk 6.4); the exports at the bottom are ours.
let hmFrame, hmMerge, hmPlayer, hmObjects, hmRank, hmRemember;

/* Floor observations use the same (uncropped) 640 × 493 coordinate space.
   A player is a display layer only, never part of the stored floor. */
(()=>{
  const W=640,H=493,C=24,R=18,N=C*R,S=W/26,
    edge=i=>Math.round((i+1)*S), mid=i=>(i+1.5)*S;
  function scan(d,findPlayer){
    const visible=new Uint8Array(N),lit=new Uint8Array(N);
    let player=null,score=0,count=0,players=0;
    for(let j=0,k=0;j<R;j++)for(let i=0;i<C;i++,k++){
      const x=Math.floor(mid(i)),y=Math.floor(mid(j));
      let sR=0,sG=0,sB=0,occupied=0,cr=0,cg=0,cb=0;
      // Use the centre of each tile, excluding walls and the outside grid.
      // Most of the patch must be above the background so a label on an
      // entrance doesn't appear to fill part of a courtyard.
      for(let v=-6;v<=6;v++)for(let u=-6,p=4*((y+v)*W+x-6);u<=6;u++,p+=4){
        const r=d[p],g=d[p+1],b=d[p+2];
        if(r+g+b>=49 && d[p+3]>127)occupied++;
        sR+=r;sG+=g;sB+=b;
        if(findPlayer && u*u+v*v<=30){cr+=r;cg+=g;cb+=b;}
      }
      if(occupied<106)continue;
      visible[k]=1;count++;
      // The game's unobserved hatch and flat blue fog have distinct,
      // tightly clustered colours even in the lossy WebP images.
      lit[k]=+(sR+sG+sB>104*169 || (sR<14.4*169 && sG>29*169));
      if(!findPlayer)continue;
      // Thumbnail compression can desaturate the pawn. Compare the mean
      // of the 97 centre pixels with its dark ring and pale outer halo.
      cr/=97;cg/=97;cb/=97;
      const core=cr+cg+cb;
      const bright=core>=512&&cr>173&&cg>168&&cr>=cb-5;
      // A red token can overlap the pawn. Require a strong circular
      // highlight around it to distinguish a plain red marker or crate.
      const covered=cr>109&&cr>cg+20&&cr>cb+29&&cg>68;
      if(!bright&&!covered)continue;
      let ring=0,halo=0,contrast=0,neutral=0;
      for(let t=0;t<24;t++){
        const a=t*Math.PI/12,u=Math.cos(a),v=Math.sin(a);
        const at=r=>4*(Math.floor(mid(i)+r*u)+Math.floor(mid(j)+r*v)*W);
        const p=at(8.25),q=at(10.85);
        const inner=d[p]+d[p+1]+d[p+2],outer=d[q]+d[q+1]+d[q+2];
        ring+=inner;halo+=outer;
        if(outer>inner+30)contrast++;
        if(d[q+1]>99&&d[q+2]>90&&Math.abs(d[q]-d[q+1])<55&&Math.abs(d[q+1]-d[q+2])<55)neutral++;
      }
      const disc=bright&&core>ring/24+92&&(ring<24*275||(cr>220&&cr>cg+18&&cg>cb+32&&core>ring/24+235)||(halo>24*305&&contrast>=8));
      if(!disc&&!(covered&&neutral>=20&&halo>24*400&&halo-ring>24*72&&contrast>=16))continue;
      players++;
      const quality=core+(halo-ring)/24;
      if(quality>score){score=quality;player={x:mid(i),y:mid(j)};}
    }
    return {visible,lit,count,player,players};
  }
  hmFrame=canvas=>{
    if(canvas.width!==W||canvas.height!==H)throw Error('Expected a 640 × 493 floor image.');
    const image=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H);
    const info=scan(image.data,true);
    // Blackout omits the normal border/grid and leaves only a few lit cells.
    let grid=0;
    for(let y=0;y<H;y+=5){
      const p=y*W*4;
      if(image.data[p+1]+image.data[p+2]>49)grid++;
    }
    const blackout=info.count<160 || (grid<8 && info.count<275);
    if(blackout)info.lit.set(info.visible);
    return {...info,blackout,image};
  };
  // Find which tile owns a pixel, and any tile sharing its wall. The extra
  // band lets a newly opened door erase both halves of the closed leaf.
  function axis(length,n){
    const primary=new Int16Array(length),near=new Int16Array(length);
    for(let p=0;p<length;p++){
      const f=(p+.5)/S-1,i=Math.floor(f),gap=(f-i)*S;
      const q=gap<3.25?i-1:gap>S-3.25?i+1:-1;
      primary[p]=i>=0&&i<n?i:-1;near[p]=q>=0&&q<n?q:-1;
    }
    return {primary,near};
  }
  const X=axis(W,C),Y=axis(H,R);
  function isLeaf(d,p){
    const r=d[p],g=d[p+1],b=d[p+2];
    return (r>157&&r>b+57&&g>120) || (g>142&&g>r+43&&g>b+16) ||
           (r>178&&r>g+63&&r>b+43) || (g>140&&b>145&&r+58<g);
  }
  function boundary(d,p){
    const r=d[p],g=d[p+1],b=d[p+2];
    return isLeaf(d,p) || (g>=87 && b>=100 && r>g-40 && b>=g-25 && b<=g+39);
  }
  function partial(dst,src,visible){
    const old=new Uint8ClampedArray(dst.buffer),data=new Uint8ClampedArray(src.buffer);
    const known=(x,y)=>x>=0&&y>=0&&visible[y*C+x];
    for(let y=edge(0)-4;y<=edge(R)+4;y++){
      const j=Y.primary[y],jy=Y.near[y];
      for(let x=edge(0)-4,p=y*W+x;x<=edge(C)+4;x++,p++){
        const i=X.primary[x],ix=X.near[x];
        const a=p*4;
        if(known(i,j)){
          let q=p;
          // A clipped cell at the edge of vision has a dark antialiased
          // fringe. Use its inner sample so a revisit does not draw a grid.
          if(ix>=0&&!known(ix,j))q+=ix>i?-2:2;
          if(jy>=0&&!known(i,jy))q+=jy>j?-2*W:2*W;
          const b=q*4;
          if(p!==q&&data[a+1]<.80*data[b+1]&&data[b+1]>42&&data[b+1]<135&&
            !isLeaf(data,a)&&!isLeaf(data,b))dst[p]=src[q];
          else dst[p]=src[p];
          continue;
        }
        if(!known(i,jy)&&!known(ix,j)&&!known(ix,jy))continue;
        if(data[a]+data[a+1]+data[a+2]>160)dst[p]=src[p];
        else if((known(ix,j)||known(i,jy))&&(boundary(old,a) || (old[a]>70&&old[a]>old[a+1]+30))){
          // A hidden tile must keep its floor, but not the old half-door.
          // Sample away from the lit side, including at the outer border.
          const sx=known(ix,j)?x+(mid(ix)>x?-5:5):x,sy=known(i,jy)?y+(mid(jy)>y?-5:5):y;
          dst[p]=dst[sy*W+sx];
        }
      }
    }
  }
  function full(dst,src,frame,prior){
    // The full frame supplies the latest real exterior, including destroyed
    // walls. Only restore detail now hidden by the interior fog of war.
    const next=new Uint32Array(src);
    for(let j=0,k=0;j<R;j++)for(let i=0;i<C;i++,k++){
      if(frame.lit[k] || !frame.visible[k] || !prior?.lit[k])continue;
      const x0=edge(i),x1=edge(i+1),y0=edge(j),y1=edge(j+1);
      const lit=(x,y)=>x>=0&&y>=0&&frame.lit[y*C+x];
      for(let y=y0;y<y1;y++)for(let x=x0,p=y*W+x;x<x1;x++,p++){
        const ix=X.near[x],jy=Y.near[y],a=4*p;
        const exterior=x<28||y<28||x>=612||y>=465;
        if(ix>=0||jy>=0||exterior){
          // Keep observed walls intact even where they cross a fogged tile.
          const active=exterior||lit(ix,j)||lit(i,jy)||(ix>=0&&!frame.visible[j*C+ix])||(jy>=0&&!frame.visible[jy*C+i]);
          if(boundary(frame.image.data,a) || (active && boundary(prior.data,a)))continue;
        }
        next[p]=dst[p];
      }
    }
    dst.set(next);
  }
  // Estimate the illumination on neutral surfaces only. A moving beam,
  // guard or other icon is game state and must never set an exposure peak.
  const floorTone=(r,g,b)=>b-g>=5&&g-r>=8&&b-r>=20&&b<=148&&g<=125;
  function surface(d,x,y){
    let blue=0,wood=0,orange=0,sr=0,sg=0,sb=0,s2=0,wr=0,wg=0,wb=0,w2=0;
    for(let j=y-8;j<=y+8;j++)for(let i=x-8,p=4*(j*W+i);i<=x+8;i++,p+=4){
      const r=d[p],g=d[p+1],b=d[p+2];
      if(floorTone(r,g,b)){blue++;sr+=r;sg+=g;sb+=b;s2+=g*g;}
      else if(r>g+6&&g>b+5&&g>30&&r<196){
        wood++;wr+=r;wg+=g;wb+=b;w2+=g*g;
        if(r>g+45&&r>b+73)orange++;
      }
    }
    if(blue>162&&s2/blue-(sg/blue)**2<96)return [1,sr/blue,sg/blue,sb/blue];
    if(wood>180&&orange<40&&w2/wood-(wg/wood)**2>70){
      // A guard's orange field can also cover a slatted crate. Its bright
      // perimeter distinguishes the tint from the wood's own highlights.
      let rim=0;
      for(let v=-11;v<=11;v++)for(let u=-11;u<=11;u++){
        if(Math.abs(u)<10&&Math.abs(v)<10)continue;
        const p=4*((y+v)*W+x+u),r=d[p],g=d[p+1],b=d[p+2];
        if(r>148&&r-g>50&&g-b>32)rim++;
      }
      if(rim<10)return [2,wr/wood,wg/wood,wb/wood];
    }
    return null;
  }
  function actorFloor(d,x,y){
    // A room floor is darker than a corridor. Sample the blue channel just
    // outside the pawn, where the warm glow affects it least.
    const blue=[];
    for(let t=0;t<48;t++){
      const a=t*Math.PI/24,u=Math.floor(x+14*Math.cos(a)),v=Math.floor(y+14*Math.sin(a)),p=4*(v*W+u);
      const r=d[p],g=d[p+1],b=d[p+2];
      if(g>65&&g<157&&b>67&&b<155&&Math.abs(g-r)<34&&Math.abs(g-b)<25)blue.push(b);
    }
    blue.sort((a,b)=>a-b);
    return blue.length>=4&&blue[blue.length>>1]<113?[1,56,78,89]:[1,70,103,122];
  }
  function cleanActor(d,{x,y},tone,frame){
    const cx=Math.floor(x/S)-1,cy=Math.floor(y/S)-1,tones=[];
    for(let j=Math.max(0,cy-1);j<=Math.min(R-1,cy+1);j++)
      for(let i=Math.max(0,cx-1);i<=Math.min(C-1,cx+1);i++){
        const k=j*C+i;
        if(frame.lit[k])tones[k]=(i===cx&&j===cy)?tone:surface(d,Math.floor(mid(i)),Math.floor(mid(j)));
      }
    for(let v=Math.floor(y)-21;v<=Math.floor(y)+21;v++)for(let u=Math.floor(x)-21;u<=Math.floor(x)+21;u++){
      const dx=u+.5-x,dy=v+.5-y,r=Math.hypot(dx,dy);
      if(r>=21)continue;
      const ox=X.primary[u],oy=Y.primary[v];
      const t=ox>=0&&oy>=0?tones[oy*C+ox]:null;
      if(!t||t[0]!==1)continue;
      const p=4*(v*W+u),R=d[p],G=d[p+1],B=d[p+2];
      if(G>190&&Math.max(Math.abs(dx),Math.abs(dy))>10.15){
        const stride=Math.abs(dx)>Math.abs(dy)?W*4:4;
        if(d[p+1-stride*6]>174&&d[p+1+stride*6]>174)continue;
      }
      if(r>=12.1&&(G<56||G>166||R-G>26||G-B>26||B-G>42||isLeaf(d,p)))continue;
      // Fill only the pawn and its glow. Sample each neighboring tile
      // independently, so the replacement never spills onto a crate.
      const w=Math.min(1,(21-r)/6);
      for(let m=0;m<3;m++)d[p+m]+=(t[1+m]-d[p+m])*w;
    }
  }
  function soften(d,light,origin){
    // Feather short runs of clear floor on both sides of a join. Always
    // sample beyond the feather so repeated visits do not blur the map.
    for(let k=0;k<N;k++)if(light[4*k]===1){
      const i=k%C,j=k/C|0;
      for(let v=0;v<2;v++){
        if(v?j===R-1:i===C-1)continue;
        const next=k+(v?C:1);
        if(origin[k]===origin[next]||light[next*4]!==1||
          Math.abs(light[next*4+3]-light[k*4+3])>25)continue;
        const step=(v?W:1)*4,span=v?i:j;
        for(let u=edge(span);u<edge(span+1);u++){
          const mid=4*(v?edge(j+1)*W+u:u*W+edge(i+1)),a=mid-step*8,b=mid+step*7;
          if(!floorTone(d[a],d[a+1],d[a+2])||!floorTone(d[b],d[b+1],d[b+2])||
            Math.abs(d[a+1]-light[k*4+2])>11||Math.abs(d[b+1]-light[next*4+2])>11)continue;
          let barrier=false;
          for(let p=a+step;p<b;p+=step){
            if(d[p+1]>132||d[p]>d[p+1]+4||d[p+2]>d[p+1]+43||
              d[p+1]>Math.max(d[a+1],d[b+1])+13){barrier=true;break;}
          }
          if(barrier)continue;
          for(let t=1,p=a+step;t<15;t++,p+=step){
            const f=t/15,w=.87*(1-Math.abs(2*f-1));
            for(let m=0;m<3;m++)d[p+m]+=w*(d[a+m]+f*(d[b+m]-d[a+m])-d[p+m]);
          }
        }
      }
    }
  }
  function expose(d,before,frame,prior){
    // Four bytes per tile make undo independent of the most recent frame.
    // A hidden tile keeps its exposure. A visible effect takes priority
    // over the stored floor until it is seen clear again.
    const next=prior?prior.slice():new Uint8Array(N*4),origin=new Uint8Array(N);
    const player=frame.player;
    const actor=player?(Math.floor(player.y/S)-1)*C+Math.floor(player.x/S)-1:-1;
    const under=player?actorFloor(d,player.x,player.y):null;
    if(player)cleanActor(d,player,under,frame);
    for(let j=0,k=0;j<R;j++)for(let i=0;i<C;i++,k++){
      if(!frame.lit[k])continue;
      const q=k*4,old=next[q],now=k===actor?under:surface(d,Math.floor(mid(i)),Math.floor(mid(j)));
      if(!now){if(old)next[q]=old|4;continue;}
      const mode=now[0];
      if((old&3)!==mode || next[q+2]<=now[2]+.5){
        origin[k]=k===actor?2:1;
        for(let c=0;c<4;c++)next[q+c]=Math.round(now[c]);
        continue;
      }
      next[q]=mode;
      const dr=next[q+1]-now[1],dg=next[q+2]-now[2],db=next[q+3]-now[3];
      const x0=edge(i),x1=edge(i+1),y0=edge(j),y1=edge(j+1);
      for(let y=y0;y<y1;y++)for(let x=x0,p=4*(y*W+x);x<x1;x++,p+=4){
        const r=d[p],g=d[p+1],b=d[p+2];
        if(mode===1){
          if(!floorTone(r,g,b))continue;
          // Reuse the brightest clean sample. If the previous image was
          // occluded, carry only the scene's lighting, never its pixels.
          if(old===1&&floorTone(before[p],before[p+1],before[p+2])&&
            Math.abs(before[p+1]-g-dg)<19){
            d[p]=before[p];d[p+1]=before[p+1];d[p+2]=before[p+2];continue;
          }
        }else if(old===2&&x>=x0+2&&x<x1-2&&y>=y0+2&&y<y1-2){
          d[p]=before[p];d[p+1]=before[p+1];d[p+2]=before[p+2];continue;
        }else if(r<g||g<b||isLeaf(d,p))continue;
        d[p]+=dr;d[p+1]+=dg;d[p+2]+=db;
      }
    }
    soften(d,next,origin);
    return next;
  }
  hmMerge=(canvas,frame,previousPlayer,prevLight)=>{
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const out=ctx.getImageData(0,0,W,H),dst=new Uint32Array(out.data.buffer);
    const src=new Uint32Array(frame.image.data.buffer),prior=previousPlayer?scan(out.data,false):null;
    if(prior)prior.data=out.data;
    const before=prevLight?out.data.slice():null;
    if(frame.blackout)partial(dst,src,frame.visible);
    else full(dst,src,frame,prior);
    const next=expose(out.data,before,frame,prevLight);
    ctx.putImageData(out,0,0);
    return next;
  };
  hmPlayer=(ctx,player)=>{
    if(!player)return;
    const {x,y}=player;
    ctx.save();
    const light=ctx.createRadialGradient(x-1,y-1,0,x,y,7);
    light.addColorStop(0,'#ffe7ad');light.addColorStop(1,'#f0b766');
    ctx.beginPath();ctx.arc(x,y,9.7,0,2*Math.PI);ctx.fillStyle='#f3f1da';ctx.fill();
    ctx.beginPath();ctx.arc(x,y,8.8,0,2*Math.PI);ctx.fillStyle='#161c24';ctx.fill();
    ctx.beginPath();ctx.arc(x,y,6.8,0,2*Math.PI);ctx.fillStyle=light;ctx.fill();
    ctx.restore();
  };
})();

/* Read landmarks directly from the new frame, before merging. A blank
   observation is intentionally different from a confirmed clear tile. */
(()=>{
  const pitch=640/26, mid=n=>Math.floor((n+1.5)*pitch);
  function inspect(d,x,y){
    // Ignore wall bands. Horizontal / vertical profiles preserve thin
    // stair treads and slats even when the local light level changes.
    const X=new Float32Array(19),Y=new Float32Array(19);
    let red=0,green=0,blue=0,warm=0,smooth=0,lo=255,hi=0;
    for(let v=0;v<19;v++){
      for(let u=0,p=4*((y+v-9)*640+x-9);u<19;u++,p+=4){
        const r=d[p],g=d[p+1],b=d[p+2],a=(r+g+b)/3;
        X[u]+=a/19;Y[v]+=a/19;
        if(!v||!u||u===18||v===18)continue;
        red+=r;green+=g;blue+=b;
        if(r>g+3&&g>b+2)warm++;
        if(g>r+7&&b>g+6)smooth++;
        lo=Math.min(lo,a);hi=Math.max(hi,a);
      }
    }
    const r=red/289,g=green/289,b=blue/289;
    const peak=(z,i)=>Math.max(z[i-1],z[i],z[i+1]);
    const range=z=>Math.max(...z)-Math.min(...z);
    // The four horizontal bars have three dark gaps. A lit door leaf,
    // for example, is a single diagonal and doesn't give this pattern.
    const base=(Y[5]+Y[9]+Y[14])/3;
    if(Math.min(peak(Y,3),peak(Y,7),peak(Y,11),peak(Y,16))>base+8 &&
       Math.min(peak(Y,7),peak(Y,11))>Y[9]+21 && hi-lo>65 && b-r>12)return 'grille';
    // Wood may be plain with a fine lower rim or have two bright slats.
    // A flat orange alert tint has neither.
    if(warm>238&&r-g>5&&g-b>6&&(r-g<44||g-b>12&&g-b<25&&r-g<100)){
      const middle=(Y[8]+Y[9]+Y[10])/3;
      const rim=Math.max(...Y.subarray(13,18))-middle;
      if(rim>3.0&&hi-lo>9&&hi-lo<105)return 'crate';
    }
    // A counter has a light top with a recessed screen, then a darker
    // body with a horizontal shadow across the bottom of the cell.
    if(Y[9]>Y[13]+16&&Y[13]>Y[18]+12&&Y[3]>Y[14]+13&&
       X[3]+X[15]-X[6]-X[12]>4&&range(X)<32&&range(Y)>40)return 'counter';
    // Check two bright stair rails near the edges, or one rail and a
    // pair of steps in a straight section. Require cyan under the lines.
    if(g-r>26&&b-g>10&&g>54&&hi-lo<92){
      const side=(z,w)=>{
        const core=(z[7]+z[9]+z[11])/3;
        return Math.max(z[0],z[1])+Math.max(z[17],z[18])-2*core>18&&
               Math.min(Math.max(z[0],z[1]),Math.max(z[17],z[18]))>core+6&&
               range(w)>10;
      };
      const steps=(z,w)=>{
        // The last visible step of a dark stair can lose one rail.
        if(range(z.subarray(3,16))>9||Math.max(z[0],z[18])-z[9]<13)return false;
        for(let i=3;i<16;i++){
          if(w[i]-Math.max(w[i-3],w[i+3])>6)return true;
        }
        return false;
      };
      if(side(X,Y)||side(Y,X)||steps(X,Y)||steps(Y,X))return 'stairs';
    }
    // Only call an observed blue floor clear when the centre is smooth
    // and unoccluded. Exclude danger overlays, icons, actors and fog.
    if(smooth>275&&hi-lo<31&&g>=32&&b>=49&&(g>42||g-r>=20)){
      // Light falloff is gradual. Sharp bars can remain on dim stairs.
      for(let i=3;i<16;i++){
        if(2*X[i]-X[i-2]-X[i+2]>14||2*Y[i]-Y[i-2]-Y[i+2]>14)return '';
      }
      return 'clear';
    }
    return '';
  }
  hmObjects=frame=>{
    const out=Array(432).fill(''),p=frame.player;
    for(let k=0;k<432;k++){
      if(!frame.visible[k]||!frame.lit[k])continue;
      const x=mid(k%24),y=mid(Math.floor(k/24));
      if(p&&Math.abs(x-p.x)<12&&Math.abs(y-p.y)<12)continue;
      out[k]=inspect(frame.image.data,x,y);
    }
    return out;
  };
})();

/* Compare only observations, never the inferred outline drawn on a blank floor.
   Each doorway is keyed by its hinge segment, whether open or shut. */
(()=>{
const W=24,H=18,N=W*H,S=640/26,V=(W+1)*H,L=V+W*(H+1);
const UNKNOWN=0,CLEAR=1,WALL=2,YELLOW=3,RED=4,GREEN=5,BLUE=6,GAP=7;
const total=a=>a.reduce((s,x)=>s+x,0),door=t=>t>=YELLOW&&t<=BLUE;
const edges=[];
for(let rot=0;rot<=1;rot++)for(let y=0;y<H+rot;y++)for(let x=0;x<W+1-rot;x++){
 const u=x+y*W;
 edges.push({x:(x+1+rot*.5)*S,y:(y+1+(1-rot)*.5)*S,rot,
   a:rot?(y?u-W:-1):(x?u-1:-1),b:rot?(y===18?-1:u):(x===24?-1:u)});
}
function classifyEdges(f){
 const bits=new Uint8Array(L),data=f.image.data;
 const tint=new Uint8Array(640*493),light=new Uint8Array(640*493);
 // A camera edge borders a broad red-tinted patch. Look off the
 // centreline on both sides so a single exposed segment is enough.
 const cameraFill=new Uint8Array(tint.length);
 for(let i=0,j=0;i<tint.length;i++,j+=4){
   const r=data[j],g=data[j+1],b=data[j+2];
   if(r>181&&g>151&&r>g+7&&r-g<54&&g>b+38)tint[i]=YELLOW;
   // A narrow red door resampled in Blackout loses saturation and
   // picks up some blue from the adjacent floor.
   else if((r>181&&g>102&&r-g>53&&r-b>46&&b>=g-12)||
           (f.blackout&&r>133&&g>70&&r-g>35&&r-b>19&&b>g+5&&b<g+31))tint[i]=RED;
   else if(g>148&&g>r+42&&g>b+24)tint[i]=GREEN;
   else if(b>134&&g>119&&g-r>56&&b-r>74&&b>g-9)tint[i]=BLUE;
   if(r>79&&r-g>24&&r-b>15&&b>=g-12)cameraFill[i]=1;
   if(g>(f.blackout?141:92)&&g>=r-3&&b>=g-4&&b-r<84)light[i]=g;
 }
 // A resampled player halo can look like a short wall or a door.
 // Mask the disc while keeping the actual tile boundary (12.3 px away).
 if(f.player){
   const {x,y}=f.player;
   for(let v=Math.floor(y)-11;v<=y+11;v++)for(let u=Math.floor(x)-11;u<=x+11;u++){
     if((u+.5-x)**2+(v+.5-y)**2<11.4**2)light[v*640+u]=tint[v*640+u]=0;
   }
 }
 // A door is a short stroke. Reject the edge of a filled area unless
 // there is a separate bright, thick stroke on top of that area.
 function redDoor(pos,step,sign=1,slope=0){
   let left=0,right=0,strong=0;
   for(let t=-8;t<=8;t+=2){
     const z=slope*(t+9),q=pos(t*sign,z);
     for(const gap of [5,8]){
       left+=cameraFill[pos(t*sign,z-gap)];
       right+=cameraFill[pos(t*sign,z+gap)];
     }
     let core=0;
     for(let j=q-2*step;j<=q+2*step;j+=step)if(tint[j]===RED&&data[4*j]>=205)core++;
     if(core>=2)strong++;
   }
   if(Math.max(left,right)<9)return true;
   if(strong<6)return false;
   // Door leaves stop short of their cell corners. Even a saturated
   // camera outline continues to the corners or into the next cell.
   let tails=0;
   for(const t of [-13,-12,-11,11,12,13]){
     const q=pos(t*sign,slope*(t+9));
     for(let j=q-2*step;j<=q+2*step;j+=step)if(tint[j]===RED){tails++;break;}
   }
   return tails<=2;
 }
 const actor=f.player?(Math.floor(f.player.y/S)-1)*W+Math.floor(f.player.x/S)-1:-2;
 const votes=new Uint8Array(8);
 for(let i=0;i<L;i++){
   const {a,b,x,y,rot}=edges[i];
   if(!f.visible[a]&&!f.visible[b])continue;
   const lit=!!(f.lit[a]||f.lit[b]),both=!!(f.lit[a]&&f.lit[b]);
   const pos=(t,z)=>Math.floor(x+(rot?t:z))+640*Math.floor(y+(rot?z:t));
   const step=rot?640:1;
   // A wall is a narrow continuous stroke. A bright patch of floor lacks
   // its sharp cross-edge contrast. Ignore the ends shared with other walls.
   let solid=0,peak=0,kind=0;
   votes.fill(0);
   for(let t=-8;t<=8;t+=2){
     const p=pos(t,0);
     let best=0,seen=0;
     for(let q=p-2*step;q<=p+2*step;q+=step){
       if((a!==actor||q>p-2*step)&&(b!==actor||q<p+2*step))best=Math.max(best,light[q]);
       if(tint[q])seen|=1<<tint[q];
     }
     if(best>0 && (best>158||best>=Math.min(data[(p-step*4)*4+1],data[(p+step*4)*4+1])+27))solid++;
     for(let col=3;col<=6;col++)if(seen&(1<<col))votes[col]++;
   }
   for(let col=3;col<=6;col++)if(votes[col]>peak){peak=votes[col];kind=col;}
   if(solid>=7){bits[i]=WALL;continue;}
   if(lit&&peak>=7){
     // A colored hazard or a display case can have the same tint as
     // a closed door. Door strokes are thin with a gap at each end.
     let broad=0;
     for(const t of [-6,-2,2,6])for(const z of [-5,5])if(tint[pos(t,z)]===kind)broad++;
     if(broad<3){
       // Leave a camera edge unknown. It supplies no evidence for a
       // new door, a blocked passage or an opening on a later view.
       if(kind!==RED||redDoor(pos,step))bits[i]=kind;
       continue;
     }
   }
   if(lit){
     // An open door projects about 15 pixels to one side of its original
     // segment. Sampling a sloped stroke avoids matching a whole lit tile.
     let angle=0,style=0;
     for(const sign of [1,-1])for(const side of [-1,1]){
       votes.fill(0);
       for(let t=0;t<9;t++){
         const q=pos((t-4)*2.05*sign,(1.25+t*1.58)*side);
         let c=tint[q]||tint[q+step]||tint[q-step];
         if(c)votes[c]++;
       }
       for(let col=3;col<=6;col++)if(votes[col]>angle){
         if(col===RED&&votes[col]>=8&&!redDoor(pos,step,sign,.79*side))continue;
         angle=votes[col];style=col;
       }
     }
     if(angle>=8){bits[i]=style;continue;}
   }
   if(solid<=2&&peak<4){
      if(both)bits[i]=CLEAR;
      else if(f.visible[a]&&f.visible[b])bits[i]=GAP;
   }
 }
 // Cyan display cases (including adjoining cases) form corners and
 // rectangles. A single cyan security door has an isolated hinge.
 const ends=new Uint8Array((W+1)*(H+1));
 function endpoints(i){
   const row=i<V?i:i-V;
   const a=i<V?row:row+Math.floor(row/W);
   return [a,a+(i<V?W+1:1)];
 }
 for(let i=0;i<L;i++)if(bits[i]===BLUE){
   const [a,b]=endpoints(i);ends[a]|=i<V?1:2;ends[b]|=i<V?1:2;
 }
 for(let i=0;i<L;i++)if(bits[i]===BLUE){
   const [a,b]=endpoints(i);
   if(ends[a]===3||ends[b]===3)bits[i]=UNKNOWN;
 }
 return bits;
}
function observation(frame){
 if(!frame.player&&total(frame.lit)<12)frame.lit.fill(0);
 return {edge:classifyEdges(frame),objects:hmObjects(frame),lit:frame.lit,partial:frame.blackout};
}
function envelope(f,c,fl){
 const err=s=>{throw Error(s)};
 // Blank runs have no guessed perimeter. A complete screenshot can
 // supply the outline for that floor only. Partial views never do.
 const m=fl.full||(c.manual?null:fl.index?c.upper:c.base);
 if(!m)return 0;
 const expected=total(m);
 const miss=mask=>f.visible.reduce((n,v,k)=>n+ +(v!==mask[k]),0);
 const wrong=f.visible.reduce((s,v,k)=>s+ +(v&&!m[k]),0);
 if(f.blackout){
   const cell=(Math.floor(f.player.y/S)-1)*24+Math.floor(f.player.x/S)-1;
   // Allow a small border discrepancy on the target floor only.
   // Reject islands wholly outside the building.
   let remote=0;
   for(let k=0;k<N;k++)if(f.visible[k]&&!m[k]){
     if(!m[k+W]&&!m[k-W]&&!(k%W&&m[k-1])&&!(k%W!==W-1&&m[k+1]))remote++;
   }
   if(!m[cell]||remote>0||wrong>Math.max(Math.min(2,Math.floor(f.count*.12)),Math.floor(f.count*.04)))
     err('Revealed tiles fall outside the floor outline.');
   return f.visible.reduce((n,v,k)=>n+ +(v&&!m[k]&&!fl.seen[k]),0);
 }
 const distance=miss(m),limit=Math.max(6,Math.round(expected*.034));
 if(fl.full){
   if(distance>Math.max(7,.024*expected))err('The outline differs from the earlier floor map.');
   return 0;
 }
 if(c.type==='Museum'&&miss(fl.index?c.base:c.upper)+6<distance)
   err(fl.index?'Connected first-floor outline.':'Split upper-floor outline.');
 if(distance>limit){
   const agrees=c.review&&c.fit<.69&&distance<=f.count*.12&&c.supports?.(f.visible);
   if(!agrees)err('The visible footprint does not match this floor.');
 }
 return 0;
}
function checkFrame(f,c,obs){
 let good=0,blank=0;
 const p=f.image.data;
 for(let x=5;x<640;x+=11)for(const y of [6,482]){
   const k=4*(x+y*640);
   if(p[k+3]>190&&p[k]<30&&p[k+1]<42&&p[k+2]<54&&p[k+2]>p[k]+5)good++;
   blank++;
 }
 if(good<blank*.84||f.count<1||f.players>1)throw Error('Use one complete game map, including its dark margins.');
 if(f.blackout&&!f.player)throw Error('No player found. Use the complete Blackout screenshot.');
 if(f.blackout&&!c.blackout&&!c.manual)throw Error('This is a Blackout view. Check the building or edit its modifier.');
 if(!f.blackout&&!f.player&&obs.edge.filter(t=>t===WALL).length<18)throw Error('No recognizable floor plan. Use an unmarked game screenshot.');
}
function compare(obs,fl,mask){
 const prev=fl.evidence;
 const h={wall:0,door:0,crate:0,stairs:0,other:0,overlap:0,clear:0,changed:0,newDoor:0,newObject:0,moved:0,blocked:0,compared:0};
 let score=0;
 if(prev){
   for(let i=0;i<L;i++){
     const p=prev.edge[i],q=obs.edge[i],e=edges[i];
     if(!p||!q)continue;
     const inside=mask[e.a]&&mask[e.b];
     if(!inside&&!door(p)&&!door(q))continue;
     h.compared++;
     if(p===WALL&&q===WALL){h.wall++;score+=1.25;}
     else if(door(p)&&door(q)){h.door++;score+=p===q?5.5:2.8;}
     else if(q===WALL&&p!==WALL){
       if(p===CLEAR||door(p)){h.blocked++;score-=4.3;}
       else {h.changed++;score-=1.25;}
     }else if(door(q)){
       if(p===WALL||p===CLEAR){h.newDoor++;score-=7;}
     }else if(p===WALL){
       // The reverse can be legitimate after blasting or removing a wall.
       h.changed++;score-=q===CLEAR?1.7:.72;
     }else if(door(p)&&q===CLEAR){h.changed++;score-=.8;}
     else if(q===CLEAR&&p===CLEAR){h.clear++;score+=.075;}
   }
   for(let i=0;i<N;i++){
     if(obs.lit[i]&&fl.seen[i])h.overlap++;
     const p=prev.objects[i],q=obs.objects[i];
     if(!p||!q||p==='clear'&&q==='clear')continue;
     if(p===q){
       if(q==='stairs'||q==='grille'){h.stairs++;score+=6;}
       else if(q==='crate'){h.crate++;score+=3.5;}
       else{h.other++;score+=2.75;}
     }else if(q!=='clear'){
       h.newObject++;score-=p==='clear'?7:5;
     }else {h.moved++;score-=p==='crate'?1.75:3.5;}
   }
 }
 const conflicts=h.blocked+h.newDoor+h.newObject;
 const positives=h.wall+h.door+h.crate+h.stairs+h.other;
 const badEdges=h.blocked+h.newDoor+h.changed;
 // Empty matches on an outer wall are common to every floor. Require
 // interior evidence and a margin over the next candidate.
 const hard=(badEdges>Math.max(8,h.compared*.16)&&badEdges>h.wall*.48)||
      (conflicts>=4&&conflicts>positives*.6);
 const credible=!hard&&score>=4.5&&(positives>=2||h.door+h.stairs>=1)&&
   (!conflicts||(!obs.partial&&positives>=conflicts*9+4));
 return {score,hard,credible,conflicts,positives,h};
}
function remember(old,obs){
 const edge=old?old.edge.slice():new Uint8Array(L),objects=old?old.objects.slice():Array(N).fill('');
 for(let i=0;i<L;i++){
   const q=obs.edge[i];
   if(!q)continue;
   if(q===GAP&&edge[i])continue;
   if(q===CLEAR&&door(edge[i]))continue;
   edge[i]=q;
 }
 for(let i=0;i<N;i++)if(obs.objects[i])objects[i]=obs.objects[i];
 return {edge,objects};
}
hmRank=(frame,c)=>{
 const obs=observation(frame);
 checkFrame(frame,c,obs);
 const ranks=c.maps.map(fl=>{
   let slight=0;
   try{slight=envelope(frame,c,fl);}catch(e){return {index:fl.index,reject:e.message,score:-Infinity};}
   const mask=fl.full||(c.manual?frame.visible:fl.index?c.upper:c.base);
   const match=compare(obs,fl,mask);
   return {...match,index:fl.index,slight,reject:match.hard?'Multiple walls or fixtures conflict.':''};
 });
 const pool=ranks.filter(t=>!t.reject).sort((l,r)=>r.score-l.score);
 if(!pool.length)return {ranks,best:null,obs}; // ours: the screenshot is still added to the open slot
 const [first,second]=pool;
 // If two maps share a long corridor, one new crate on a formerly lit,
 // empty tile distinguishes them even when the wall counts are high.
 const leads=r=>{
   const gap=first.score-r.score;
   if(gap>=Math.max(3.2,.18*first.score))return true;
   if(gap<6||first.conflicts||(!r.h.newDoor&&!r.h.newObject))return false;
   const a=c.maps[first.index].evidence,b=c.maps[r.index].evidence;
   if(!a||!b)return false;
   return obs.objects.some((q,i)=>q&&q!=='clear'&&a.objects[i]===q&&b.objects[i]==='clear')||
      obs.edge.some((q,i)=>door(q)&&door(a.edge[i])&&(b.edge[i]===CLEAR||b.edge[i]===WALL));
 };
 // One valid outline, e.g. the connected museum plan, can identify a
 // floor without history. Otherwise use the target for a first or disconnected view.
 const decisive=!first.slight&&(!second?(!first.conflicts||first.credible):
    first.credible && pool.slice(1).every(leads));
 // With no selection an empty floor has no identifying features.
 const identified=decisive&&(!c.manual||(c.autoMatch&&first.credible));
 return {ranks,best:identified?first.index:null,obs};
};
hmRemember=remember;
})();

export const MAP_W = 640, MAP_H = 493; // the size everything here works at (a 468 × 360 screenshot, enlarged)

/** What is known about one floor besides its picture. Never changed in place, so undo can keep the old one. */
export const newTrack = () => ({ full: null, player: null, evidence: null, light: null, seen: new Uint8Array(432) });

/** Reads a 640 × 493 screenshot. Throws when it isn't one whole map. */
export const readFrame = canvas => hmFrame(canvas);

/**
 * Which floor is this? tracks: one per floor. building: the picked one, or null (then only what was seen counts).
 * → { floor, how, obs }: how is 'match' (sure), 'here' (stays on `current`), 'guess' (doesn't fit `current`,
 * the likeliest other floor) or 'nofit' (fits none: stays on `current`). Throws when it can't be read as a map.
 */
export function findFloor(frame, tracks, building, current) {
  const maps = tracks.map((t, index) => ({ ...t, index }));
  const c = building
    ? { maps, type: building.type, base: building.outlines[0], upper: building.outlines[1] || building.outlines[0],
        fit: building.fit, supports: building.supports, review: building.unsure, blackout: true }
    : { maps, manual: true, autoMatch: true };
  const { ranks, best, obs } = hmRank(frame, c);
  if (best !== null) return { floor: best, how: 'match', obs };
  if (ranks && ranks[current] && !ranks[current].reject) return { floor: current, how: 'here', obs };
  const open = ranks ? ranks.filter(r => !r.reject).sort((a, b) => b.score - a.score) : [];
  return open.length ? { floor: open[0].index, how: 'guess', obs } : { floor: current, how: 'nofit', obs };
}

/** Draws the screenshot onto the floor's canvas and returns what is now known about the floor. */
export function mergeFrame(canvas, frame, track, obs) {
  const light = hmMerge(canvas, frame, track.player, track.light);
  return {
    light, player: frame.player || track.player, evidence: hmRemember(track.evidence, obs),
    seen: track.seen.map((v, i) => v || frame.lit[i]), full: frame.blackout ? track.full : frame.visible
  };
}

export const drawPlayer = (ctx, player) => hmPlayer(ctx, player);
