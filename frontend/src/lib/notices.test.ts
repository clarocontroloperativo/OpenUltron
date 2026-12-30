import { beforeEach, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ list: { state: 'ready', items: [] as object[] }, sent: [] as object[], calls: [] as string[], gone: false }));
vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (c: string, a?: object) => {
    phone.calls.push(c.split('|')[1]);
    if (c.endsWith('list')) return phone.list;
    if (c.endsWith('reply')) {
      if (phone.gone) throw new Error('gone');
      phone.sent.push(a!);
    }
  },
}));
import { dropReply, noticeAsk, noticeCommand, readOut, replyWaits } from './notices';

const n = (x: object) => ({ key: 'k', app: 'WhatsApp', who: 'Ravi Kumar', text: 'I am outside', code: false, chat: true, canReply: true, ...x });
const MAIL = n({ key: 'm', app: 'Gmail', who: 'City Power', text: 'Your bill is ready https://x.org/b', chat: false, canReply: false });
beforeEach(() => Object.assign(phone, { list: { state: 'ready', items: [n({}), MAIL] }, sent: [], calls: [], gone: false }));

it.each([
  ['Read my notifications.', { do: 'read', chats: false, from: '' }],
  ['Hey Ultron, can you read out my new messages please?', { do: 'read', chats: true, from: '' }],
  ['Any messages from Ravi?', { do: 'read', chats: true, from: 'Ravi' }],
  ['do I have any new notifications', { do: 'read', chats: false, from: '' }],
  ['read my WhatsApp messages', { do: 'read', chats: true, from: 'WhatsApp' }],
  ['check my text messages', { do: 'read', chats: true, from: '' }],
  ['read the notifications from Gmail', { do: 'read', chats: false, from: 'Gmail' }],
  ['Did Ravi text me?', { do: 'read', chats: true, from: 'Ravi' }],
  ['What did I miss?', { do: 'read', chats: false, from: '' }],
  ["Reply to Ravi that I'm on my way", { do: 'reply', to: 'Ravi', text: "I'm on my way" }],
  ['Ultron, reply to Ravi: can you call me please?', { do: 'reply', to: 'Ravi', text: 'can you call me please?' }],
  ['reply to Ravi Kumar: see you at 8', { do: 'reply', to: 'Ravi Kumar', text: 'see you at 8' }],
  ['lee mis notificaciones', { do: 'read', chats: false, from: '' }],
  ['responde a Ravi que ya voy saliendo', { do: 'reply', to: 'Ravi', text: 'ya voy saliendo' }],
])('understands: %s', (said, want) => expect(noticeAsk(said)).toEqual(want));

it.each(['read the text', 'open notification settings', 'send a message to Ravi', 'what is a notification', 'write a message', 'did you write this', 'read my mind', 'yes'])('leaves alone: %s', (said) => expect(noticeAsk(said)).toBeNull());

it('leaves it to a linked PC, unless you say on my phone', () => {
  expect(noticeAsk('read my messages', true)).toBeNull();
  expect(noticeAsk('read my messages on my phone', true)).toEqual({ do: 'read', chats: true, from: '' });
  expect(noticeAsk('lee mis mensajes en mi teléfono', true)).toEqual({ do: 'read', chats: true, from: '' });
});

it('reads them out, the newest first', () => {
  expect(readOut([n({}), MAIL], { chats: false, from: '' })).toBe('2 notificaciones. WhatsApp: Ravi Kumar dice: I am outside. Gmail: City Power, Your bill is ready un enlace.');
  expect(readOut([n({}), MAIL], { chats: true, from: '' })).toBe('Un mensaje. WhatsApp: Ravi Kumar dice: I am outside.');
  expect(readOut([n({ who: 'Travis' })], { chats: true, from: 'ravi' })).toBe('No hay mensajes nuevos de ravi.');
  expect(readOut([n({ app: 'Messages', who: 'VM-BANK', text: '', code: true })], { chats: false, from: '' })).toBe('Una notificación. Messages: un código. No los leo en voz alta.');
  expect(readOut(Array.from({ length: 7 }, () => MAIL), { chats: false, from: '' })).toMatch(/^7 notificaciones\..* Y 2 más\./);
  expect(readOut([n({ text: 'word '.repeat(100) })], { chats: false, from: '' }).length).toBeLessThan(260);
});

it('says it when Android hides a message, never the placeholder', () => {
  const secret = n({ app: 'Messages', who: '', text: '', hidden: true, canReply: false });
  const all = { chats: false, from: '' };
  expect(readOut([secret], all)).toBe('Una notificación. Messages: Android me oculta este mensaje. Abre Messages para leerlo.');
  expect(readOut([secret, n({}), secret], all)).toBe('3 notificaciones. Messages: Android me oculta 2 mensajes. Abre Messages para leerlos. WhatsApp: Ravi Kumar dice: I am outside.');
  expect(readOut([secret], { chats: true, from: 'Meera' })).toBe('No hay mensajes nuevos de Meera. Pero Android me oculta un mensaje en Messages y quién lo envió. Abre Messages para verlo.');
  expect(readOut([secret], { chats: true, from: 'messages' })).toContain('Abre Messages para leerlo.');
});

it('does not reply to a hidden message', async () => {
  phone.list.items = [n({ app: 'Messages', who: '', text: '', hidden: true, canReply: true })];
  expect(await noticeCommand('reply to Ravi: hello')).toContain('no veo ninguno de Ravi. Pero Android me oculta un mensaje en Messages');
  expect(await noticeCommand('reply to Messages: hello')).toContain('no veo ninguno de Messages');
  expect(phone.sent).toEqual([]);
});

it('opens Android’s page when it is not allowed yet', async () => {
  phone.list = { state: 'off', items: [] };
  expect(await noticeCommand('read my notifications')).toContain('Permite el acceso a Ultron');
  expect(phone.calls).toEqual(['list', 'allow']);
});

it('replies only after a yes', async () => {
  expect(await noticeCommand("reply to Ravi that I'm on my way")).toBe('Para Ravi Kumar en WhatsApp: “I\'m on my way” ¿Lo envío?');
  expect([phone.sent, replyWaits()]).toEqual([[], true]);
  expect(await noticeCommand('Yes, send it.')).toBe('Enviado a Ravi Kumar.');
  expect([phone.sent, replyWaits()]).toEqual([[{ key: 'k', text: "I'm on my way" }], false]);
  expect(await noticeCommand('yes')).toBeNull(); // once
  await noticeCommand('reply to Ravi: ठीक है');
  expect(await noticeCommand('हाँ')).toBe('Enviado a Ravi Kumar.');
  await noticeCommand('responde a Ravi que ya llego');
  expect(await noticeCommand('sí, envíalo')).toBe('Enviado a Ravi Kumar.');
});

it('does not send on a no, on something else, or much later', async () => {
  for (const [said, answer] of [['No', 'No enviado.'], ['Don’t send', 'No enviado.'], ['No lo envíes', 'No enviado.'], ['volume 40', null]] as const) {
    await noticeCommand('reply to Ravi: hello');
    expect(await noticeCommand(said)).toBe(answer);
    expect(await noticeCommand('yes')).toBeNull();
  }
  await noticeCommand('reply to Ravi: hello');
  dropReply(); // "stop", while listening
  expect(await noticeCommand('yes')).toBeNull();
  await noticeCommand('reply to Ravi: hello');
  vi.useFakeTimers({ now: Date.now() + 61_000 });
  expect(await noticeCommand('yes')).toContain('hace un rato');
  vi.useRealTimers();
  expect(phone.sent).toEqual([]);
});

it('says so when it can’t', async () => {
  expect(await noticeCommand('reply to City Power: thanks')).toContain('no veo ninguno de City Power');
  phone.list.items = [n({}), n({ key: 'j', who: 'Ravi Shah' })];
  expect(await noticeCommand('reply to Ravi: hello')).toBe('¿A cuál: Ravi Kumar, o Ravi Shah? Repite la respuesta con el nombre completo.');
  phone.list.items = [n({})];
  phone.gone = true;
  await noticeCommand('reply to Ravi: hello');
  expect(await noticeCommand('send it')).toContain('No pude enviarlo');
});
