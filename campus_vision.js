// Local feature matching. No images or descriptors are sent to an inference service.
window.CampusVision = (() => {
  const builtins = [
    {type:'校猫',name:'来福',src:'cat_laifu.jpg',place:'东门',note:'常在东门附近活动。保持距离，让它主动靠近。'},
    {type:'楼宇',name:'图书馆',src:'ahau_library.jpg',place:'图书馆',note:'主校区智慧广场旁，可继续查步行路线。'},
    {type:'样题',name:'同阶与等价无穷小',src:'gaoshu_infinitesimal.png',note:'请核对原题中 e 的指数是否为 sin x。'}
  ];
  const key='anau_local_gallery_v1', cache=new Map();
  function local(){
    try{return JSON.parse(localStorage.getItem(key)||'[]').filter(r=>['校猫','楼宇'].includes(r.type)&&/^data:image\/jpeg;base64,/.test(r.src)).slice(0,12)}catch{return []}
  }
  function save(rows){localStorage.setItem(key,JSON.stringify(rows));cache.clear()}
  async function decode(src){
    let im=new Image();im.src=src;await im.decode();
    if(!im.naturalWidth||!im.naturalHeight)throw Error('无法读取这张照片');
    return im;
  }
  function scale(im,side){
    let c=document.createElement('canvas'),s=side/Math.max(im.naturalWidth,im.naturalHeight);
    c.width=Math.max(1,Math.round(im.naturalWidth*s));c.height=Math.max(1,Math.round(im.naturalHeight*s));
    let ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';
    ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);return c;
  }
  // YAPE corners across several scales, centroid orientation, 256-bit ORB descriptors.
  function describe(im){
    const points=[],bits=[],J=jsfeat;
    for(const side of [560,448,358,286]){
      let c=scale(im,side),w=c.width,h=c.height;
      if(Math.min(w,h)<52)continue;
      let mat=new J.matrix_t(w,h,J.U8_t|J.C1_t);
      J.imgproc.grayscale(c.getContext('2d').getImageData(0,0,w,h).data,w,h,mat);
      let pool=new Proxy([], {get:(arr,i)=>arr[i]??(arr[i]={})});
      let n=J.yape06.detect(mat,pool,24);
      let pts=pool.slice(0,n).sort((a,b)=>b.score-a.score).slice(0,145);
      if(!pts.length)continue;
      J.imgproc.gaussian_blur(mat,mat,5,1.25);
      for(let p of pts){
        let x=0,y=0;
        for(let v=-12;v<=12;v++)for(let u=-12;u<=12;u++)if(u*u+v*v<=144){
          let m=mat.data[(p.y+v)*w+p.x+u];x+=u*m;y+=v*m;
        }
        p.angle=Math.atan2(y,x);points.push({x:p.x/side,y:p.y/side});
      }
      let d=new J.matrix_t(32,pts.length,J.U8_t|J.C1_t);J.orb.describe(mat,pts,pts.length,d);
      bits.push(...new Uint32Array(d.data.buffer,d.data.byteOffset,pts.length*8));
    }
    return {points,bits:new Uint32Array(bits)};
  }
  function pop(v){v-=v>>>1&0x55555555;v=(v&0x33333333)+(v>>>2&0x33333333);return ((v+(v>>>4)&0x0f0f0f0f)*0x01010101)>>>24}
  function score(q,r){
    const matches=[];
    for(let i=0;i<q.points.length;i++){
      let best=257,next=257,idx=-1;
      for(let j=0;j<r.points.length;j++){
        let d=0;
        for(let k=0;k<8&&d<next;k++)d+=pop(q.bits[8*i+k]^r.bits[8*j+k]);
        if(d<best){next=best;best=d;idx=j}else if(d<next)next=d;
      }
      if(best<67 && best<next*.79)matches.push({a:q.points[i],b:r.points[idx],best,idx});
    }
    // Require distinct, spatially spread matches consistent with one scale / rotation / shift.
    const used=new Set(),pairs=matches.sort((a,b)=>a.best-b.best).filter(m=>!used.has(m.idx)&&used.add(m.idx)).slice(0,90);
    let count=0;
    for(let i=0;i<Math.min(18,pairs.length);i++)for(let j=i+1;j<pairs.length;j++){
      const {a,b}=pairs[i],p=pairs[j],x=p.a.x-a.x,y=p.a.y-a.y,u=p.b.x-b.x,v=p.b.y-b.y,L=x*x+y*y;
      if(L<.006||u*u+v*v<.004)continue;
      const A=(u*x+v*y)/L,B=(v*x-u*y)/L;
      if(A*A+B*B<.055||A*A+B*B>12)continue;
      const cells=new Set();let hits=0;
      for(const m of pairs){
        let dx=m.a.x-a.x,dy=m.a.y-a.y;
        if((A*dx-B*dy+b.x-m.b.x)**2+(B*dx+A*dy+b.y-m.b.y)**2<.00035){
          hits++;cells.add(Math.floor(m.b.x*10)+12*Math.floor(m.b.y*10));
        }
      }
      if(cells.size>=4)count=Math.max(count,hits);
    }
    return count;
  }
  async function match(src){
    const q=describe(await decode(src)),rank=[];
    for(let r of [...builtins,...local()]){
      if(!cache.has(r.src)){
        try{cache.set(r.src,describe(await decode(r.src)))}catch{continue}
      }
      const hits=score(q,cache.get(r.src));
      if(hits>=9)rank.push({...r,hits});
    }
    return rank.sort((a,b)=>b.hits-a.hits).filter((a,i,l)=>i===l.findIndex(b=>a.type===b.type&&a.name===b.name)).slice(0,3);
  }
  async function preview(file){
    if(!/^image\/(png|jpeg|webp|bmp|avif|gif|heic|heif)$/i.test(file.type)||file.size>20000000)throw Error('请选用 20 MB 以内的照片');
    const url=URL.createObjectURL(file);
    try{return scale(await decode(url),960).toDataURL('image/jpeg',.91)}finally{URL.revokeObjectURL(url)}
  }
  return {match,local,save,preview,builtins,thumb:async src=>scale(await decode(src),560).toDataURL('image/jpeg',.86)};
})();
