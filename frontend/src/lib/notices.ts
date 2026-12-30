/**
 * "Read my notifications", "Any messages from Ravi?" and "Reply to Ravi that I'm on my way", without an AI:
 * the words stay between this phone and its voice (NoticePlugin.kt). A reply goes out only after your yes.
 */
import { invoke } from '@tauri-apps/api/core';

type Notice = { key: string; app: string; who: string; text: string; code: boolean; hidden?: boolean; chat: boolean; canReply: boolean };
type Ask = { do: 'read'; chats: boolean; from: string } | { do: 'reply'; to: string; text: string };

// Not \W: that also strips Hindi letters.
const START = /^[^\p{L}\p{M}\p{N}]*(?:(?:hey|ok|okay|oye|hola)\s+)?(?:ultr[oó]n[\s,.!]+)?(?:(?:please|can you|could you|por favor|puedes|podr[ií]as)\s+)*/iu;
const END = /(?:[\s,]+(?:please|por favor|ultr[oó]n|sir|señor|senor))*[\s.!?।]*$/iu;
const WHAT = '(?:text )?(notifications?|messages?|texts|notificaci[oó]n(?:es)?|mensajes?)'; // not "text": "read the text" is for the camera
const FROM = '(?: (?:from|on|in|de|en) (?:my |mi )?(.{2,40}?))?';
const READ: [RegExp, (m: RegExpMatchArray) => [string, string | undefined]][] = [
  [new RegExp(`^(?:read|check|tell me|lee(?:me)?|revisa|dime)(?: out)?(?: me)?(?: all)?(?: of)?(?: (?:my|the|any|mis|las|los|alg[uú]n|algunas?))?(?: (?:new|latest|last|unread|recent|nuev[oa]s?|[uú]ltim[oa]s?|recientes|sin leer))? ${WHAT}(?: (?:aloud|out loud|to me|out|en voz alta))?${FROM}$`, 'iu'), (m) => [m[1], m[2]]],
  [new RegExp(`^(?:(?:do i have|have i got|did i get|are there|is there|tengo|hay) )?(?:any |alg[uú]n |algunas? )?(?:new |unread |nuev[oa]s? )?${WHAT}${FROM}$`, 'iu'), (m) => [m[1], m[2]]],
  [new RegExp(`^(?:read|check|lee(?:me)?|revisa)(?: out)?(?: me)? (?:my|mis) (?:new |latest |unread |nuev[oa]s? )?(.{2,30}?) ${WHAT}$`, 'iu'), (m) => [m[2], m[1]]],
  [/^did (?!you\b|i\b|we\b|they\b|it\b)(.{2,40}?) (?:text|message|write to|write)(?: me)?(?: back)?$/i, (m) => ['messages', m[1]]],
  [/^(?:what did i miss|what have i missed|did i miss anything|de qu[eé] me perd[ií]|qu[eé] me perd[ií])$/iu, () => ['notifications', '']],
];
const REPLY = /^(?:(?:reply|answer|respond|write back) to|(?:responde(?:le)?|contesta(?:le)?) a) (.{2,40}?)(?:\s*[:,]\s*|\s+(?:that|saying|and say|and tell (?:him|her|them)(?: that)?|que|diciendo|y dile(?: que)?)\s+)(.{1,500})$/iu;

const ON_PHONE = /\s+(?:(?:on|from) (?:my|the|this) phone|(?:en|desde) (?:mi|el|este) (?:tel[eé]fono|celular|m[oó]vil))$/iu;

/** What you want with your notifications, or null: then it is something else. *linked*: the PC answers, unless you say "on my phone". */
export function noticeAsk(said: string, linked = false): Ask | null {
  const all = said.replace(/’/g, "'").trim().replace(START, '');
  const words = all.replace(END, '');
  if (linked && !ON_PHONE.test(words)) return null;
  const text = words.replace(ON_PHONE, '');
  // Your words as you said them: a "?" or a "please" at the end belongs to the message.
  const back = (linked ? text : all).match(REPLY);
  if (back) return { do: 'reply', to: back[1], text: back[2] };
  for (const [pattern, take] of READ) {
    const m = text.match(pattern);
    if (!m) continue;
    const [what, from = ''] = take(m);
    return { do: 'read', chats: !/^notif/i.test(what), from };
  }
  return null;
}

const MOST = 5;
const plain = (s: string) => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
/** Of that app or person: "ravi" is "Ravi Kumar", not "Travis". */
const isOf = (n: Notice, name: string) => [n.app, n.who].some((x) => ` ${plain(x)} `.includes(` ${plain(name)} `));
const short = (s: string, most: number) => (s.length > most ? `${s.slice(0, most).replace(/\s+\S*$/, '')}…` : s);
const speakable = (s: string) => s.replace(/https?:\/\/\S+/gi, 'un enlace').replace(/\s+/g, ' ').trim();
const stop = (s: string) => (/[.!?…।]$/.test(s) ? s : `${s}.`);

/** Android 15 and newer hide some messages from apps like Ultron, and who wrote them. */
const secret = (app: string, many: number, chat: boolean) => {
  const [what, it] = many > 1 ? [`${many} ${chat ? 'mensajes' : 'notificaciones'}`, chat ? 'leerlos' : 'leerlas'] : [`${chat ? 'este mensaje' : 'esta notificación'}`, chat ? 'leerlo' : 'leerla'];
  return `Android me oculta ${what}. Abre ${app || 'la app'} para ${it}.`;
};
/** After "none from Ravi": one of these could be his. */
const couldBe = (all: Notice[]) => {
  const apps = [...new Set(all.filter((n) => n.hidden && n.chat).map((n) => n.app || 'otra app'))];
  return apps.length ? ` Pero Android me oculta un mensaje en ${apps.join(' y ')} y quién lo envió. Abre ${apps.length > 1 ? 'esas apps' : apps[0]} para verlo.` : '';
};

function line(n: Notice): string {
  const who = speakable(n.who);
  const text = short(speakable(n.text), 200);
  if (n.code) return `${n.app || 'Una app'}: un código. No los leo en voz alta.`;
  return stop([n.app, n.chat && who && text ? `${who} dice: ${text}` : [who, text].filter(Boolean).join(', ')].filter(Boolean).join(': '));
}

/** The notifications in words, the newest first. */
export function readOut(all: Notice[], ask: { chats: boolean; from: string }): string {
  const of = all.filter((n) => (!ask.chats || n.chat) && (!ask.from || isOf(n, ask.from)));
  const whatSing = ask.chats ? 'mensaje' : 'notificación';
  const whatPlur = ask.chats ? 'mensajes' : 'notificaciones';
  if (!of.length) return `No hay ${ask.chats ? 'mensajes nuevos' : 'notificaciones nuevas'}${ask.from ? ` de ${ask.from}` : ''}.${ask.from ? couldBe(all) : ''}`;
  // What an app has hidden is said once, not once for each.
  const same = (a: Notice, b: Notice) => a.hidden && b.hidden && a.app === b.app && a.chat === b.chat;
  const lines = of.filter((n, i) => !n.hidden || of.findIndex((x) => same(x, n)) === i).slice(0, MOST)
    .map((n) => (n.hidden ? { many: of.filter((x) => same(x, n)).length, say: `${n.app ? `${n.app}: ` : ''}${secret(n.app, of.filter((x) => same(x, n)).length, n.chat)}` } : { many: 1, say: line(n) }));
  const more = of.length - lines.reduce((sum, l) => sum + l.many, 0);
  const count = of.length === 1 ? `${ask.chats ? 'Un' : 'Una'} ${whatSing}.` : `${of.length} ${whatPlur}.`;
  return [count, ...lines.map((l) => l.say), more > 0 ? `Y ${more} más. Di una app o un nombre para escucharlas.` : ''].filter(Boolean).join(' ');
}

const OFF = 'Permite el acceso a Ultron en la página que abrí y pregúntame de nuevo. Android lo llama acceso a notificaciones. Las leo solo cuando me lo pides y ninguna IA las ve.';
const WAIT = 60_000;
const YES = /^(?:yes|yeah|yep|sure|ok|okay|send|send it|yes send it|go ahead|हाँ|हां|भेजो|haan|sim|s[ií]|claro|vale|env[ií]a(?:lo)?|s[ií] env[ií]alo|adelante)$/;
const NO = /^(?:no|nope|cancel|cancelar|stop|para|detente|don t(?: send(?: it)?)?|do not send(?: it)?|no lo env[ií]es|no enviar|नहीं|नही|nahi|nahin|não)$/;
/** The reply that waits for your yes. */
let waiting: { key: string; to: string; text: string; until: number } | null = null;
export const replyWaits = (): boolean => !!waiting;
/** "Stop" and "cancel" silence Ultron before anything else hears them: they are a no as well. */
export const dropReply = (): void => void (waiting = null);

async function notices(): Promise<Notice[] | string> {
  for (let i = 0; ; i++) {
    const got = await invoke<{ state: string; items: Notice[] }>('plugin:ultronnotice|list');
    if (got.state === 'ready') return got.items;
    if (got.state === 'old') return 'La versión de Android de este teléfono es demasiado antigua para esto.';
    if (got.state === 'off') {
      await invoke('plugin:ultronnotice|allow').catch(() => undefined);
      return OFF;
    }
    // Allowed, and Android is still connecting it.
    if (i >= 5) return 'Android aún no me ha dado tus notificaciones. Inténtalo de nuevo en un momento.';
    await new Promise((r) => setTimeout(r, 500));
  }
}

/** Your yes or no to a reply, or null when none waits. Anything else you say drops it. */
async function decide(said: string): Promise<string | null> {
  const r = waiting;
  waiting = null;
  if (!r) return null;
  const word = plain(said.replace(START, '').replace(END, ''));
  if (NO.test(word)) return 'No enviado.';
  if (!YES.test(word)) return null;
  if (Date.now() > r.until) return 'Eso fue hace un rato, así que no lo envié. Dime la respuesta otra vez.';
  return invoke('plugin:ultronnotice|reply', { key: r.key, text: r.text }).then(
    () => `Enviado a ${r.to}.`,
    () => `No pude enviarlo: el mensaje de ${r.to} ya no está en tus notificaciones.`,
  );
}

/** Does it: what Ultron says, or null when it was about something else. */
export async function noticeCommand(said: string, linked = false): Promise<string | null> {
  const decided = await decide(said);
  if (decided) return decided;
  const ask = noticeAsk(said, linked);
  if (!ask) return null;
  const got = await notices().catch(() => null);
  if (!got || typeof got === 'string') return got;
  if (ask.do === 'read') return readOut(got, ask);
  const from = got.filter((n) => n.canReply && !n.code && !n.hidden && isOf(n, ask.to));
  if (!from.length) return `Solo puedo responder a un mensaje que siga en tus notificaciones, y no veo ninguno de ${ask.to}.${couldBe(got)}`;
  const people = [...new Set(from.map((n) => n.who))];
  if (people.length > 1) return `¿A cuál: ${people.slice(0, 4).join(', o ')}? Repite la respuesta con el nombre completo.`;
  const n = from[0];
  waiting = { key: n.key, to: n.who, text: ask.text, until: Date.now() + WAIT };
  return `Para ${n.who}${n.app ? ` en ${n.app}` : ''}: “${ask.text}” ¿Lo envío?`;
}
