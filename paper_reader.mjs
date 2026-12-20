import { getDocument, GlobalWorkerOptions } from './lib/pdfjs/build/pdf.min.mjs';
GlobalWorkerOptions.workerSrc = new URL('lib/pdfjs/build/pdf.worker.min.mjs',import.meta.url).href;
const el=id=>document.getElementById(id);
let task, pdf, pageNum=1, run=0, start, crop, rendering=false;
const canvas=el('pdf'),rect=el('selection');
function info(s){el('progress').textContent=s}
function reset(){start=null;crop=null;rect.hidden=true;el('clip').disabled=true}
function buttons(){el('prev').disabled=rendering||!pdf||pageNum<=1;el('next').disabled=rendering||!pdf||pageNum>=pdf.numPages}
function close(){moving=false;canvas.style.touchAction='none';canvas.style.cursor='crosshair';el('move').textContent='切换滚动';run++;task?.destroy().catch(()=>{});task=null;pdf=null;rendering=false;canvas.hidden=true;reset();buttons()}
async function render(i,token){
  reset();rendering=true;buttons();info('正在加载第 '+i+' 页…');
  try{
    const p=await pdf.getPage(i);if(token!==run)return;
    const v=p.getViewport({scale:1}),port=p.getViewport({scale:Math.min(3,2350/Math.max(v.width,v.height))});
    const off=document.createElement('canvas');off.width=Math.round(port.width);off.height=Math.round(port.height);
    await p.render({canvasContext:off.getContext('2d'),viewport:port}).promise;if(token!==run)return;
    canvas.width=off.width;canvas.height=off.height;canvas.getContext('2d').drawImage(off,0,0);
    pageNum=i;canvas.hidden=false;info('第 '+i+' / '+pdf.numPages+' 页 · 拖动框选一道题，可重新框选。');
  }catch{if(token===run)info('这一页暂时无法预览，请打开原文件。')}
  finally{if(token===run){rendering=false;buttons()}}
}
el('reader').addEventListener('close',close);
el('prev').onclick=()=>render(pageNum-1,run);
el('next').onclick=()=>render(pageNum+1,run);
export async function loadPaper(url){
  close();const token=run;pageNum=1;info('正在读取原卷…');
  try{
    task=getDocument({url,cMapUrl:new URL('lib/pdfjs/cmaps/',location.href).href,cMapPacked:true,standardFontDataUrl:new URL('lib/pdfjs/standard_fonts/',location.href).href,isEvalSupported:false});
    const doc=await task.promise;if(token!==run)return;pdf=doc;await render(1,token);
  }catch{if(token===run)info('原卷暂时无法预览，请联网后重试，或打开原文件。')}
}
function pos(e){
 const b=canvas.getBoundingClientRect();
 return [Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))];
}
let moving=false;
el('move').onclick=()=>{moving=!moving;canvas.style.touchAction=moving?'pan-y':'none';canvas.style.cursor=moving?'auto':'crosshair';el('move').textContent=moving?'切换框选':'切换滚动';info('第 '+pageNum+' / '+pdf.numPages+' 页 · '+(moving?'上下滑动浏览试卷':'拖动框选一道题'))};
canvas.onpointerdown=e=>{if(rendering||!e.isPrimary||moving)return;reset();start=pos(e);canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(!start||!e.isPrimary)return;const [a,b]=start,[x,y]=pos(e);
 crop=[Math.min(a,x),Math.min(b,y),Math.abs(a-x),Math.abs(b-y)];
 rect.hidden=false;['left','top','width','height'].forEach((k,i)=>rect.style[k]=crop[i]*100+'%')};
canvas.onpointerup=e=>{if(!start)return;canvas.onpointermove(e);start=null;if(!crop||crop[2]*canvas.width<38||crop[3]*canvas.height<18){reset();return}el('clip').disabled=false};
canvas.onpointercancel=reset;
el('clip').onclick=()=>{
 if(!crop)return;
 const [x,y,w,h]=crop.map((n,i)=>Math.round(n*(i%2?canvas.height:canvas.width)));
 const out=document.createElement('canvas');out.width=w;out.height=h;
 out.getContext('2d').drawImage(canvas,x,y,w,h,0,0,w,h);
 try{
   const key='paper-'+Date.now();
   sessionStorage.setItem('anau_paper_clip',JSON.stringify({key,page:pageNum,src:out.toDataURL('image/jpeg',.96)}));
   location.assign(el('study').href+'&clip='+key);
 }catch{info('浏览器临时空间不足。请缩小选区或手动截图。')}
};
