"use client";
import {MediaImage} from "./media-image";
import {useRef,type CSSProperties} from "react";
import {ArrowUpRight,Check,Command,Layers,Search,Terminal,Plus,ChevronRight} from "lucide-react";
import type {Product} from "@/lib/content";

export function Mark({small=false}:{small?:boolean}){
 const ref=useRef<HTMLSpanElement>(null);
 const move=(e:React.PointerEvent<HTMLSpanElement>)=>{
  if(e.pointerType!=="mouse"||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const r=e.currentTarget.getBoundingClientRect();
  const nx=(e.clientX-r.left)/r.width-0.5;
  const ny=(e.clientY-r.top)/r.height-0.5;
  ref.current?.style.setProperty("--rx",(-ny*26).toFixed(2)+"deg");
  ref.current?.style.setProperty("--ry",(nx*26).toFixed(2)+"deg");
  ref.current?.style.setProperty("--sx",(-nx*8).toFixed(2)+"px");
  ref.current?.style.setProperty("--sy",(-ny*8+5).toFixed(2)+"px");
 };
 const leave=()=>{
  ref.current?.style.setProperty("--rx","0deg");
  ref.current?.style.setProperty("--ry","0deg");
  ref.current?.style.setProperty("--sx","0px");
  ref.current?.style.setProperty("--sy","5px");
 };
 const size=small?30:38;
 return <span ref={ref} className={small?"brand-mark brand-mark-3d small":"brand-mark brand-mark-3d"} aria-hidden="true" onPointerMove={move} onPointerLeave={leave}><img src="/assets/aur-logo-3d.webp" width={size} height={size} alt="" decoding="async"/><span className="brand-mark-shadow"/></span>;
}
export function Star({className=""}:{className?:string}){void className;return null;}
export function HeroSculpture(){
 const box=useRef<HTMLDivElement>(null);
 const move=(e:React.PointerEvent<HTMLDivElement>)=>{if(e.pointerType!=="mouse"||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;const r=e.currentTarget.getBoundingClientRect();box.current?.style.setProperty("--rx",((e.clientY-r.top)/r.height*10-5)+"deg");box.current?.style.setProperty("--ry",((e.clientX-r.left)/r.width*14-7)+"deg");};
 return <div className="hero-art" onPointerMove={move} onPointerLeave={()=>{box.current?.style.setProperty("--rx","0deg");box.current?.style.setProperty("--ry","0deg");}}><div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/><div ref={box} className="sculpture-tilt"><img src="/assets/aur-logo-3d-lg.webp" width="512" height="512" alt="A sculptural 3D chrome A embracing an amber sphere" fetchPriority="high"/></div><span className="float-label label-open"><span className="green-dot"/> Open possibilities</span><span className="float-label label-made"><Star/> Made for humans</span><span className="art-coordinates">25.0° N · IDEAS WITHOUT BORDERS</span></div>
}
export function ProductVisual({product,large=false,priority=false}:{product:Product;large?:boolean;priority?:boolean}){
 const p=product;
 if(p.screenshots[0])return <div className={"product-visual uploaded "+p.accent+(large?" large":"")}><MediaImage src={p.screenshots[0]} alt={p.name+" interface screenshot"} priority={priority} sizes={large?"(max-width: 900px) 100vw, 60vw":"(max-width: 700px) 100vw, 40vw"}/></div>;
 return <div className={"product-visual "+p.accent+(large?" large":"")} aria-label={p.name+" illustrative interface concept"}>
  <div className="visual-grid"/>
  {p.visual==="notes"?<div className="desktop-mock"><div className="mock-top"><span className="traffic"><i/><i/><i/></span><span>{p.name}</span><Search size={10}/></div><div className="mock-workspace"><div className="mock-sidebar"><b><Layers size={12}/> My space</b><span>All notes</span><span>Ideas & things</span><span>Little reminders</span><span className="mock-new"><Plus size={10}/> New note</span></div><div className="mock-doc"><span className="mock-eyebrow">A LITTLE SPACE TO THINK</span><div className="mock-title">Make room<br/>for good ideas.</div><p>Big things start with a small thought.</p><div className="mock-rule"/><span className="mock-check"><Check size={10}/> Capture a little inspiration</span><span className="mock-check"><span className="empty-check"/> Build something useful</span><div className="mock-note">Keep it simple. Make it matter.</div></div></div></div>:
  p.visual==="mobile"?<div className="phones"><div className="phone phone-back"><div className="phone-camera"/><span className="phone-time">9:41</span><div className="phone-orb"><Star/></div><div className="mock-title">A little<br/>more clarity.</div><p>Space for what matters.</p><span className="phone-button">Let’s begin <ArrowUpRight size={12}/></span></div><div className="phone phone-front"><div className="phone-camera"/><span className="phone-time">9:41</span><div className="phone-greeting">GOOD MORNING</div><div className="mock-title">Hey, you. <span>☀</span></div><p>Let’s make a little progress.</p><div className="phone-task"><span>Today’s focus</span><b>Make something<br/>you believe in.</b><Star/></div><div className="phone-list"><span><i/> A fresh idea <ChevronRight size={10}/></span><span><i/> Small steps <ChevronRight size={10}/></span><span><i/> Time to recharge <ChevronRight size={10}/></span></div><div className="phone-nav"><span>⌂</span><Plus size={17}/><span>☷</span></div></div></div>:
  <div className="terminal-mock"><div className="mock-top"><span className="traffic"><i/><i/><i/></span><span>a little less busywork</span><Command size={11}/></div><div className="terminal-body"><span className="terminal-brand"><Terminal size={27}/> {p.name.toLowerCase()}</span><p><span className="terminal-green">❯</span> aur hello</p><p className="terminal-dim">Let’s build something useful.</p><p><span className="terminal-green">✓</span> A clear starting point</p><p><span className="terminal-green">✓</span> A little less friction</p><p><span className="terminal-green">✓</span> More room to create</p><p className="terminal-cursor">❯ <i/></p></div></div>}
  <span className="concept-caption">ILLUSTRATIVE CONCEPT</span>
 </div>;
}
export function ArticleArt({index=0,research=false,section}:{index?:number;research?:boolean;section?:"journal"|"research"|"columns"}){const isResearch=section==="research"||research;const isColumns=section==="columns";const label=isResearch?"EXPLORATIONS":isColumns?"OPINION":"FIELD NOTES";return <div className={"article-art art-"+(isResearch?"research":isColumns?"2":index%3)} aria-hidden="true">{isResearch?<div className="research-orbits"><i/><i/><i/><span/></div>:index%2===0?<div className="art-type">a<span>↗</span></div>:<div className="stacked-squares"><i/><i/><i/><Star/></div>}<span className="art-small">AUR LABS / {label}</span></div>}
