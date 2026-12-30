/** Tasks you teach Ultron on the phone: you do it once, PilotService.kt does it again. No AI is involved. */
import { invoke } from '@tauri-apps/api/core';
import { errorText } from './brain';

export type Lesson = { name: string; steps: string[] };
export type Task = { do: 'learn' | 'replay' | 'unlearn'; name: string } | { do: 'list' };

export const lessons = (): Promise<Lesson[]> =>
  invoke<{ lessons: Lesson[] }>('plugin:ultronpilot|lessons').then((r) => r.lessons, () => []);
export const unlearn = (name: string) => invoke('plugin:ultronpilot|unlearn', { name }).catch(() => undefined);

const CALL = /^[^\p{L}\p{M}\p{N}]*((hey|ok|okay|oye|hola)\s+)?(ultr[oó]n[\s,.!]+)?((please|can you|could you|por favor|puedes|podr[ií]as)\s+)*|([\s,]+(please|por favor|ultr[oó]n|sir|señor|senor))*[^\p{L}\p{M}\p{N}]*$/giu;
const plain = (s: string) => s.replace(CALL, '').trim();
const key = (s: string) => plain(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

const TEACH = /^(?:(?:let me|i(?:['’]ll| will| want to)) (?:teach|show) you|teach you|watch me|(?:d[eé]jame|te voy a|quiero) enseñarte|ens[eé]ñarte|m[ií]rame)(?: how| c[oó]mo)?(?: to| a)? (.{2,60})$/iu;
const SHOW = /^let me show you (?!how )/i; // "let me show you my dog" is for the camera
const LIST = /^(?:what (?:have i taught you|tasks (?:do you know|have i taught you))|(?:show|list) (?:my |the )?(?:taught )?tasks|qu[eé] (?:te he enseñado|tareas (?:sabes|te he enseñado))|(?:muestra|lista) (?:mis |las )?tareas(?: enseñadas)?)$/iu;

/** What *said* asks of the taught tasks, or null when it is about something else. */
export function parseTask(said: string, known: string[]): Task | null {
  const text = plain(said);
  if (LIST.test(text)) return { do: 'list' };
  const teach = !SHOW.test(text) && !/\b(?:my voice|mi voz)\b/iu.test(text) && text.match(TEACH);
  if (teach) return { do: 'learn', name: teach[1].trim() };
  const find = (s: string) => known.find((n) => key(n) === key(s));
  const forget = text.match(/^(?:forget (?:how to |the task )?|olvida (?:c[oó]mo |la tarea )?)(.+)$/iu);
  const gone = forget && find(forget[1]);
  if (gone) return { do: 'unlearn', name: gone };
  // Its own words, or "do …". Never something similar: the wrong task could send the wrong thing.
  const name = find(text) ?? find(text.replace(/^(?:do|run|start|repeat|haz|ejecuta|inicia|repite)(?: the task| la tarea)? /iu, ''));
  return name ? { do: 'replay', name } : null;
}

/** Does it; resolves to what Ultron says. */
export async function runTask(task: Task, known: Lesson[], signal: AbortSignal): Promise<string> {
  if (task.do === 'list')
    return known.length ? `Me enseñaste: ${known.map((l) => l.name).join(', ')}.` : 'Aún nada. Di “Déjame enseñarte a…” y hazlo una vez; yo observaré.';
  if (task.do === 'unlearn') {
    await unlearn(task.name);
    return `Olvidado: ${task.name}.`;
  }
  const halt = () => void invoke('plugin:ultronpilot|halt').catch(() => undefined);
  signal.addEventListener('abort', halt);
  try {
    return (await invoke<{ said: string }>(`plugin:ultronpilot|${task.do}`, { name: task.name })).said;
  } catch (e) {
    return errorText(e) === 'off' ? 'Piloto está desactivado en los ajustes de accesibilidad de Android.' : 'Eso no funcionó. Inténtalo de nuevo.';
  } finally {
    signal.removeEventListener('abort', halt);
  }
}
