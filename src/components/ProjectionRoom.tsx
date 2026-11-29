import { useEffect, useState } from 'react';
import { Copy, Monitor, Play, Plus, ChevronLeft, ChevronRight, Link2, Radio, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Slide={id:string;title:string;body:string;background?:string;visualStyle?:string};
type Presentation={id:string;title:string;slides:Slide[]};
type Room={id:string;user_id:string;code:string;title:string;slides:Slide[];slide_index:number;active:boolean};
type Props={presentations?:Presentation[];viewer?:boolean;initialCode?:string};

const makeCode=()=>String(Math.floor(100000+Math.random()*900000));
const slideArray=(value:unknown):Slide[]=>Array.isArray(value)?value.filter((x):x is Slide=>Boolean(x&&typeof x==='object'&&'title'in x&&'body'in x)):[];

export default function ProjectionRoom({presentations=[],viewer=false,initialCode=''}:Props){
 const [room,setRoom]=useState<Room|null>(null);
 const [code,setCode]=useState(initialCode);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [selected,setSelected]=useState('');
 const [manualTitle,setManualTitle]=useState('Palavra Viva');
 const [manualBody,setManualBody]=useState('Bem-vindos!');
 const [viewerMode]=useState(viewer);
 const activeSlide=room?.slides?.[room.slide_index];

 useEffect(()=>{
  if(!viewerMode||!initialCode)return;
  let alive=true;
  const load=async()=>{
   const {data,error}=await supabase.from('projection_rooms').select('*').eq('code',initialCode).eq('active',true).maybeSingle();
   if(!alive)return;
   if(error||!data){setMessage('Não encontramos uma transmissão ativa com esse código.');return;}
   setRoom({...data,slides:slideArray(data.slides)});
  };
  void load();
  const channel=supabase.channel('projection-view-'+initialCode).on('postgres_changes',{event:'*',schema:'public',table:'projection_rooms',filter:'code=eq.'+initialCode},payload=>{
   if(!alive)return;
   if(payload.eventType==='DELETE'){setRoom(null);return;}
   const row=payload.new as Room;
   if(!row.active){setRoom(null);setMessage('A transmissão foi encerrada.');return;}
   setRoom({...row,slides:slideArray(row.slides)});
  }).subscribe();
  return()=>{alive=false;void supabase.removeChannel(channel);};
 },[viewerMode,initialCode]);

 useEffect(()=>{
  if(!room||viewerMode)return;
  const channel=supabase.channel('projection-controller-'+room.code).on('postgres_changes',{event:'UPDATE',schema:'public',table:'projection_rooms',filter:'id=eq.'+room.id},payload=>{
   const row=payload.new as Room;setRoom({...row,slides:slideArray(row.slides)});
  }).subscribe();
  return()=>{void supabase.removeChannel(channel);};
 },[room?.id,viewerMode]);

 const start=async(slides:Slide[],title:string)=>{
  setBusy(true);setMessage('');
  const {data:userData}=await supabase.auth.getUser();
  if(!userData.user){setMessage('Entre na sua conta para iniciar uma projeção.');setBusy(false);return;}
  let newCode=makeCode();
  let result=await supabase.from('projection_rooms').insert({user_id:userData.user.id,code:newCode,title,slides,slide_index:0,active:true}).select().single();
  if(result.error?.code==='23505'){newCode=makeCode();result=await supabase.from('projection_rooms').insert({user_id:userData.user.id,code:newCode,title,slides,slide_index:0,active:true}).select().single();}
  setBusy(false);
  if(result.error){setMessage('Não foi possível iniciar. Aplique primeiro a migração de projeção no Supabase.');return;}
  setRoom({...result.data,slides:slideArray(result.data.slides)});setCode(newCode);
 };
 const update=async(fields:Partial<Room>)=>{
  if(!room)return;
  const {data,error}=await supabase.from('projection_rooms').update(fields).eq('id',room.id).select().single();
  if(error){setMessage('Não foi possível atualizar a projeção.');return;}
  setRoom({...data,slides:slideArray(data.slides)});
 };
 const startSaved=()=>{const p=presentations.find(x=>x.id===selected);if(p)void start(slideArray(p.slides),p.title);};
 const startManual=()=>void start([{id:'1',title:manualTitle,body:manualBody}],manualTitle);
 const shareUrl=typeof window!=='undefined'?window.location.origin+'/?telao='+room?.code:'';

 if(viewerMode)return <main className="projection-screen">{room&&activeSlide?<><div className="projection-live"><Radio size={15}/> PALAVRA VIVA • AO VIVO</div><div className="projection-slide"><div className="projection-kicker">{room.title}</div><h1>{activeSlide.title}</h1><p>{activeSlide.body}</p></div><div className="projection-counter">{room.slide_index+1} / {room.slides.length}</div></>:<div className="projection-wait"><Monitor size={48}/><h1>Palavra Viva</h1><p>{message||'Aguardando o início da transmissão...'}</p></div>}</main>;

 return <section className="content projection-page">
  <div className="page-heading"><div><span className="eyebrow">TELÃO EM TEMPO REAL</span><h1>Projeção sincronizada</h1><p>Controle os slides pelo celular e exiba em outro computador.</p></div></div>
  {!room?<div className="projection-card"><div className="projection-card-icon"><Monitor/></div><h2>Inicie uma transmissão</h2><p>Escolha uma apresentação salva ou crie uma projeção rápida.</p>
   {presentations.length>0&&<div className="projection-form"><label>Apresentação salva</label><select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Selecione uma apresentação</option>{presentations.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select><button className="primary" disabled={!selected||busy} onClick={startSaved}><Play size={17}/> Transmitir apresentação</button></div>}
   <div className="projection-divider">OU CRIE UMA PROJEÇÃO RÁPIDA</div><div className="projection-form"><label>Título</label><input value={manualTitle} onChange={e=>setManualTitle(e.target.value)}/><label>Conteúdo</label><textarea value={manualBody} onChange={e=>setManualBody(e.target.value)}/><button className="primary" disabled={busy||!manualTitle.trim()} onClick={startManual}><Radio size={17}/> Iniciar transmissão</button></div>
  </div>:<div className="projection-card projection-controller"><div className="projection-live"><Radio size={15}/> TRANSMISSÃO ATIVA</div><h2>{room.title}</h2><div className="projection-code-label">CÓDIGO PARA O TELÃO</div><div className="projection-code">{room.code}</div><p>Abra o Palavra Viva no computador do telão e acesse este endereço:</p><div className="projection-url">{shareUrl}</div><button className="secondary" onClick={()=>{void navigator.clipboard?.writeText(shareUrl);setMessage('Endereço copiado.');}}><Copy size={16}/> Copiar endereço do telão</button><div className="projection-controls"><button className="secondary" disabled={room.slide_index===0} onClick={()=>void update({slide_index:Math.max(0,room.slide_index-1)})}><ChevronLeft/> Anterior</button><span>Slide {room.slide_index+1} de {room.slides.length}</span><button className="primary" disabled={room.slide_index>=room.slides.length-1} onClick={()=>void update({slide_index:Math.min(room.slides.length-1,room.slide_index+1)})}>Próximo <ChevronRight/></button></div><button className="projection-stop" onClick={()=>void update({active:false})}><X size={16}/> Encerrar transmissão</button></div>}
  {message&&<p className="projection-message">{message}</p>}
  <p className="projection-footnote">O computador do telão precisa estar conectado à internet. A transmissão usa a conexão segura do seu projeto Supabase.</p>
 </section>;
}
