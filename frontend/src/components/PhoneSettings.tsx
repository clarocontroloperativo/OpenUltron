import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, AudioLines, ChevronRight, CircleHelp, ExternalLink, Heart, KeyRound, MessageSquareText, Monitor, Palette, type LucideIcon } from 'lucide-react';
import { cloudNames, errorText, openKeyPage } from '../lib/brain';
import { onWebPhone, type PhoneLink } from '../lib/phone';
import { NOTES, type Notes } from '../lib/releaseNotes';
import type { License } from '../lib/license';
import type { Settings } from '../pages/UltronPage';
import { OtherAi, PhoneLinkSettings, WebLinkSettings } from './PhoneLink';
import { GemmaStep, KeyStep, SETUP_CSS, useGemma } from './PhoneSetup';
import { UpdateRow, type UpdateState } from './PhoneUpdate';

/**
 * Settings on the phone, laid out like Android's own: a short menu with the current value under
 * each name, every topic on its own page, and "About and help" last. The PC keeps its drawer.
 */
export type SettingsPage = 'menu' | 'ai' | 'gemma' | 'other' | 'pc' | 'voice' | 'talk' | 'look' | 'support' | 'about' | 'help' | 'notes';
const PARENT: Partial<Record<SettingsPage, SettingsPage>> = { gemma: 'ai', other: 'ai', help: 'about', notes: 'about' };
/** Where "back" goes; null closes Settings. */
export const pageBefore = (page: SettingsPage): SettingsPage | null => (page === 'menu' ? null : PARENT[page] ?? 'menu');

const TITLES: Record<SettingsPage, string> = {
  menu: 'Ajustes',
  ai: 'IA y claves',
  gemma: 'Gemma en este teléfono',
  other: 'Otra IA',
  pc: 'Tu PC',
  voice: 'Voz e idioma',
  talk: 'Conversación',
  look: 'Aspecto y tema',
  support: 'Apoyar a Ultron',
  about: 'Acerca de y ayuda',
  help: 'Qué puedes decir',
  notes: 'Novedades',
};
const LANGS: Record<Settings['lang'], string> = {
  'es-ES': 'Español',
  'en-US': 'English (US)',
  'en-GB': 'English (UK)',
  'en-IN': 'English (India)',
  'pt-BR': 'Português (Brasil)',
  'it-IT': 'Italiano',
  'hi-IN': 'Hindi',
};
type LookId = Settings['orb'] | 'humanoid';
const LOOKS: [LookId, string, string][] = [
  ['neural', 'Orbe neuronal', 'El orbe rojo que reacciona a todo. Propio de Ultron'],
  ['classic', 'Orbe clásico', 'Una red luminosa. Más ligero para equipos antiguos'],
  ['humanoid', 'Humanoide', 'El holograma a pantalla completa'],
];
const lookOf = (s: Settings): LookId => (s.look === 'humanoid' ? 'humanoid' : s.orb);
const HELP: [title: string, text: string, say?: string][] = [
  ['Háblale', 'Toca el orbe y habla, o escribe abajo.', '¿Cómo está el clima en Lima?'],
  ['Comandos rápidos', 'Alarmas, temporizadores, música, volumen, llamadas y abrir apps funcionan al instante, sin clave de IA.', 'Pon un temporizador de 10 minutos'],
  ['Muéstrale algo', 'Toca la cámara, apunta a un menú, una planta o una página y pregunta.', 'Traduce esto'],
  ['Deja que use tus apps', 'Toca la mira y di la tarea. Piloto pregunta antes de publicar, enviar, comprar o borrar, y DETENER lo para.', 'Abre la calculadora y suma 5 más 4'],
  ['Memoria', 'Guarda lo que le pidas en este dispositivo.', 'Recuerda que estacioné en el nivel 3'],
  ['Cambiar el aspecto', 'Toca la figura arriba o pídelo por voz.', 'Modo humanoide'],
  ['Con tu PC', 'Cuando está vinculada, tu PC ejecuta los comandos. Agrega “en mi teléfono” para hacerlos aquí.', 'Pon una alarma a las 7 en mi teléfono'],
];

const WEB_HELP = ['Háblale', 'Muéstrale algo']; // the rest needs the Android app

type Props = {
  page: SettingsPage;
  onPage: (p: SettingsPage | null) => void;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  onReset: () => void;
  onLook: (look: Settings['look'], orb: Settings['orb']) => void;
  accents: Record<Settings['accent'], { label: string; c: string }>;
  pcVoices: readonly (readonly [id: string, name: string])[];
  phoneVoices: SpeechSynthesisVoice[];
  link: PhoneLink;
  linked: boolean; // the PC answers right now
  onLink: (l: PhoneLink) => void;
  onSave: (l: PhoneLink) => void;
  onScan: () => void;
  onForget: () => void;
  adhd: boolean | null; // null: kept on the PC, which isn't there
  onAdhd: (on: boolean) => void;
  supporter: License | null;
  onKey: (key: string) => Promise<boolean>;
  onSupport: () => void;
  updates: UpdateState;
};

export function PhoneSettings(p: Props) {
  const { page, onPage: go, settings: s, update, link } = p;
  const web = onWebPhone(); // the PC has the AI and its keys
  const gemma = useGemma();
  const title = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLElement>(null);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
    title.current?.focus({ preventScroll: true }); // a screen reader says where you are
  }, [page]);

  const clouds = cloudNames(link);
  const version = p.updates.mine.split('-')[0];
  const found = p.updates.update?.version;
  const male = s.kokoroVoice[1] === 'm';
  const voiceName = !p.linked || s.engine !== 'browser' ? (male ? 'Masculina' : 'Femenina') : 'Voz del teléfono';

  return (
    <aside ref={body} className="jv-drawer ps" role="dialog" aria-modal="true" aria-labelledby="ps-title">
      <style>{SETUP_CSS + CSS}</style>
      <header className="ps-head">
        <button className="ph-ico" onClick={() => go(pageBefore(page))} aria-label={page === 'menu' ? 'Cerrar ajustes' : 'Atrás'}><ArrowLeft size={24} /></button>
        <h2 id="ps-title" ref={title} tabIndex={-1}>{TITLES[page]}</h2>
      </header>
      <div className="ps-page" key={page}>
        {page === 'menu' && (
          <>
            <Card>
              {!web && <Row icon={KeyRound} name="IA y claves" now={clouds.join(', ') || (gemma?.state === 'ready' ? 'Gemma en este teléfono' : 'Agregar una clave gratuita')} onClick={() => go('ai')} />}
              <Row icon={Monitor} name="Tu PC" now={!web && link.standalone ? 'Sin usar' : p.linked ? 'Vinculada' : (web || link.address) && link.key ? 'Sin respuesta' : 'Aún sin vincular'} onClick={() => go('pc')} />
            </Card>
            <Card>
              <Row icon={AudioLines} name="Voz e idioma" now={`${voiceName}, ${LANGS[s.lang]}`} onClick={() => go('voice')} />
              <Row icon={MessageSquareText} name="Conversación" now={`Respuestas ${s.replyStyle === 'short' ? 'cortas' : 'detalladas'}${s.callMe ? `, te llama ${s.callMe}` : ''}`} onClick={() => go('talk')} />
              <Row icon={Palette} name="Aspecto y tema" now={`${LOOKS.find(([l]) => l === lookOf(s))?.[1]}, ${p.accents[s.accent].label}`} onClick={() => go('look')} />
            </Card>
            <Card>
              <Row icon={Heart} name="Apoyar a Ultron" now={p.supporter ? `Gracias, ${p.supporter.who}` : 'Ultron es gratis. Ayuda a mantenerlo'} onClick={() => go('support')} />
              <Row icon={CircleHelp} name="Acerca de y ayuda" now={web ? 'Qué puedes decir, privacidad, código fuente' : found ? `Versión ${found} lista para ti` : `Versión ${version}`} dot={!!found} onClick={() => go('about')} />
            </Card>
          </>
        )}

        {page === 'ai' && (
          <>
            <div className="pu ps-pu"><KeyStep link={link} onSave={p.onSave} /></div>
            <Card>
              <Row name="Gemma en este teléfono" now={gemma?.state === 'ready' ? 'Lista, funciona sin internet' : 'Privada y gratis, sin clave. 2.5 GB'} onClick={() => go('gemma')} />
              <Row name="Otra IA" now={link.cloudKey ? 'Clave agregada' : 'Cualquier servicio compatible con OpenAI'} onClick={() => go('other')} />
            </Card>
          </>
        )}
        {page === 'gemma' && <div className="pu ps-pu"><GemmaStep link={link} gemma={gemma} onSave={p.onSave} /></div>}
        {page === 'other' && <OtherAi link={link} onChange={p.onLink} onSave={p.onSave} />}

        {page === 'pc' && (
          <>
            {web ? (
              <WebLinkSettings link={link} linked={p.linked} onChange={p.onLink} onSave={p.onSave} onForget={p.onForget} />
            ) : (
              <PhoneLinkSettings link={link} linked={p.linked} onChange={p.onLink} onSave={p.onSave} onScan={p.onScan} onForget={p.onForget} />
            )}
            {p.linked && (
              <label>
                Tu PC responde con
                <select value={s.model} onChange={(e) => update({ model: e.target.value as Settings['model'] })}>
                  <option value="ultron-free">Nube primero (rápido, gratis)</option>
                  <option value="qwen3.5:2b">Solo su propia IA local (privado, más lento)</option>
                </select>
              </label>
            )}
          </>
        )}

        {page === 'voice' && (
          <>
            <label>
              Idioma en el que hablas
              <select value={s.lang} onChange={(e) => update({ lang: e.target.value as Settings['lang'] })}>
                {(Object.keys(LANGS) as Settings['lang'][]).map((l) => <option key={l} value={l}>{LANGS[l]}</option>)}
              </select>
            </label>
            {p.linked && (
              <label>
                Motor de voz
                <select value={s.engine} onChange={(e) => update({ engine: e.target.value as Settings['engine'] })}>
                  <option value="ultron">Ultron (profunda, metálica)</option>
                  <option value="browser">Voz del teléfono (instantánea)</option>
                  <option value="kokoro">Kokoro (tu PC, ~3 s por frase)</option>
                </select>
              </label>
            )}
            {!p.linked && !web ? (
              <Pick name="Voz" now={male ? 'em_alex' : 'ef_dora'} from={[['em_alex', 'Masculina'], ['ef_dora', 'Femenina']]} onPick={(v) => update({ kokoroVoice: v })} />
            ) : s.engine === 'browser' ? (
              <label>
                Voz
                <select value={s.browserVoice} onChange={(e) => update({ browserVoice: e.target.value })}>
                  <option value="">Automática (mejor voz disponible)</option>
                  {p.phoneVoices.filter((v) => v.lang.toLowerCase().startsWith(s.lang.slice(0, 2).toLowerCase()) || /^es/i.test(v.lang)).map((v) => <option key={v.name} value={v.name}>{v.name} · {v.lang}</option>)}
                </select>
              </label>
            ) : (
              <label>
                Voz
                <select value={s.kokoroVoice} onChange={(e) => update({ kokoroVoice: e.target.value })}>
                  {p.pcVoices.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            )}
            <label>
              <span>Velocidad al hablar <output>{s.rate.toFixed(2)}×</output></span>
              <input type="range" min="0.7" max="1.5" step="0.05" value={s.rate} onChange={(e) => update({ rate: Number(e.target.value) })} />
            </label>
            <Card>
              <Switch name="Di “Ultron” para iniciar" now="Las continuaciones en los siguientes 30 s no lo necesitan" on={s.wakeWord} onFlip={(on) => update({ wakeWord: on })} />
            </Card>
          </>
        )}

        {page === 'talk' && (
          <>
            <Pick name="Respuestas" now={s.replyStyle} from={[['short', 'Cortas'], ['detailed', 'Detalladas']]} onPick={(v) => update({ replyStyle: v })} />
            <label>
              Ultron te llama
              <input value={s.callMe} onChange={(e) => update({ callMe: e.target.value })} placeholder="señor" />
            </label>
            <label>
              Quién lo creó, cuando alguien pregunte
              <input value={s.creator} onChange={(e) => update({ creator: e.target.value })} placeholder="Tu nombre" />
              <small>Se guarda solo en este dispositivo.</small>
            </label>
            {p.adhd !== null && (
              <Card>
                <Switch name="Modo TDAH" now="Respuestas cortas, el siguiente paso primero, un paso a la vez. Se guarda en tu PC" on={p.adhd} onFlip={p.onAdhd} />
              </Card>
            )}
          </>
        )}

        {page === 'look' && (
          <>
            <fieldset>
              <legend>Tu aspecto predeterminado</legend>
              <Card>
                {LOOKS.filter(([l]) => !web || l !== 'humanoid').map(([l, name, about]) => (
                  <label key={l} className="ps-row">
                    <span><b>{name}</b><small>{about}</small></span>
                    <input type="radio" name="look" checked={lookOf(s) === l} onChange={() => p.onLook(l === 'humanoid' ? 'humanoid' : 'orb', l === 'humanoid' ? s.orb : l)} />
                  </label>
                ))}
              </Card>
            </fieldset>
            {!web && <p className="jv-hint">Ultron se abre con este aspecto. Di “modo humanoide” o “modo orbe”, o toca la figura arriba, para cambiarlo temporalmente.</p>}
            <fieldset>
              <legend>Color <output>{p.accents[s.accent].label}</output></legend>
              <div className="jv-swatches">
                {(Object.keys(p.accents) as Settings['accent'][]).map((k) => (
                  <button key={k} className={s.accent === k ? 'on' : ''} style={{ '--sw': p.accents[k].c } as CSSProperties} onClick={() => update({ accent: k })} aria-label={p.accents[k].label} aria-pressed={s.accent === k} />
                ))}
              </div>
            </fieldset>
          </>
        )}

        {page === 'support' && <Support supporter={p.supporter} onKey={p.onKey} onSupport={p.onSupport} />}

        {page === 'about' && (
          <>
            {!web && <UpdateRow s={p.updates} />}
            <Card>
              {!web && <Row name="Novedades" now="Qué cambió en cada versión" onClick={() => go('notes')} />}
              <Row name="Qué puedes decir" now="Ejemplos de todo lo que hace Ultron" onClick={() => go('help')} />
            </Card>
            <Links from={[['problem', 'Reportar un problema', 'Abre GitHub. Nunca publiques tus claves de IA'], ['privacy', 'Privacidad', 'Qué sale de tu dispositivo y adónde va'], ['star', 'Código fuente', 'Código abierto, por Nitish y colaboradores']]} />
            <h3>Créditos</h3>
            <Links from={[['instagram', 'Creado por Nitish', '@mrashwathama en Instagram'], ...(web ? [] : [['credits', 'Proyectos abiertos', 'En qué se basa Piloto'] as ['credits', string, string]])]} />
            <Reset onReset={p.onReset} />
          </>
        )}
        {page === 'help' && (
          <Card>
            {HELP.filter(([name]) => !web || WEB_HELP.includes(name)).map(([name, text, say]) => (
              <div key={name} className="ps-text">
                <b>{name}</b>
                <p>{text}</p>
                {say && <q>{say}</q>}
              </div>
            ))}
          </Card>
        )}
        {page === 'notes' && (
          <>
            {NOTES.map((n) => (
              <section key={n.version} aria-labelledby={`v${n.version}`}>
                <h3 id={`v${n.version}`}>Versión {n.version}{n.version === version && <small>Tienes esta versión</small>}</h3>
                <Card><Changes notes={n} /></Card>
              </section>
            ))}
            <Links from={[['releases', 'Todas las versiones', 'En GitHub']]} />
          </>
        )}
      </div>
    </aside>
  );
}

/** Once after an update: what the new version brings. */
export function WhatsNew({ notes, onClose }: { notes: Notes; onClose: () => void }) {
  return (
    <div className="ph-scrim up-over" onClick={onClose}>
      <style>{CSS}</style>
      <section className="ph-sheet ps-new" role="dialog" aria-modal="true" aria-labelledby="ps-new" onClick={(e) => e.stopPropagation()}>
        <h2 id="ps-new">Novedades en {notes.version}</h2>
        <div className="ps-scroll" tabIndex={0} role="group" aria-label="Cambios"><Changes notes={notes} /></div>
        <button className="ph-start" autoFocus onClick={onClose}>Entendido</button>
      </section>
    </div>
  );
}

const Changes = ({ notes }: { notes: Notes }) => notes.items.map(([name, text]) => <div key={name} className="ps-text"><b>{name}</b><p>{text}</p></div>);
const Card = ({ children }: { children: ReactNode }) => <div className="ps-card">{children}</div>;

function Row({ icon: Icon, name, now, dot, out, onClick }: { icon?: LucideIcon; name: string; now: string; dot?: boolean; out?: boolean; onClick: () => void }) {
  return (
    <button className="ps-row" onClick={onClick}>
      {Icon && <Icon size={24} strokeWidth={1.75} aria-hidden />}
      <span><b>{name}</b><small className={dot ? 'on' : ''}>{now}</small></span>
      {out ? <ExternalLink size={18} aria-hidden /> : <ChevronRight size={20} aria-hidden />}
    </button>
  );
}

function Switch({ name, now, on, onFlip }: { name: string; now: string; on: boolean; onFlip: (on: boolean) => void }) {
  return (
    <label className="ps-row">
      <span><b>{name}</b><small>{now}</small></span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onFlip(e.target.checked)} />
    </label>
  );
}

/** One of two: both are in sight, one tap. */
function Pick<T extends string>({ name, now, from, onPick }: { name: string; now: T; from: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="ps-pick">
      <span>{name}</span>
      <div className="ph-tabs pl-mode" role="group" aria-label={name}>
        {from.map(([v, label]) => <button key={v} aria-pressed={now === v} onClick={() => onPick(v)}>{label}</button>)}
      </div>
    </div>
  );
}

function Links({ from }: { from: [page: Parameters<typeof openKeyPage>[0], name: string, now: string][] }) {
  const [note, setNote] = useState('');
  return (
    <>
      <Card>
        {from.map(([page, name, now]) => <Row key={page} out name={name} now={now} onClick={() => (setNote(''), void openKeyPage(page).catch((e) => setNote(errorText(e))))} />)}
      </Card>
      {note && <p className="jv-hint" role="alert">{note}</p>}
    </>
  );
}

function Reset({ onReset }: { onReset: () => void }) {
  const [step, setStep] = useState<'' | 'ask' | 'done'>('');
  if (step !== 'ask')
    return (
      <>
        <button className="jv-reset" onClick={() => setStep('ask')}>Restablecer ajustes</button>
        {step && <p className="jv-hint" role="status">Listo. Todo volvió a los valores predeterminados.</p>}
      </>
    );
  return (
    <div className="ps-ask" role="alertdialog" aria-label="¿Restablecer ajustes?">
      <p>Voz, idioma, conversación, aspecto y color volverán a sus valores iniciales. Tus claves de IA, vínculo con PC y memoria se conservan.</p>
      <button className="jv-reset jv-go" onClick={() => (onReset(), setStep('done'))}>Sí, restablecer</button>
      <button className="jv-reset" autoFocus onClick={() => setStep('')}>Cancelar</button>
    </div>
  );
}

function Support({ supporter, onKey, onSupport }: { supporter: Props['supporter']; onKey: Props['onKey']; onSupport: () => void }) {
  const [key, setKey] = useState('');
  const [bad, setBad] = useState(false);
  return (
    <>
      <p className="jv-hint">Ultron es gratuito y de código abierto. Un pequeño aporte ayuda a financiar su desarrollo.</p>
      <button className="jv-reset jv-go" onClick={onSupport}>Apoyar a Ultron</button>
      {supporter ? (
        <p className="jv-hint">Gracias, {supporter.who}. Recibes nuevas funciones antes que nadie{supporter.exp < '2090' ? `, hasta ${supporter.exp}` : ''}.</p>
      ) : (
        <form onSubmit={(e) => (e.preventDefault(), void onKey(key).then((ok) => setBad(!ok)))}>
          <label>
            Clave de colaborador
            <input value={key} onChange={(e) => (setKey(e.target.value), setBad(false))} placeholder="PRO1...." spellCheck={false} autoCapitalize="none" />
          </label>
          <button className="jv-reset" disabled={!key.trim()}>Agregar clave</button>
          <p className="jv-hint" role="status">
            {bad ? 'Esa clave no es válida o ya expiró.' : 'Quienes apoyan reciben nuevas funciones unas seis semanas antes. Todo lo demás sigue siendo gratis.'}
          </p>
        </form>
      )}
    </>
  );
}

const CSS = `
.jv-phone .jv-drawer.ps{position:fixed;inset:0;z-index:10;display:block;color-scheme:dark;padding-top:0;animation:ps-in .22s cubic-bezier(.2,.8,.2,1)}
.ps-head{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;max-width:640px;margin:0 auto;padding:max(env(safe-area-inset-top),36px) 0 14px;background:#0d0404}
.ps-head .ph-ico{flex:none;margin-left:-10px}
.jv-phone .ps-head h2{flex:1;min-width:0;line-height:1.15;outline:none;overflow-wrap:anywhere}
.ps-page{display:flex;flex-direction:column;gap:22px;max-width:640px;margin:0 auto;padding-top:6px;animation:ps-in .22s cubic-bezier(.2,.8,.2,1)}
@keyframes ps-in{from{opacity:0;transform:translateX(24px)}}
.ps-card{overflow:hidden;border:1px solid var(--edge);border-radius:24px;background:#1d0b0b}
.ps-card>*+*{border-top:1px solid var(--edge)}
.jv-phone .jv-drawer .ps-row{display:flex;flex-direction:row;align-items:center;gap:18px;width:100%;min-height:72px;padding:12px 18px;border-width:0;background:none;color:var(--text);text-align:left;font:400 16px/1.35 "Geist Variable",sans-serif}
.ps-card>.ps-row+.ps-row{border-top:1px solid var(--edge)!important}
.ps-row:active{background:rgba(255,255,255,.07)}
.ps-row:focus-visible{outline-offset:-3px}
.ps-row>svg{flex:none;color:var(--muted)}.ps-row>svg:first-child{color:color-mix(in srgb,var(--acc) 62%,#fff)}
.ps-row span{flex:1;min-width:0}.ps b,.ps-new b{font-weight:500}.ps-row b{display:block;font-size:17px}
.ps small{display:block;margin-top:2px;font-size:14px;line-height:1.4;color:var(--muted);overflow-wrap:anywhere}
.ps small.on{color:var(--text)}.ps small.on::before{content:"";display:inline-block;width:8px;height:8px;margin-right:8px;border-radius:50%;background:var(--acc)}
.ps legend output{float:none;margin-left:10px;font-size:15px;font-weight:400;color:var(--muted)}
.ps-pick{display:flex;flex-direction:column;gap:8px;font-size:15px;color:var(--muted)}
.ps-pick .ph-tabs button,.ps .pl-mode button{min-width:0;padding-inline:8px;overflow-wrap:anywhere}
.ps input[type=radio]{flex:none;width:24px;height:24px;margin:0;accent-color:var(--acc)}
.ps-text{padding:16px 18px;font-size:16px;line-height:1.45}.ps-text b{font-size:17px}
.ps-text p{margin:4px 0 0;color:var(--muted);text-wrap:pretty}.ps-text q{display:block;margin-top:8px;color:var(--text)}
.ps h3{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 12px;margin:0 0 10px;font:500 18px/1.3 "Geist Variable",sans-serif;color:var(--text)}
.ps h3 small{margin:0}
.ps form,.ps-ask{display:flex;flex-direction:column;gap:14px}.ps-ask p{margin:0;font-size:16px;line-height:1.45;color:var(--text)}
.ps .jv-hint{margin:0}.ps .jv-reset{flex:none}
.jv-phone .jv-drawer .pu.ps-pu{position:static;padding:0;overflow:visible;background:none}
.jv-phone .ps-new{height:auto;max-height:86dvh;padding:28px 0 max(env(safe-area-inset-bottom),20px)}
.ps-new h2{margin:0;padding:0 24px 8px;font:400 26px/1.2 "Geist Variable",sans-serif;letter-spacing:-.02em}
.ps-scroll{flex:1;min-height:0;overflow-y:auto;padding:0 6px;margin-bottom:14px}.ps-scroll>*+*{border-top:1px solid var(--edge)}
.ps-new .ph-start{flex:none}
/* narrow phones, big text: the colours wrap */
.jv-phone .ps .jv-swatches{flex-wrap:wrap;justify-content:flex-start;gap:12px}
@media (prefers-reduced-motion:reduce){.jv-phone .jv-drawer.ps,.ps-page{animation:none}}
`;
