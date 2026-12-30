/**
 * The morning brief on the phone, without the PC and without an AI: the day, the weather, three
 * headlines, and the battery when it is low. Each part that can't be had is left out and named.
 */
import { invoke } from '@tauri-apps/api/core';
import { forecast, lookup, readNews, SKY } from './skills';

const LOW = 30; // percent of battery worth mentioning before you leave
const WET = 50; // percent chance of rain worth an umbrella

async function sky(city: string, signal: AbortSignal): Promise<string> {
  const found = await forecast(city, signal);
  if (found === '') return 'Para el clima, di “resumen de la mañana para” y tu ciudad una vez.';
  if (!found) return `No encontré ningún lugar llamado ${city || 'ese'}.`;
  const { at, c, d } = found, n = Math.round, rain = d.precipitation_probability_max[0];
  return (
    `En ${at.name} hace ${n(c.temperature_2m)} grados y está ${SKY[c.weather_code] ?? 'variable'}. ` +
    `Hoy: ${SKY[d.weather_code[0]] ?? 'variable'}, de ${n(d.temperature_2m_min[0])} a ${n(d.temperature_2m_max[0])} grados` +
    (rain >= WET ? `, con ${rain} por ciento de probabilidad de lluvia, lleva paraguas.` : '.')
  );
}

async function headlines(): Promise<string> {
  // "Title - Paper (28 Dec 2026)": only the title is worth hearing.
  const titles = readNews(await lookup('news', '')).slice(0, 3).map((x) => x.replace(/ \(\d+ \w+ \d+\)$/, '').replace(/ - (?!.* - ).*$/, '').trim());
  if (!titles.length) throw new Error('no news');
  return `En las noticias: ${titles.map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join(' ')}`;
}

async function battery(): Promise<string> {
  const said = (await invoke<{ said?: string }>('plugin:ultroncommand|run', { action: 'battery' })).said ?? '';
  return Number(said.match(/(\d+) (?:percent|por ciento|%)/i)?.[1] ?? 100) < LOW && !/charging|cargando/i.test(said) ? said : '';
}

/** What Ultron says. *city* is remembered for the next time; empty means the last one. Never throws. */
export async function brief(city: string): Promise<string> {
  const now = new Date(), h = now.getHours(), soon = AbortSignal.timeout(12_000);
  const late = new Promise<never>((_, no) => soon.addEventListener('abort', () => no(new Error('too slow'))));
  const got = async (part: Promise<string>) => Promise.race([part, late]).catch(() => null);
  const [weather, news, power] = await Promise.all([got(sky(city, soon)), got(headlines()), got(battery())]);
  const missing = [weather === null && 'el clima', news === null && 'las noticias'].filter(Boolean);
  return [
    `${h >= 4 && h < 12 ? 'Buenos días' : h >= 12 && h < 17 ? 'Buenas tardes' : 'Buenas noches'}.`,
    `Hoy es ${now.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}.`,
    weather,
    news,
    power,
    missing.length === 2 ? 'No pude conectarme a internet para consultar el clima y las noticias.' : missing.length ? `No pude consultar ${missing[0]}.` : '',
  ].filter(Boolean).join(' ');
}
