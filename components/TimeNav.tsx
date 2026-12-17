'use client';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { STEMS, BRANCHES } from '@/lib/ziwei/constants';
import { getYearBranchIndex, getYearStemIndex } from '@/lib/ziwei/sihua';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { CHILDHOOD_DAXIAN_INDEX as CHILD } from '@/lib/ziwei/yunxian-context';
import { days, months, normalize, period, years, initial, type Selection } from '@/lib/ziwei/yunxian-position';
import type { YunxianView } from '@/lib/ziwei/yunxian-context';
export type { YunxianView };
export type TimeView = YunxianView;

const monthNames = '正二三四五六七八九十冬腊';
const dayNames = '初一 初二 初三 初四 初五 初六 初七 初八 初九 初十 十一 十二 十三 十四 十五 十六 十七 十八 十九 二十 廿一 廿二 廿三 廿四 廿五 廿六 廿七 廿八 廿九 三十'.split(' ');
const monthName = (m:number) => (m<0?'闰':'')+monthNames[Math.abs(m)-1]+'月';
const labels = {mingpan:'本命',daxian:'大限',liunian:'流年',xiaoxian:'小限',liuyue:'流月',liuri:'流日',liushi:'流时'};
function Row({name,index,children}:{name:string;index:number;children:ReactNode}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const el = ref.current;
    const item = el?.children[index] as HTMLElement | undefined;
    if (!el || !item) return;
    const x = item.offsetLeft;
    if (x<el.scrollLeft || x+item.offsetWidth>el.scrollLeft+el.clientWidth) el.scrollLeft=x-(el.clientWidth-item.offsetWidth)/2;
  },[index]);
  const arrow = (dir:number) => <button type="button" aria-label={name+(dir<0?'上一页':'下一页')} className="text-lg hover:bg-violet-500/10" onClick={()=>{const el=ref.current; if(el) el.scrollBy({left:dir*Math.max(60,el.clientWidth-60),behavior:'smooth'});}}>{dir<0?'‹':'›'}</button>;
  return <div className="grid border-t" style={{gridTemplateColumns:'42px 24px minmax(0,1fr) 24px',borderColor:'var(--t-border)'}}>
    <div className="grid place-content-center whitespace-pre-line text-center font-semibold bg-violet-500/5 leading-6">{name}</div>
    {arrow(-1)}<div ref={ref} className="relative grid grid-flow-col overflow-x-auto overscroll-x-contain" style={{gridAutoColumns:'max(62px,10%)',scrollbarWidth:'none'}}>{children}</div>{arrow(1)}
  </div>;
}
export default function TimeNav({chart:c,value:s,onChange,place}:{chart:ZiweiChart;value:Selection;onChange:(v:Selection)=>void;place:string}) {
  const dx = period(c,s.year);
  const list = years(c,dx);
  const periods = [...(years(c,CHILD).length?[CHILD]:[]),...c.daXians.map((_,i)=>i)];
  const ms = useMemo(()=>months(s.year),[s.year]);
  const {view} = s;
  const pick = (v:Selection['view'],patch:Partial<Selection>,match:boolean,text:ReactNode,key:number,small=false) => {
    const active = match && view===v;
    return <button type="button" key={key} aria-pressed={active} aria-label={small?`${labels[v]} ${key}年 ${text}`:undefined}
      onClick={()=>onChange(normalize({...s,...patch,view:v}))}
      className={`block w-full whitespace-nowrap border-l ${small?'h-6':'min-h-9 py-1'} ${active?'bg-violet-700 text-white font-semibold':match?'bg-violet-500/15 font-semibold':'hover:bg-violet-500/10'}`}
      style={{borderColor:'var(--t-border)'}}>{text}</button>;
  };
  return <section aria-label="运限选择" className="mt-2 overflow-hidden rounded-lg border text-xs tabular-nums" style={{borderColor:'var(--t-border)',background:'var(--t-bg)',contain:'inline-size'}}>
    <div className="flex items-center justify-between gap-2 px-2 py-1">
      <span aria-live="polite">{view==='mingpan'?'本命盘 · 点年份看流年，点虚岁看小限':`${dx===CHILD && view==='daxian'?'童限':labels[view]} · ${s.year}年${view==='daxian'||view==='liunian'||view==='xiaoxian'?'':monthName(s.month)+dayNames[s.day-1]+(view==='liushi'?BRANCHES[s.hour]+'时':'')} → ${place}`}</span>
      <button type="button" className="shrink-0 rounded px-2 py-1 bg-violet-500/10" onClick={()=>onChange(initial(c))}>回本命</button>
    </div>
    <Row name="大限" index={periods.indexOf(dx)}>{periods.map(i=>{
      const d = c.daXians[i];
      const stem = d?.stemIndex ?? c.palaces.find(p=>p.branch===d?.palaceBranch)?.stem;
      return pick('daxian',{year:i===dx?s.year:years(c,i)[0]},dx===i,d?<>{d.startAge}–{d.endAge}<br/>{stem===undefined?'':STEMS[stem]}{BRANCHES[d.palaceBranch]}限</>:<>起限前<br/>童限</>,i);
    })}</Row>
    <Row name={'流年\n小限'} index={list.indexOf(s.year)}>{list.map(y=><div key={y}>
      {pick('liunian',{year:y},s.year===y,`${y}年`,y,true)}
      {pick('xiaoxian',{year:y},s.year===y,`${STEMS[getYearStemIndex(y)]}${BRANCHES[getYearBranchIndex(y)]}${y-c.lunarInfo.lunarYear+1}岁`,y,true)}
    </div>)}</Row>
    <Row name="流月" index={ms.indexOf(s.month)}>{ms.map(m=>pick('liuyue',{month:m},s.month===m,monthName(m),m))}</Row>
    <Row name="流日" index={s.day-1}>{dayNames.slice(0,days(s.year,s.month)).map((n,i)=>pick('liuri',{day:i+1},s.day===i+1,n,i))}</Row>
    <Row name="流时" index={s.hour}>{BRANCHES.map((b,i)=>pick('liushi',{hour:i},s.hour===i,b+'时',i))}</Row>
  </section>;
}
