import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useParams,Link} from 'react-router-dom';
import {getDocument,GlobalWorkerOptions,type PDFDocumentProxy} from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {vault,errorText,supabase} from './lib';
import {rpc,useApp} from './context';
import {Button} from './components/ui/button';
GlobalWorkerOptions.workerSrc=worker;

type Point={x:number;y:number};
type Anchor={u:number;v:number;x:number;y:number};
const clampZoom=(n:number)=>Math.max(.5,Math.min(4,n));
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const center=(a:Point,b:Point):Point=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export function Reader(){
 const {id}=useParams(),{notice}=useApp();
 const [pdf,D]=useState<PDFDocumentProxy|null>(null),[page,P]=useState(1),[zoom,Z]=useState(1),[error,E]=useState(''),[renderError,RE]=useState(''),[full,F]=useState(false),[fit,Fit]=useState<'width'|'page'>('width'),[retry,R]=useState(0),[size,S]=useState({width:0,height:0}),[rendering,B]=useState(false);
 const root=useRef<HTMLDivElement>(null), viewport=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null);
 const [geometry,G]=useState<{width:number;height:number}|null>(null);
 const [paintZoom,PZ]=useState(1);
 const zoomRef=useRef(1),points=useRef(new Map<number,Point>()),pinch=useRef<{distance:number;zoom:number;anchor:Anchor}|null>(null),anchor=useRef<Anchor|null>(null),resetScroll=useRef(false),gestureFrame=useRef<number>(0);
 const baseScale=geometry&&size.width>0&&size.height>0?(fit==='page'?Math.min(size.width/geometry.width,size.height/geometry.height):size.width/geometry.width):0;
 const displayWidth=geometry?Math.max(1,Math.floor(geometry.width*baseScale*zoom)):1;
 const displayHeight=geometry?Math.max(1,Math.floor(geometry.height*baseScale*zoom)):1;
 function getAnchor(point:Point):Anchor|null{const c=canvas.current;if(!c||!geometry)return null;const b=c.getBoundingClientRect();return {u:(point.x-b.left)/Math.max(1,b.width),v:(point.y-b.top)/Math.max(1,b.height),x:point.x,y:point.y}}
 function applyAnchor(a:Anchor){const el=viewport.current,c=canvas.current;if(!el||!c)return;const b=c.getBoundingClientRect();el.scrollLeft+=b.left+b.width*a.u-a.x;el.scrollTop+=b.top+b.height*a.v-a.y}
 function changeZoom(n:number,at?:Anchor){const next=clampZoom(n);if(at)anchor.current=at;if(Math.abs(next-zoomRef.current)<.0001){if(at)applyAnchor(at);anchor.current=null;return;}zoomRef.current=next;Z(next)}
 function fitTo(next:'width'|'page'){anchor.current=null;resetScroll.current=true;zoomRef.current=1;Fit(next);Z(1);viewport.current?.scrollTo({left:0,top:0})}
 useLayoutEffect(()=>{if(resetScroll.current){viewport.current?.scrollTo({left:0,top:0});resetScroll.current=false;anchor.current=null}else if(anchor.current){applyAnchor(anchor.current);anchor.current=null}},[displayWidth,displayHeight,zoom,fit]);
 useEffect(()=>{const t=window.setTimeout(()=>PZ(zoom),180);return()=>window.clearTimeout(t)},[zoom]);
 useEffect(()=>{if(!pdf){G(null);return}let live=true;pdf.getPage(page).then(p=>{if(live){const v=p.getViewport({scale:1});G({width:v.width,height:v.height})}}).catch(e=>{if(live)RE(errorText(e))});return()=>{live=false}},[pdf,page]);
 useEffect(()=>{const el=viewport.current;if(!el||!pdf||!geometry)return;
  const down=(e:PointerEvent)=>{if(e.pointerType!=='touch'||points.current.size>=2)return;points.current.set(e.pointerId,{x:e.clientX,y:e.clientY});try{el.setPointerCapture(e.pointerId)}catch{};if(points.current.size===2){const [a,b]=Array.from(points.current.values()),mid=center(a,b),at=getAnchor(mid);if(at)pinch.current={distance:Math.max(1,distance(a,b)),zoom:zoomRef.current,anchor:at}}};
  const move=(e:PointerEvent)=>{const previous=points.current.get(e.pointerId);if(!previous)return;const next={x:e.clientX,y:e.clientY};points.current.set(e.pointerId,next);
   if(points.current.size===2&&pinch.current){const [a,b]=Array.from(points.current.values()),g=pinch.current,mid=center(a,b);const z=clampZoom(g.zoom*distance(a,b)/g.distance);const at={...g.anchor,x:mid.x,y:mid.y};window.cancelAnimationFrame(gestureFrame.current);gestureFrame.current=window.requestAnimationFrame(()=>{gestureFrame.current=0;changeZoom(z,at)})}
   else if(points.current.size===1){el.scrollLeft+=previous.x-next.x;el.scrollTop+=previous.y-next.y}};
  const up=(e:PointerEvent)=>{if(!points.current.has(e.pointerId))return;points.current.delete(e.pointerId);pinch.current=null;try{if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId)}catch{}};
  el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);el.addEventListener('lostpointercapture',up);
  return()=>{window.cancelAnimationFrame(gestureFrame.current);gestureFrame.current=0;points.current.clear();pinch.current=null;el.removeEventListener('pointerdown',down);el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',up);el.removeEventListener('lostpointercapture',up)};
 },[pdf,geometry]);
 function buttonZoom(delta:number){const b=viewport.current?.getBoundingClientRect();changeZoom(zoomRef.current+delta,b?getAnchor({x:b.left+b.width/2,y:b.top+b.height/2})||undefined:undefined)}

 useEffect(()=>{
  let live=true;let loading:ReturnType<typeof getDocument>|undefined;
  D(null);E('');
  (async()=>{const r=await vault('book',{purchase:id,mode:'view'});const data=new Uint8Array(await r.arrayBuffer());if(!live)return;loading=getDocument({data,isEvalSupported:false});const doc=await loading.promise;
   const progress=await supabase.from('reading_progress').select('page').eq('purchase_id',id).maybeSingle();if(live){P(Math.max(1,Math.min(doc.numPages,progress.data?.page||1)));D(doc)}
  })().catch(e=>{if(live)E(errorText(e))});
  return()=>{live=false;void loading?.destroy().catch(()=>{})};
 },[id,retry]);
 useEffect(()=>{
  const el=viewport.current;if(!el)return;
  let timer:number|undefined;
  const measure=()=>{const style=getComputedStyle(el);const px=(s:string)=>parseFloat(s)||0;const width=Math.max(0,Math.floor(el.clientWidth-px(style.paddingLeft)-px(style.paddingRight))),height=Math.max(0,Math.floor(el.clientHeight-px(style.paddingTop)-px(style.paddingBottom)));S(prev=>prev.width===width&&prev.height===height?prev:{width,height})};
  const update=()=>{window.clearTimeout(timer);timer=window.setTimeout(measure,120)};
  measure();const observer=new ResizeObserver(update);observer.observe(el,{box:'border-box'});window.addEventListener('resize',update);
  return()=>{window.clearTimeout(timer);observer.disconnect();window.removeEventListener('resize',update)};
 },[]);
 useEffect(()=>{const sync=()=>{if(!document.fullscreenElement)F(false)};document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync)},[]);
 useEffect(()=>{if(!full)return;const prev=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=prev}},[full]);
 useEffect(()=>()=>{if(root.current&&document.fullscreenElement===root.current)void document.exitFullscreen().catch(()=>{})},[]);
 async function toggleFull(){if(full){if(document.fullscreenElement===root.current)await document.exitFullscreen().catch(()=>{});F(false);return;}F(true);try{if(root.current?.requestFullscreen)await root.current.requestFullscreen()}catch{/* Fixed-position reading mode works on browsers without native fullscreen. */}}
 useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement)return;if(e.key==='Escape'&&full){F(false);if(document.fullscreenElement===root.current)void document.exitFullscreen().catch(()=>{})}else if(pdf&&e.key==='ArrowRight'){e.preventDefault();P(v=>Math.min(pdf.numPages,v+1))}else if(pdf&&e.key==='ArrowLeft'){e.preventDefault();P(v=>Math.max(1,v-1))}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[full,pdf]);
 useEffect(()=>{viewport.current?.scrollTo({top:0,left:0})},[page,pdf]);
 useEffect(()=>{
  if(!pdf||!canvas.current||size.width<=0||size.height<=0)return;
  let live=true;let task:ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']>|undefined;let off:HTMLCanvasElement|undefined;
  B(true);RE('');
  (async()=>{
   const p=await pdf.getPage(page);if(!live)return;
   const base=p.getViewport({scale:1});
   const w=Math.max(1,size.width),h=Math.max(1,size.height);
   const scale=(fit==='page'?Math.min(w/base.width,h/base.height):w/base.width)*paintZoom;
   const v=p.getViewport({scale});
   // Render independently of CSS size: native display density or at least a 1920px long edge.
   // Keep mobile allocations bounded and render into a separate canvas to avoid concurrent rendering.
   const density=Math.min(Math.max(window.devicePixelRatio||1,1920/Math.max(v.width,v.height),1),4096/Math.max(v.width,v.height),Math.sqrt(12000000/(v.width*v.height)));
   off=document.createElement('canvas');off.width=Math.max(1,Math.floor(v.width*density));off.height=Math.max(1,Math.floor(v.height*density));
   const ctx=off.getContext('2d',{alpha:false});if(!ctx)throw new Error('Unable to initialize PDF canvas');
   task=p.render({canvasContext:ctx,viewport:v,transform:[off.width/v.width,0,0,off.height/v.height,0,0]});await task.promise;
   if(!live||!canvas.current)return;
   const c=canvas.current;c.width=off.width;c.height=off.height;
   const display=c.getContext('2d',{alpha:false});if(!display)throw new Error('Unable to display PDF canvas');display.drawImage(off,0,0);
  })().catch(e=>{if(live)RE(errorText(e))}).finally(()=>{if(off){off.width=0;off.height=0}if(live)B(false)});
  return()=>{live=false;task?.cancel()};
 },[pdf,page,paintZoom,fit,size,retry]);
 useEffect(()=>{if(!pdf)return;const t=setTimeout(()=>rpc('save_progress',{p_purchase:id,p_page:page}).catch(e=>notice(errorText(e),true)),500);return()=>clearTimeout(t)},[pdf,page,id]);
 return <div ref={root} className={'reader-shell pv-reader'+(full?' pv-reader-full':'')}>
  <div className="pv-reader-top">{!full?<Link to="/library">← Library</Link>:<span className="font-semibold">PageVault Reader</span>}<Button variant="outline" aria-label={full?'Exit full screen':'Enter full screen'} onClick={()=>void toggleFull()}>{full?'Exit full screen':'⛶ Full screen'}</Button></div>
  <div className="pv-reader-toolbar" aria-label="PDF reading controls">
   <Button variant="outline" disabled={!pdf||page<=1} aria-label="Previous page" onClick={()=>P(v=>v-1)}>‹ Prev</Button>
   <span className="pv-reader-count">{page} / {pdf?.numPages||'…'}</span>
   <Button variant="outline" disabled={!pdf||page>=pdf.numPages} aria-label="Next page" onClick={()=>P(v=>v+1)}>Next ›</Button>
   <Button variant="outline" disabled={!pdf||zoom<=.5} aria-label="Zoom out" onClick={()=>buttonZoom(-.25)}>−</Button>
   <Button variant="outline" disabled={!pdf||zoom>=4} aria-label="Zoom in" onClick={()=>buttonZoom(.25)}>+</Button>
   <Button variant={fit==='width'&&zoom===1?'default':'outline'} disabled={!pdf} aria-pressed={fit==='width'&&zoom===1} aria-label="Fit to width" onClick={()=>fitTo('width')}>Fit width</Button>
   <Button variant={fit==='page'&&zoom===1?'default':'outline'} disabled={!pdf} aria-pressed={fit==='page'&&zoom===1} aria-label="Fit whole page" onClick={()=>fitTo('page')}>Fit page</Button>
   <span className="pv-reader-count">{Math.round(zoom*100)}%</span>
  </div>
  {(error||renderError)&&<div className="pv-reader-error" role="alert">{error||renderError} <Button variant="outline" onClick={()=>R(v=>v+1)}>Retry</Button></div>}
  <p role="status" className="pv-reader-status" aria-live="polite">{!error&&!pdf?'Opening protected PDF…':pdf&&rendering?'Rendering high-resolution page…':' '}</p>
  <div ref={viewport} className="pv-reader-viewport" tabIndex={0} aria-label="PDF page, pinch to zoom and drag to explore">
   <div className="pv-reader-stage"><canvas ref={canvas} className="pv-reader-canvas" style={{width:displayWidth,height:displayHeight,visibility:pdf&&geometry&&!error&&!renderError?'visible':'hidden'}} aria-label={'PDF page '+page}/></div>
  </div>
  <p className="pv-reader-foot muted">Licensed, buyer-watermarked copy. Screen capture and extraction cannot be completely prevented.</p>
 </div>
}
