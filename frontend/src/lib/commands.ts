/**
 * Instant phone commands, understood here without an AI: they work at once, offline and with no key.
 * Each pattern must cover the whole sentence; anything longer goes to the AI or to Pilot.
 * Adapted from Vikas Kashyap's Ultron phone app (mobile/src/phone/commands.ts). CommandPlugin.kt does them.
 */
import { invoke } from '@tauri-apps/api/core';
import { brief } from './brief';

export type Command = { action: string; text?: string; number?: number; hour?: number; minute?: number };

/** "7", "7:30 am", "19:05", "noon": the next time the clock shows that. */
export function nextClock(text: string, now: Date, morning = false): Date | null {
  const t = text.trim().toLowerCase().replace(/(\d)\.(\d)/g, '$1:$2').replace(/\./g, '').replace(/\s*o'?clock/, '');
  let h: number, mi = 0, half = '';
  if (t === 'noon' || t === 'mediodía' || t === 'mediodia') h = 12;
  else if (t === 'midnight' || t === 'medianoche') h = 0;
  else {
    const m = t.match(/^(\d{1,2})(?:[: ](\d{2}))?\s*(am|pm)?$/);
    if (!m) return null;
    h = Number(m[1]);
    mi = Number(m[2] ?? 0);
    half = m[3] ?? '';
    if (h > 23 || mi > 59 || (half && (h < 1 || h > 12))) return null;
    if (half) h = (h % 12) + (half === 'pm' ? 12 : 0);
  }
  // A bare "7" may mean the evening, whichever comes first; "wake me at 7" never does.
  const vague = !half && h >= 1 && h <= 12 && t !== 'noon' && t !== 'mediodía' && t !== 'mediodia' && !morning;
  // Step by calendar day, never by 24 real hours: across a clock change that moves the time by an hour.
  // Each candidate is built fresh from h:mi, so a skipped spring-forward hour does not drift.
  for (let day = 0; day < 3; day++)
    for (const hh of vague ? [h, h + 12] : [h]) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, hh, mi, 0, 0);
      if (at > now) return at;
    }
  return null;
}

const UNIT: Record<string, number> = { s: 1, m: 60, h: 3600 };
const WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30,
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cinco: 5, diez: 10, quince: 15, veinte: 20, treinta: 30,
};
const SPAN = String.raw`(\d{1,4}|an?|one|two|three|five|ten|fifteen|twenty|thirty|un[oa]?|dos|tres|cinco|diez|quince|veinte|treinta)\s*-?\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|segundos?|segs?|minutos?|horas?)`;
const seconds = (n: string, unit: string) => (WORDS[n.toLowerCase()] ?? Number(n)) * UNIT[unit[0].toLowerCase()];
const CLOCK = String.raw`([\d:. ]+(?:[ap]\.?m\.?)?|noon|midnight|mediod[ií]a|medianoche)`;
const NAME = String.raw`([\p{L}\p{M}\p{N} .'&+-]{1,40}?)(?: (?:app|aplicaci[oó]n))?`;
const PIECE = String.raw`(?:(?:the|this|my|la|el|esta|este|mi) )?(?:song|track|music|video|playback|audio|canci[oó]n|pista|m[uú]sica|v[ií]deo)`;

const alarm = (at: Date | null, text = ''): Command | null =>
  at && { action: 'alarm', hour: at.getHours(), minute: at.getMinutes(), text: text.trim() };
// A reminder is an alarm or timer with your words on it: the clock app rings on time, also after a restart.
// ponytail: so it reaches 24 hours ahead; later days need the calendar.
const DAY = 24 * 3600_000;
const remindIn = (what: string, s: number): Command => (s >= 1 && s * 1000 <= DAY ? { action: 'remindin', number: s, text: what.trim() } : { action: 'toofar' });
function remindAt(what: string, clock: string, tomorrow: boolean, now: Date): Command | null {
  // "tomorrow at 9" is its morning; read it from midnight.
  const from = tomorrow ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, -1) : now;
  const at = nextClock(clock, from, tomorrow);
  if (!at) return null;
  return at.getTime() - now.getTime() > DAY ? { action: 'toofar' } : { action: 'remindat', hour: at.getHours(), minute: at.getMinutes(), text: what.trim() };
}
const torch = (how: string): Command => ({ action: 'torch', number: /on|enable|enciende|encender|prende|prender|activa/i.test(how) ? 1 : 0 });
const LIGHT = String.raw`(?:the |my |la |mi )?(?:flash ?light|torch(?: ?light)?|linterna)`;

/** Android settings pages, by what people call them. CommandPlugin.kt has the same names. */
const PAGES: Record<string, string> = {
  '': 'main', phone: 'main', wifi: 'wifi', 'wi-fi': 'wifi', bluetooth: 'bluetooth', display: 'display', screen: 'display', pantalla: 'display', sound: 'sound', sonido: 'sound',
  volume: 'sound', volumen: 'sound', battery: 'battery', 'batería': 'battery', bateria: 'battery', storage: 'storage', almacenamiento: 'storage', apps: 'apps', app: 'apps', aplicaciones: 'apps',
  location: 'location', 'ubicación': 'location', ubicacion: 'location', notification: 'notifications', notifications: 'notifications', notificaciones: 'notifications',
};

type Rule = [string, (m: RegExpMatchArray, now: Date) => Command | null];
const RULES: Rule[] = [
  [`(?:pause|stop|halt|pausa|pausar|det[eé]n|detener)(?: playing)? ${PIECE}|pause|stop playing|pausa|pausar`, () => ({ action: 'pause' })],
  [`(?:resume|continue|unpause|reanuda|reanudar|contin[uú]a|reproduce|reproducir)(?: playing)? ${PIECE}|(?:play|pon|reproduce) (?:some |the |my |la |algo de )?(?:music|m[uú]sica)`, () => ({ action: 'play' })],
  ['(?:(?:play|skip to|go to) )?(?:the )?next (?:song|track|video)|skip (?:this |the )?(?:song|track|video)|(?:pon la |pasa a la )?siguiente (?:canci[oó]n|pista|v[ií]deo|video)|salta(?:r)? (?:esta |la )?(?:canci[oó]n|pista|v[ií]deo|video)', () => ({ action: 'next' })],
  ['(?:(?:play|go (?:back )?to) )?(?:the )?(?:previous|last) (?:song|track|video)|(?:pon la |vuelve a la )?(?:canci[oó]n|pista|v[ií]deo|video) anterior|anterior (?:canci[oó]n|pista|v[ií]deo|video)', () => ({ action: 'previous' })],
  ['(?:turn )?(?:the )?volume (up|down)|turn (up|down) (?:the )?volume|(?:make it |play it )?(louder|quieter)|(sube|subir|baja|bajar) (?:el )?volumen', (m) => ({ action: /up|louder|sube|subir/i.test(m[1] ?? m[2] ?? m[3] ?? m[4]) ? 'louder' : 'quieter' })],
  ['(?:(?:set|turn|pon|ajusta) (?:the |my |el |mi )?)?(?:volume|volumen) (?:to |at |a |al |en )?(\\d{1,3})\\s*(?:%|percent|por ciento)?', (m) => (Number(m[1]) <= 100 ? { action: 'volume', number: Number(m[1]) } : null)],
  ['(?:mute|silencia|silenciar)(?: (?:the |el |la )?(?:sound|volume|music|phone|sonido|volumen|m[uú]sica|tel[eé]fono))?', () => ({ action: 'volume', number: 0 })],
  [`(?:turn|switch) (on|off) ${LIGHT}|(enable|disable|enciende|encender|prende|prender|apaga|apagar|activa|desactiva) ${LIGHT}|(?:turn |switch )?${LIGHT} (on|off)`, (m) => torch(m[1] ?? m[2] ?? m[3])],
  [`(?:set|create|make|pon|crea|programa) (?:an |my |una |mi )?alarm[a]? (?:for |at |para las |a las )?${CLOCK}(?: (?:called|named|for|to|llamada|para) (.{1,60}))?`, (m, now) => alarm(nextClock(m[1], now), m[2])],
  [`(?:wake me(?: up)? at|despi[eé]rtame a las) ${CLOCK}`, (m, now) => alarm(nextClock(m[1], now, true), 'Despertar')],
  [
    `(?:(?:set|start|pon|inicia) (?:a |an |un )?)?(?:(?:timer|temporizador) (?:for |of |de |por )?${SPAN}|${SPAN} (?:timer|temporizador))`,
    (m) => {
      const s = seconds(m[1] ?? m[3], m[2] ?? m[4]);
      return s >= 1 && s <= 86400 ? { action: 'timer', number: s } : null;
    },
  ],
  [`(?:remind me|recu[eé]rdame) (?:in|after|en|dentro de) ${SPAN} (?:to |about |that |de |que )?(.{2,100})`, (m) => remindIn(m[3], seconds(m[1], m[2]))],
  [`(?:remind me|recu[eé]rdame) (?:to |about |that |de |que )?(.{2,100}?) (?:in|after|en|dentro de) ${SPAN}`, (m) => remindIn(m[1], seconds(m[2], m[3]))],
  [`(?:remind me|recu[eé]rdame) (tomorrow |ma[nñ]ana )?(?:at|a las) ${CLOCK}( tomorrow| ma[nñ]ana)? (?:to |about |that |de |que )?(.{2,100})`, (m, now) => remindAt(m[4], m[2], !!(m[1] || m[3]), now)],
  [`(?:remind me|recu[eé]rdame) (tomorrow |ma[nñ]ana )?(?:to |about |that |de |que )?(.{2,100}?)( tomorrow| ma[nñ]ana)? (?:at|a las) ${CLOCK}( tomorrow| ma[nñ]ana)?`, (m, now) => remindAt(m[2], m[4], !!(m[1] || m[3] || m[5]), now)],
  ["what(?:'?s| is) (?:my |the )?battery(?: level| status| percentage)?|how much battery (?:do i have|is left)(?: left)?|(?:my )?battery (?:level|status|percentage)|(?:cu[aá]nta bater[ií]a (?:tengo|queda)|(?:cu[aá]l es el )?(?:nivel|porcentaje) de bater[ií]a|mi bater[ií]a)", () => ({ action: 'battery' })],
  ['(?:open|show|go to|abre|muestra|ve a) (?:the |my |los |la )?(?:(?:ajustes|configuraci[oó]n) (?:de )?([\\p{L}-]+)|(?:([\\p{L}-]+) )?(?:settings|ajustes|configuraci[oó]n))', (m) => {
    const page = PAGES[(m[1] ?? m[2] ?? '').toLowerCase()];
    return page ? { action: 'settings', text: page } : null;
  }],
  // "for Pune" is a city; "in Hindi" and "in two sentences" say how, and that is for the AI.
  [`(?:(?:give|read|tell) me |what(?:'?s| is) |start |read |dame |lee |dime )?(?:(?:my|the|a|today'?s|mi|el) )?(?:(?:morning|daily) brief(?:ing)?|resumen (?:de la ma[nñ]ana|matutino|diario))(?: (?:for|in|de|para|en) (?!(?:english|hindi|hinglish|spanish|espa[nñ]ol|portuguese|german|french|russian|korean|chinese)$)(?!.*\\b(?:sentences?|words?|minutes?|seconds?|short|detail|my|me|the|today|tomorrow|frases?|palabras?|minutos?|segundos?|corto|detalle|hoy|ma[nñ]ana)\\b)([\\p{L}\\p{M} .'-]{2,50}))?|brief me`, (m) => ({ action: 'brief', text: (m[1] ?? '').trim() })],
  // A number only: names need the contacts permission, which comes later.
  ['(?:call|dial|phone|llama|llamar|marca|marcar)(?: al?)? (\\+?[\\d ()-]{3,20})', (m) => ({ action: 'call', text: m[1].replace(/[^\d+]/g, '') })],
  ['(?:play|reproduce) (?!(?:me |a |an |the |some |any |my |un |una |el |la |algo de )*(?:games?|quiz|chess|cards|trivia|music|songs?|videos?|something|anything|along|with|it|that|this|them|one|store|juegos?|m[uú]sica|canci[oó]n|algo)$)(?!.*\\b(?:game|quiz|chess|with me|and then|juego|ajedrez|conmigo|y luego)\\b)(.{2,80})', (m) => {
    const what = m[1].replace(/^(?:me )?(?:(?:a|the|this|some|la|el|esta) )?(?:(?:song|track|video|canci[oó]n|pista|v[ií]deo)s? (?:called|named|of|by|llamada|de) )?/i, '').trim();
    const on = what.match(/^(.{2,}) (?:on|in|with|en|con) (youtube|spotify)$/i);
    return what.split(/\s+/).length > 10 ? null : { action: 'playthis', text: on ? on[1] : what };
  }],
  // Last, and only when the phone really has such an app: "open the door" goes to the AI.
  [`(?:open|launch|start|abre|abrir|ejecuta|inicia) (?:the |my |el |la |mi )?${NAME}`, (m) => ({ action: 'open', text: m[1].trim() })],
];

// Not \W: that also strips Hindi letters and vowel signs.
const FILLER = /^[^\p{L}\p{M}\p{N}+]*((hey|ok|okay|oye|hola)\s+)?(ultr[oó]n[\s,.!]+)?((please|can you|could you|por favor|puedes|podr[ií]as)\s+)*|([\s,]+(please|por favor|ultr[oó]n|sir|se[nñ]or))*[^\p{L}\p{M}\p{N}%]*$/giu;
const ON_PHONE = /\s+(on|in|en) (my |the |this |mi |el |este )?(phone|mobile|tel[eé]fono|celular|m[oó]vil)$/i;

/** The command *said* is, or null when it is for the AI. *linked*: the PC does these, unless you say "on my phone". */
export function parseCommand(said: string, linked = false, now = new Date()): Command | null {
  const words = said.trim().replace(FILLER, '');
  if (linked && !ON_PHONE.test(words)) return null;
  const text = words.replace(ON_PHONE, '').trim();
  for (const [pattern, act] of RULES) {
    const m = text.match(new RegExp(`^(?:${pattern})$`, 'iu'));
    const command = m && act(m, now);
    if (command) return command;
  }
  return null;
}

/** Does it. What Ultron says, or null when the phone can't (no such app): then the AI gets the sentence. */
export const runCommand = (c: Command): Promise<string | null> =>
  c.action === 'brief' ? brief(c.text ?? '') :
  c.action === 'toofar' ? Promise.resolve('Por ahora solo puedo programar recordatorios con hasta 24 horas de anticipación.') :
  invoke<{ said?: string }>('plugin:ultroncommand|run', c).then((r) => r.said || null, () => null);
