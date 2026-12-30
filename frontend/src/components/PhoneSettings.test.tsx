import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('@tauri-apps/api/core', () => ({ Channel: class {}, invoke: async () => ({ state: 'none', done: 0 }) }));
vi.mock('./PhoneVision', () => ({ CAM_CSS: '', openCam: vi.fn() }));
import { loadLink } from '../lib/phone';
import { pageBefore, PhoneSettings, WhatsNew, type SettingsPage } from './PhoneSettings';
import { NOTES } from '../lib/releaseNotes';

type Props = Parameters<typeof PhoneSettings>[0];
const settings: Props['settings'] = {
  accent: 'ultron', ears: 'browser', lang: 'en-IN', engine: 'ultron', browserVoice: '', kokoroVoice: 'bf_emma', rate: 1, model: 'ultron-free',
  replyStyle: 'short', callMe: 'sir', creator: '', autoListen: false, wakeWord: true, sensitivity: 3, pauseMs: 1600, bargeIn: true, look: 'orb', orb: 'neural',
};
const quiet: Props['updates'] = { mine: '1.0.6', update: null, step: 'none', percent: 0, error: '', open: false, close: vi.fn(), go: vi.fn(), show: vi.fn(), check: vi.fn() };
const color = (label: string) => ({ label, c: '#f00' });
const html = (page: SettingsPage, more: Partial<Props> = {}) =>
  renderToStaticMarkup(
    <PhoneSettings page={page} onPage={vi.fn()} settings={settings} update={vi.fn()} onReset={vi.fn()} onLook={vi.fn()}
      accents={{ ultron: color('Ultron red'), neon: color('Neon'), arc: color('Arc'), crimson: color('Crimson'), gold: color('Gold'), emerald: color('Emerald'), violet: color('Violet') }}
      pcVoices={[['bm_george', 'George'], ['bf_emma', 'Emma']]} phoneVoices={[]} link={loadLink()} linked={false} onLink={vi.fn()} onSave={vi.fn()}
      onScan={vi.fn()} onForget={vi.fn()} adhd={null} onAdhd={vi.fn()} supporter={null} onKey={vi.fn()} onSupport={vi.fn()}
      updates={quiet} {...more} />,
  ).replace(/<style>.*?<\/style>/gs, '');

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
});

it('lists every topic with its value now, About and help last', () => {
  const menu = html('menu');
  const names = [...menu.matchAll(/<b>(.*?)<\/b>/g)].map((m) => m[1]);
  expect(names).toEqual(['IA y claves', 'Tu PC', 'Voz e idioma', 'Conversación', 'Aspecto y tema', 'Apoyar a Ultron', 'Acerca de y ayuda']);
  for (const now of ['Agregar una clave gratuita', 'Femenina, English (India)', 'Respuestas cortas, te llama sir', 'Orbe neuronal, Ultron red', 'Versión 1.0.6']) expect(menu).toContain(now);
});

it('marks About and help when a new version is out', () => {
  const update = { version: '1.0.6', url: '', sha256: '', mb: 38, news: [] } as unknown as Props['updates']['update'];
  expect(html('menu', { updates: { ...quiet, update } })).toContain('Versión 1.0.6 lista para ti');
});

it('keeps every setting reachable', () => {
  const linked = { linked: true, adhd: false };
  const on: [SettingsPage, string[], Partial<Props>?][] = [
    ['ai', ['OpenRouter', 'NVIDIA', 'Google', 'Claude', 'OpenAI', 'Gemma en este teléfono', 'Otra IA']],
    ['gemma', ['Descargar (2.5 GB']],
    ['other', ['Clave de API', 'Modelo', 'Dirección de API']],
    ['pc', ['Independiente', 'Vinculado a mi PC']],
    ['pc', ['Tu PC responde con'], linked],
    ['voice', ['Idioma en el que hablas', 'Masculina', 'Femenina', 'Velocidad al hablar', 'Di “Ultron” para iniciar']],
    ['voice', ['Motor de voz', 'Emma'], linked],
    ['talk', ['Respuestas', 'Ultron te llama', 'Quién lo creó']],
    ['talk', ['Modo TDAH'], linked],
    ['look', ['Orbe neuronal', 'Orbe clásico', 'Humanoide', 'aria-label="Violet"']],
    ['support', ['Clave de colaborador', 'Apoyar a Ultron']],
    ['about', ['Buscar actualizaciones', 'Novedades', 'Qué puedes decir', 'Reportar un problema', 'Privacidad', 'Código fuente', 'Créditos', '@mrashwathama en Instagram', 'Proyectos abiertos', 'Restablecer ajustes']],
    ['notes', NOTES.map((n) => `Versión ${n.version}`)],
  ];
  for (const [page, texts, more] of on) for (const t of texts) expect(html(page, more), page).toContain(t);
  expect(html('talk')).not.toContain('TDAH');
});

it('goes back one page at a time', () => {
  expect(pageBefore('notes')).toBe('about');
  expect(pageBefore('gemma')).toBe('ai');
  expect(pageBefore('look')).toBe('menu');
  expect(pageBefore('menu')).toBeNull();
});

it('tells what is new after an update', () => {
  const card = renderToStaticMarkup(<WhatsNew notes={NOTES[0]} onClose={vi.fn()} />);
  expect(card).toContain(`Novedades en ${NOTES[0].version}`);
  for (const [name] of NOTES[0].items) expect(card).toContain(name);
});
