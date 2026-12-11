'use client';
import Link from 'next/link';
import {useState} from 'react';
import {ArrowUpRight,Command,Monitor,Smartphone,Terminal} from 'lucide-react';
import type {Product} from '@/lib/content';
import {statusLabel} from '@/lib/content';
import {ProductVisual} from './visuals';

export default function LabWorkbench({products}:{products:Product[]}){
 const [index,setIndex]=useState(0);
 const list=products.filter(p=>p.published).slice(0,3);
 const product=list[Math.min(index,list.length-1)];
 if(!product){
  return <div className="lab-workbench"><span className="eyebrow">INSIDE AUR LABS</span><h2>Room for the next good idea.</h2><Link href="/contact" className="button orange">Share an idea <ArrowUpRight size={16}/></Link></div>;
 }
 const latestVer=product.releases.length?[...product.releases].sort((a,b)=>b.date.localeCompare(a.date))[0]?.version:"";
 return <div className="lab-workbench" data-auri-obstacle>
  <div className="workbench-toolbar"><span><Command size={15}/> AUR / WORKSPACE</span><span><i className="green-dot"/> OPEN POSSIBILITIES</span></div>
  <div className="workbench-tabs" role="group" aria-label="Explore featured tools">{list.map((p,i)=>{const Icon=p.category==='cli'?Terminal:p.category==='app'?Smartphone:Monitor;return <button key={p.id} aria-pressed={i===index} className={i===index?'selected':''} onClick={()=>setIndex(i)}><Icon size={14}/>{p.name}</button>})}</div>
  <div className="workbench-preview" key={product.id}><ProductVisual product={product} priority/></div>
  <div className="workbench-summary">
   <div>
    <span className="eyebrow">{statusLabel(product.status)}{latestVer?` · v${latestVer.replace(/^v/i,"")}`:""}</span>
    <h2>{product.tagline}</h2>
    <div className="workbench-platforms">{product.platforms.slice(0,3).map(pl=><span key={pl}>{pl}</span>)}</div>
   </div>
   <Link href={'/'+product.slug} className="workbench-cta" aria-label={'Explore '+product.name}>
    <span>{product.status==='released'?'Download':'Explore'}</span>
    <ArrowUpRight size={16}/>
   </Link>
  </div>
  <div className="workbench-foot"><span>Thoughtful by design.</span><span>Free by purpose. ↗</span></div>
  <span className="workbench-caption">INSIDE THE LAB</span>
 </div>;
}
