import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronDown, ChevronLeft, ChevronRight, Pause, Play, Settings, X } from 'lucide-react';
import BibleReader from './BibleReader';

type TopicDetails = { observation:string; application:string; illustration:string; keyPhrase:string; bibleVerse:string };
type PreachingSection = { title:string; body:string; details?:TopicDetails|null };
type Props = { duration?:number; title:string; theme:string; baseText:string; introduction:string; points:string[]; topicDetails:TopicDetails[]; conclusion:string; onClose:()=>void };

export default function PreachingMode({ duration=40, title, theme, baseText, introduction, points, topicDetails, conclusion, onClose }:Props) {
  const sections = useMemo<PreachingSection[]>(()=>[
    ...(introduction.trim()?[{title:'Introdução',body:introduction}]:[]),
    ...points.map((body,index)=>({title:'Tópico '+(index+1),body,details:topicDetails[index]||null}))
      .filter(section=>section.body.trim()||Object.values(section.details||{}).some(value=>value.trim())),
    ...(conclusion.trim()?[{title:'Conclusão',body:conclusion}]:[])
  ],[introduction,points,topicDetails,conclusion]);
  const [index,setIndex]=useState(0);
  const [minutes,setMinutes]=useState(duration);
  const [running,setRunning]=useState(false);
  const [elapsed,setElapsed]=useState(0);
  const [showBible,setShowBible]=useState(false);
  const [showSettings,setShowSettings]=useState(false);
  const [clock,setClock]=useState(()=>new Date());
  const total=minutes*60;
  const remaining=total-elapsed;
  const progress=total>0?elapsed/total:0;
  const warning=progress>=.8?'danger':progress>=.5?'warning':'normal';
  const format=(value:number)=>{
    const abs=Math.abs(value);
    return Math.floor(abs/60).toString().padStart(2,'0')+':'+(abs%60).toString().padStart(2,'0');
  };
  useEffect(()=>{
    if(!running)return;
    const id=window.setInterval(()=>setElapsed(value=>value+1),1000);
    return ()=>window.clearInterval(id);
  },[running]);
  useEffect(()=>{
    const id=window.setInterval(()=>setClock(new Date()),1000);
    return ()=>window.clearInterval(id);
  },[]);
  useEffect(()=>{
    const onKey=(event:KeyboardEvent)=>{
      if(showBible){if(event.key==='Escape')setShowBible(false);return;}
      if(event.key==='ArrowRight')setIndex(value=>Math.min(sections.length-1,value+1));
      if(event.key==='ArrowLeft')setIndex(value=>Math.max(0,value-1));
      if(event.key==='Escape')onClose();
      if(event.code==='Space'&&(event.target as HTMLElement)?.tagName!=='INPUT'&&(event.target as HTMLElement)?.tagName!=='TEXTAREA'){
        event.preventDefault();setRunning(value=>!value);
      }
    };
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[sections.length,onClose,showBible]);
  const active=sections[index];
  const details=active?.details;
  return <div className={'preaching-mode preaching-reference timer-'+warning}>
    <header className="preaching-header">
      <button className="preaching-back" onClick={onClose} aria-label="Voltar"><ArrowLeft size={19}/></button>
      <div className="preaching-clock-card"><span>HORA ATUAL</span><strong>{clock.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</strong></div>
      <div className="preaching-countdown-card">
        <span>TEMPO DE MENSAGEM</span>
        <strong>{remaining<0?'+':''}{format(remaining)}</strong>
        <button onClick={()=>setRunning(value=>!value)} aria-label={running?'Pausar cronômetro':'Iniciar cronômetro'}>{running?<Pause size={15}/>:<Play size={15}/>}</button>
      </div>
      <div className="preaching-settings-wrap">
        <button className="preaching-settings-button" onClick={()=>setShowSettings(value=>!value)} aria-label="Configurações do cronômetro"><Settings size={19}/></button>
        {showSettings&&<div className="preaching-settings-popover">
          <label htmlFor="preaching-minutes">Tempo de mensagem (minutos)</label>
          <input id="preaching-minutes" type="number" min="1" max="240" value={minutes} disabled={running} onChange={event=>setMinutes(Math.max(1,Math.min(240,Number(event.target.value)||1)))}/>
          <button onClick={()=>{setRunning(false);setElapsed(0);setShowSettings(false);}}>Reiniciar cronômetro</button>
        </div>}
      </div>
    </header>
    <main className="preaching-main preaching-reference-main">
      <div className="preaching-progress-row">
        <span>{sections.length?'TÓPICO '+(index+1)+' DE '+sections.length:'MENSAGEM'}</span>
        <button onClick={()=>setIndex(value=>Math.min(sections.length-1,value+1))} disabled={!sections.length||index>=sections.length-1}>
          Próximo: {sections[index+1]?.title||'Fim da mensagem'} <ChevronDown size={15}/>
        </button>
      </div>
      <div className="preaching-kicker">{theme||'MENSAGEM'}</div>
      <h1 className="preaching-sermon-title">{title||'Mensagem sem título'}</h1>
      {active&&<h2 className="preaching-active-title">{active.title}</h2>}
      <section className="preaching-content preaching-reference-content">
        {active?<>
          {active.body&&<div className="preaching-body">{active.body}</div>}
          {details?.keyPhrase&&<blockquote className="preaching-highlight-quote">{details.keyPhrase}</blockquote>}
          {details?.observation&&<div className="preaching-detail-block"><b>OBSERVAÇÃO</b><p>{details.observation}</p></div>}
          {details?.application&&<div className="preaching-detail-block"><b>APLICAÇÃO</b><p>{details.application}</p></div>}
          {details?.illustration&&<div className="preaching-detail-block"><b>ILUSTRAÇÃO</b><p>{details.illustration}</p></div>}
          {details?.bibleVerse&&<button className="preaching-inline-verse" onClick={()=>setShowBible(true)}><BookOpen size={15}/>{details.bibleVerse} <span>Consultar</span></button>}
        </>:<p>Esta mensagem ainda não possui conteúdo preparado.</p>}
      </section>
      <div className="preaching-navigation preaching-reference-navigation">
        <button onClick={()=>setIndex(value=>Math.max(0,value-1))} disabled={index===0}><ChevronLeft size={19}/> Anterior</button>
        <div className="preaching-dots">{sections.map((section,item)=><button key={section.title+item} aria-label={section.title} className={item===index?'active':''} onClick={()=>setIndex(item)}/>)}</div>
        <button onClick={()=>setIndex(value=>Math.min(sections.length-1,value+1))} disabled={!sections.length||index>=sections.length-1}>Próximo <ChevronRight size={19}/></button>
      </div>
    </main>
    <button className="preaching-scripture-dock" onClick={()=>setShowBible(true)}>
      <span className="scripture-dock-icon"><BookOpen size={19}/></span>
      <span><small>VERSÍCULO BASE</small><strong>{baseText||'Abrir Bíblia integrada'}</strong><em>Toque para consultar as Escrituras</em></span>
      <ChevronDown size={18}/>
    </button>
    <div className="preaching-timer-progress" aria-label="Progresso do tempo"><span style={{width:Math.min(100,progress*100)+'%'}}/></div>
    {showBible&&<div className="preaching-bible-backdrop" onClick={()=>setShowBible(false)}><section className="preaching-bible preaching-bible-reader" onClick={event=>event.stopPropagation()}><div className="preaching-bible-top"><div><div className="preaching-kicker">BÍBLIA INTEGRADA</div><h2>Consulte as Escrituras durante a pregação</h2></div><button className="preaching-icon" onClick={()=>setShowBible(false)} aria-label="Fechar Bíblia"><X/></button></div><BibleReader/></section></div>}
  </div>;
}
