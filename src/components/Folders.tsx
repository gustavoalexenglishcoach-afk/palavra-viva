import { FormEvent, useEffect, useMemo, useState } from 'react';
import { FolderOpen, Plus, Trash2, BookOpen, Folder } from 'lucide-react';
import { supabase } from '../lib/supabase';

type FolderRow = { id:string; name:string; color:string; created_at:string };
type SermonRow = { id:string; title:string; theme:string; folder_id:string|null };
export default function Folders({ isDemo = false }: { isDemo?: boolean }) {
  const [folders,setFolders]=useState<FolderRow[]>([]);
  const [sermons,setSermons]=useState<SermonRow[]>([]);
  const [name,setName]=useState('');
  const [selected,setSelected]=useState('all');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const load=async()=>{
    if(isDemo)return;
    const [folderResult,sermonResult]=await Promise.all([
      supabase.from('sermon_folders').select('*').order('name',{ascending:true}),
      supabase.from('sermons').select('id,title,theme,folder_id').order('created_at',{ascending:false})
    ]);
    if(folderResult.error||sermonResult.error){setNotice('Para usar Pastas, execute a migração de banco indicada no projeto.');return;}
    setFolders((folderResult.data||[]) as FolderRow[]);
    setSermons((sermonResult.data||[]) as SermonRow[]);
  };
  useEffect(()=>{if(!isDemo)void load();},[isDemo]);
  const visible=useMemo(()=>selected==='all'?sermons:selected==='none'?sermons.filter(s=>!s.folder_id):sermons.filter(s=>s.folder_id===selected),[sermons,selected]);
  const create=async(event:FormEvent)=>{
    event.preventDefault();if(isDemo){setNotice('Modo demonstração: as pastas estão somente para visualização.');return;}if(!name.trim())return;
    setBusy(true);setNotice('');
    const {data:userData}=await supabase.auth.getUser();
    if(!userData.user){setBusy(false);return;}
    const {data,error}=await supabase.from('sermon_folders').insert({user_id:userData.user.id,name:name.trim()}).select().single();
    setBusy(false);
    if(error){setNotice('Não foi possível criar a pasta. Verifique a migração do banco.');return;}
    setFolders(old=>[...old,data as FolderRow].sort((a,b)=>a.name.localeCompare(b.name)));
    setName('');setSelected((data as FolderRow).id);setNotice('Pasta criada.');
  };
  const assign=async(sermonId:string,folderId:string)=>{
    if(isDemo){setNotice('Modo demonstração: a organização não será alterada.');return;}
    const {error}=await supabase.from('sermons').update({folder_id:folderId||null}).eq('id',sermonId);
    if(error){setNotice('Não foi possível mover a mensagem. Verifique a atualização do banco.');return;}
    setSermons(old=>old.map(s=>s.id===sermonId?{...s,folder_id:folderId||null}:s));
    setNotice('Organização atualizada.');
  };
  const remove=async(folder:FolderRow)=>{
    if(isDemo){setNotice('Modo demonstração: exclusões estão desativadas.');return;}
    if(!window.confirm('Excluir a pasta "'+folder.name+'"? As mensagens serão mantidas em Sem pasta.'))return;
    const {error}=await supabase.from('sermon_folders').delete().eq('id',folder.id);
    if(error){setNotice('Não foi possível excluir esta pasta.');return;}
    setFolders(old=>old.filter(f=>f.id!==folder.id));
    setSermons(old=>old.map(s=>s.folder_id===folder.id?{...s,folder_id:null}:s));
    if(selected===folder.id)setSelected('none');
    setNotice('Pasta excluída. Suas mensagens continuam salvas.');
  };
  return <section className="content folders-page">
    <div className="page-heading"><div><span className="eyebrow">SUA BIBLIOTECA</span><h1>Pastas</h1><p>Organize suas mensagens por séries, temas ou ocasiões.</p></div></div>
    {isDemo&&<div className="agenda-notice">Demonstração somente para visualização. Nenhuma pasta ou mensagem real será carregada ou alterada.</div>}
    {notice&&<div className="agenda-notice">{notice}</div>}
    <form className="folder-create editor-card" onSubmit={create}>
      <div className="editor-section-heading"><div><b>Criar uma pasta</b><span>Dê um nome que ajude a encontrar suas mensagens.</span></div></div>
      <div className="folder-create-row"><input aria-label="Nome da pasta" value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Estudos em João, Família, Fé..." maxLength={80} required disabled={isDemo}/><button className="primary" disabled={isDemo||busy}><Plus size={16}/>{busy?'Criando...':'Criar pasta'}</button></div>
    </form>
    <div className="folder-workspace">
      <aside className="folder-sidebar">
        <button className={selected==='all'?'folder-filter active':'folder-filter'} onClick={()=>setSelected('all')}><FolderOpen size={17}/>Todas as mensagens<span>{sermons.length}</span></button>
        <button className={selected==='none'?'folder-filter active':'folder-filter'} onClick={()=>setSelected('none')}><Folder size={17}/>Sem pasta<span>{sermons.filter(s=>!s.folder_id).length}</span></button>
        {folders.map(folder=><div className="folder-filter-row" key={folder.id}><button className={selected===folder.id?'folder-filter active':'folder-filter'} onClick={()=>setSelected(folder.id)}><Folder size={17} color={folder.color}/>{folder.name}<span>{sermons.filter(s=>s.folder_id===folder.id).length}</span></button><button className="folder-delete" title={'Excluir '+folder.name} onClick={()=>void remove(folder)} disabled={isDemo}><Trash2 size={15}/></button></div>)}
      </aside>
      <div className="folder-content"><div className="section-title"><div><h2>{selected==='all'?'Todas as mensagens':selected==='none'?'Sem pasta':folders.find(f=>f.id===selected)?.name||'Pasta'}</h2><p>{visible.length} mensagem(ns)</p></div></div>
        {visible.length?visible.map(sermon=><article className="folder-sermon" key={sermon.id}><div className="sermon-symbol"><BookOpen/></div><div className="sermon-info"><b>{sermon.title}</b><span>{sermon.theme}</span></div><select aria-label={'Pasta da mensagem '+sermon.title} value={sermon.folder_id||''} onChange={e=>void assign(sermon.id,e.target.value)} disabled={isDemo}><option value="">Sem pasta</option>{folders.map(folder=><option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></article>):<div className="empty">Nenhuma mensagem nesta seleção. Crie uma pasta ou mova uma mensagem para cá.</div>}
      </div>
    </div>
  </section>;
}