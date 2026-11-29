import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';

type TopicDetails = { observation:string; application:string; illustration:string; keyPhrase:string; bibleVerse:string };
type PreachingSection = { title:string; body:string; details?:TopicDetails|null };
type Props = {
  title: string;
  theme: string;
  baseText: string;
  introduction: string;
  points: string[];
  topicDetails: TopicDetails[];
  conclusion: string;
  onClose: () => void;
};

export default function PreachingMode({ title, theme, baseText, introduction, points, topicDetails, conclusion, onClose }: Props) {
  const sections = useMemo<PreachingSection[]>(() => [
    ...(introduction.trim() ? [{ title: 'Introdução', body: introduction }] : []),
    ...points.map((body, index) => ({ title: `Tópico ${index + 1}`, body, details: topicDetails[index] || null })).filter(section => section.body.trim() || Object.values(section.details || {}).some(value => value.trim())),
    ...(conclusion.trim() ? [{ title: 'Conclusão', body: conclusion }] : [])
  ], [introduction, points, topicDetails, conclusion]);
  const [index, setIndex] = useState(0);
  const [minutes, setMinutes] = useState(40);
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [showBible, setShowBible] = useState(false);
  const total = minutes * 60;
  const remaining = total - elapsed;
  const progress = total > 0 ? elapsed / total : 0;
  const warning = progress >= .8 ? 'danger' : progress >= .5 ? 'warning' : 'normal';
  const format = (value: number) => {
    const abs = Math.abs(value);
    return `${Math.floor(abs / 60).toString().padStart(2, '0')}:${(abs % 60).toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsed(value => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') setIndex(value => Math.min(sections.length - 1, value + 1));
      if (event.key === 'ArrowLeft') setIndex(value => Math.max(0, value - 1));
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sections.length, onClose]);

  const active = sections[index];
  return <div className={`preaching-mode timer-${warning}`}>
    <header className="preaching-header">
      <button className="preaching-back" onClick={onClose}><ArrowLeft size={18}/> Voltar ao Palavra Viva</button>
      <div className="preaching-brand">PALAVRA VIVA <span>•</span> MODO PREGAÇÃO</div>
      <button className="preaching-icon" onClick={onClose} aria-label="Fechar modo pregação"><X/></button>
    </header>
    <main className="preaching-main">
      <div className="preaching-kicker">{theme || 'MENSAGEM'}</div>
      <h1>{title || 'Mensagem sem título'}</h1>
      <div className="preaching-meta">
        <button className="preaching-scripture" onClick={() => setShowBible(true)} disabled={!baseText.trim()}><BookOpen size={16}/>{baseText || 'Adicionar texto bíblico base'}</button>
        <span>{sections.length ? `Parte ${index + 1} de ${sections.length}` : 'Sem tópicos cadastrados'}</span>
      </div>
      <section className="preaching-content">
        {active ? <><div className="preaching-section-label">{active.title}</div><div className="preaching-body">{active.body}</div>{active.details && <div className="preaching-topic-details">{([['Observação',active.details.observation],['Aplicação',active.details.application],['Ilustração',active.details.illustration],['Frase-chave',active.details.keyPhrase],['Referência bíblica',active.details.bibleVerse]] as const).filter(([,value])=>value.trim()).map(([label,value])=><div className="preaching-detail" key={label}><b>{label}</b><p>{value}</p></div>)}</div>}</> : <p>Esta mensagem ainda não possui introdução, tópicos ou conclusão preenchidos.</p>}
      </section>
      <div className="preaching-navigation">
        <button onClick={() => setIndex(value => Math.max(0, value - 1))} disabled={index === 0}><ChevronLeft/> Anterior</button>
        <div className="preaching-dots">{sections.map((section, item) => <button key={section.title + item} aria-label={section.title} className={item === index ? 'active' : ''} onClick={() => setIndex(item)}/>)}</div>
        <button onClick={() => setIndex(value => Math.min(sections.length - 1, value + 1))} disabled={!sections.length || index >= sections.length - 1}>Próximo <ChevronRight/></button>
      </div>
    </main>
    <aside className="preaching-timer">
      <div className="timer-title"><Timer size={16}/> CRONÔMETRO DA PREGAÇÃO</div>
      <div className="timer-display">{remaining < 0 ? '+' : ''}{format(remaining)}</div>
      <div className="timer-progress"><span style={{ width: `${Math.min(100, progress * 100)}%` }}/></div>
      <div className="timer-status">{remaining < 0 ? 'TEMPO ESGOTADO' : warning === 'danger' ? 'ATENÇÃO: 80% DO TEMPO' : warning === 'warning' ? 'METADE DO TEMPO' : 'TEMPO RESTANTE'}</div>
      <div className="timer-config"><label htmlFor="preaching-minutes">Tempo previsto (minutos)</label><input id="preaching-minutes" type="number" min="1" max="240" value={minutes} disabled={running} onChange={event => setMinutes(Math.max(1, Math.min(240, Number(event.target.value) || 1)))}/></div>
      <div className="timer-actions"><button onClick={() => setRunning(value => !value)}>{running ? <Pause size={17}/> : <Play size={17}/>} {running ? 'Pausar' : 'Iniciar'}</button><button onClick={() => { setRunning(false); setElapsed(0); }} aria-label="Reiniciar cronômetro"><RotateCcw size={17}/></button></div>
      <div className="timer-hint">O cronômetro muda de cor ao atingir 50% e 80% do tempo definido.</div>
    </aside>
    {showBible && <div className="preaching-bible-backdrop" onClick={() => setShowBible(false)}><section className="preaching-bible" onClick={event => event.stopPropagation()}><button className="preaching-icon" onClick={() => setShowBible(false)}><X/></button><div className="preaching-kicker">TEXTO BÍBLICO BASE</div><h2>{baseText}</h2><p>Consulte a passagem na área Bíblia do Palavra Viva. O texto de referência da mensagem permanece disponível aqui durante a pregação.</p><button className="preaching-bible-close" onClick={() => setShowBible(false)}>Voltar à mensagem</button></section></div>}
  </div>;
}
