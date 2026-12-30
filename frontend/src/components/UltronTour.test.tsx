import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { VoiceLines } from './UltronTour';

const LINES = ['Ultron, what is the weather?', 'Ultron, open my email.', 'Ultron, set a timer.'];

const show = (props: Partial<Parameters<typeof VoiceLines>[0]> = {}) =>
  renderToStaticMarkup(
    <VoiceLines lines={LINES} loadErr="" clips={[null, null, null]} rec={null} secs={0} onRecord={vi.fn()} {...props} />,
  );

describe('first-run "Your voice" step', () => {
  it('says it is fetching the lines instead of showing three empty boxes', () => {
    const html = show({ lines: [] });

    expect(html).toContain('Cargando las frases para leer');
    expect(html).not.toContain('class="jv-voice"');
    expect(html).not.toContain('<button');
  });

  it('reports why the lines are missing while the server is down', () => {
    const html = show({ lines: [], loadErr: 'error 502' });

    expect(html).toContain('conectar con mi servidor (error 502)');
    expect(html).toContain('Reintentando');
  });

  it('lists every line to read out loud', () => {
    const html = show();

    for (const line of LINES) expect(html).toContain(line);
    expect(html.match(/aria-label="Grabar"/g)).toHaveLength(LINES.length);
  });

  it('marks the next line to record and the finished ones', () => {
    const html = show({ clips: [{ blob: new Blob(), secs: 2 }, null, null], rec: 1 });

    expect(html).toContain('aria-label="Detener grabación"');
    expect(html.match(/aria-label="Grabar"/g)).toHaveLength(1);
  });
});
