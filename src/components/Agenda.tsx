import { FormEvent, useEffect, useState } from 'react';
import { CalendarDays, MapPin, Plus, Trash2, Clock, BookOpen } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Sermon = { id: string; title: string };
type EventRow = { id: string; title: string; starts_at: string; location: string; sermon_id: string | null; reminder_minutes: number; notes: string };
type Props = { sermons: Sermon[]; isDemo?: boolean };

export default function Agenda({ sermons, isDemo = false }: Props) {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [location, setLocation] = useState('');
  const [sermonId, setSermonId] = useState('');
  const [reminder, setReminder] = useState(60);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = async () => {
    if (isDemo) return;
    const { data, error } = await supabase.from('preaching_events').select('*').order('starts_at', { ascending: true });
    if (error) { setNotice('A agenda precisa da atualização do banco de dados. Execute a migração indicada no projeto.'); return; }
    setEvents((data || []) as EventRow[]);
  };

  useEffect(() => { if (!isDemo) void load(); }, [isDemo]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (isDemo) { setNotice('Modo demonstração: a agenda está somente para visualização.'); return; }
    if (!title.trim() || !startsAt) return;
    setBusy(true); setNotice('');
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) { setBusy(false); return; }
    const { data, error } = await supabase.from('preaching_events').insert({
      user_id: userData.user.id,
      title: title.trim(),
      starts_at: new Date(startsAt).toISOString(),
      location: location.trim(),
      sermon_id: sermonId || null,
      reminder_minutes: reminder,
      notes: notes.trim()
    }).select().single();
    setBusy(false);
    if (error) { setNotice('Não foi possível salvar o compromisso. Confira a atualização do banco.'); return; }
    setEvents(old => [...old, data as EventRow].sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
    setTitle(''); setStartsAt(''); setLocation(''); setSermonId(''); setReminder(60); setNotes('');
    setNotice('Compromisso salvo na sua agenda.');
  };

  const remove = async (id: string) => {
    if (isDemo) { setNotice('Modo demonstração: exclusões estão desativadas.'); return; }
    if (!window.confirm('Excluir este compromisso da agenda?')) return;
    const { error } = await supabase.from('preaching_events').delete().eq('id', id);
    if (error) { setNotice('Não foi possível excluir o compromisso.'); return; }
    setEvents(old => old.filter(item => item.id !== id));
  };

  const upcoming = events.filter(event => new Date(event.starts_at).getTime() >= Date.now());
  const past = events.filter(event => new Date(event.starts_at).getTime() < Date.now());

  return <section className="content agenda-page">
    <div className="page-heading"><div><span className="eyebrow">PLANEJAMENTO</span><h1>Agenda de pregações</h1><p>Organize seus próximos compromissos e vincule cada um a uma mensagem.</p></div></div>
    {isDemo && <div className="agenda-notice">Demonstração somente para visualização. Nenhum compromisso será carregado ou alterado.</div>}
    {notice && <div className="agenda-notice">{notice}</div>}
    <div className="agenda-layout">
      <form className="editor-card agenda-form" onSubmit={save}>
        <div className="editor-section-heading"><div><b>Novo compromisso</b><span>Cadastre data, horário e local.</span></div></div>
        <label>Nome do compromisso</label><input required value={title} onChange={event => setTitle(event.target.value)} placeholder="Ex.: Culto de domingo à noite" maxLength={160} disabled={isDemo}/>
        <label>Data e horário</label><input required type="datetime-local" value={startsAt} onChange={event => setStartsAt(event.target.value)} disabled={isDemo}/>
        <label>Local</label><input value={location} onChange={event => setLocation(event.target.value)} placeholder="Nome da igreja ou endereço" disabled={isDemo}/>
        <label>Vincular mensagem</label><select value={sermonId} onChange={event => setSermonId(event.target.value)} disabled={isDemo}><option value="">Nenhuma mensagem selecionada</option>{sermons.map(sermon => <option key={sermon.id} value={sermon.id}>{sermon.title}</option>)}</select>
        <label>Lembrete</label><select value={reminder} onChange={event => setReminder(Number(event.target.value))} disabled={isDemo}><option value={0}>Sem lembrete</option><option value={1440}>Um dia antes</option><option value={60}>Uma hora antes</option></select>
        <label>Observações</label><textarea className="structured-textarea compact" rows={3} value={notes} onChange={event => setNotes(event.target.value)} placeholder="Detalhes adicionais..." disabled={isDemo}/>
        <button className="primary" type="submit" disabled={isDemo || busy}><Plus size={16}/>{busy ? 'Salvando...' : 'Adicionar à agenda'}</button>
        <p className="agenda-footnote">Os compromissos ficam salvos na sua conta. As notificações serão ativadas em uma próxima etapa.</p>
      </form>
      <div className="agenda-events">
        <div className="section-title"><div><h2>Próximos compromissos</h2><p>{upcoming.length} agendado(s)</p></div><CalendarDays color="#d6ad55"/></div>
        {upcoming.length ? upcoming.map(item => <article className="agenda-event" key={item.id}>
          <div className="agenda-date"><b>{new Date(item.starts_at).toLocaleDateString('pt-BR', { day: '2-digit' })}</b><span>{new Date(item.starts_at).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '').toUpperCase()}</span></div>
          <div className="agenda-event-info"><b>{item.title}</b><span><Clock size={13}/>{new Date(item.starts_at).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>{item.location && <span><MapPin size={13}/>{item.location}</span>}{item.sermon_id && <span><BookOpen size={13}/>{sermons.find(sermon => sermon.id === item.sermon_id)?.title || 'Mensagem vinculada'}</span>}</div>
          <button className="agenda-delete" onClick={() => void remove(item.id)} aria-label="Excluir compromisso" disabled={isDemo}><Trash2 size={16}/></button>
        </article>) : <div className="empty agenda-empty">Sua agenda está livre. Cadastre o próximo compromisso.</div>}
        {!!past.length && <><div className="section-title"><div><h2>Compromissos anteriores</h2><p>{past.length} registro(s)</p></div></div>{past.slice().reverse().map(item => <article className="agenda-event past" key={item.id}><div className="agenda-date"><b>{new Date(item.starts_at).toLocaleDateString('pt-BR', { day: '2-digit' })}</b><span>{new Date(item.starts_at).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '').toUpperCase()}</span></div><div className="agenda-event-info"><b>{item.title}</b><span><Clock size={13}/>{new Date(item.starts_at).toLocaleString('pt-BR')}</span>{item.location && <span><MapPin size={13}/>{item.location}</span>}</div><button className="agenda-delete" onClick={() => void remove(item.id)} aria-label="Excluir compromisso" disabled={isDemo}><Trash2 size={16}/></button></article>)}</>}
      </div>
    </div>
  </section>;
}
