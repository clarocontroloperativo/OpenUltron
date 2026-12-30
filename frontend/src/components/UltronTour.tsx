import { useEffect, useRef, useState } from 'react';
import { Check, Mic, Square } from 'lucide-react';
import { authHeaders } from '../lib/api';

/** First-run tour of the Ultron window; step VOICE records the owner's voiceprint. */
export const VOICE = 4;
const MAX_MS = 10000;

type Clip = { blob: Blob; secs: number };
type Voice = { lines: string[]; enrolled: boolean } | null;

// What Ultron can do, grouped, with something to say for each (matches its tools).
const SKILLS: Array<[string, string, string]> = [
  ['Día a día', 'Clima, búsqueda web, noticias, recordatorios, tu Google Calendar y resumen matutino', '“Ultron, recuérdame a las 6 llamar a mamá”'],
  ['Correo', 'Lee tus correos sin leer de Gmail y redacta respuestas; nada se envía hasta que digas sí', '“Ultron, ¿tengo correos nuevos?”'],
  ['Tu PC', 'Abre y cierra apps y sitios, busca y mueve archivos, música y volumen, brillo, bloqueo, suspensión, apps de inicio y limpieza de temporales', '“Ultron, abre Spotify y sube el volumen”'],
  ['Pantalla y navegador', 'Lee lo que hay en tu pantalla y maneja el navegador (abrir, hacer clic, escribir, leer páginas)', '“Ultron, ¿qué hay en mi pantalla?”'],
  ['Sistema', 'CPU, memoria, gráficos y uso de apps en vivo; diagnóstico completo del sistema', '“Ultron, diagnóstico del sistema”'],
  ['Memoria', 'Recuerda datos que le indiques, los consulta o los olvida cuando quieras', '“Ultron, recuerda que vivo en Lima”'],
  ['Autodiagnóstico', 'Ejecuta sus propias pruebas, revisa la salud de tu PC y se reinicia solo', '“Ultron, reiníciate”'],
  ['Seguridad', 'Reconocimiento de bug bounty en programas autorizados, con hallazgos e informe', '“Ultron, inicia un bug bounty en example.com”'],
  ['Tu voz', 'Responde solo a tu voz una vez aprendida. Puedes restablecerla en Ajustes', '“Ultron, aprende mi voz” · “olvida mi voz”'],
];

/** Asks the server for the voice state until it answers: the window can open before the
 *  server does (#219). Each failure is reported. Returns a function that stops asking. */
export function loadVoice(onOk: (v: NonNullable<Voice>) => void, onErr: (why: string) => void, retryMs = 2000) {
  let timer = 0;
  let gone = false;
  const load = () =>
    fetch('/v1/ultron/voice', { headers: authHeaders() })
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || `error ${r.status}`);
        return r.json();
      })
      .then((v) => !gone && onOk(v))
      .catch((e) => {
        if (gone) return;
        onErr((e as Error).message);
        timer = window.setTimeout(load, retryMs);
      });
  void load();
  return () => {
    gone = true;
    clearTimeout(timer);
  };
}

export function UltronTour({ start, onClose }: { start: number; onClose: () => void }) {
  const [step, setStep] = useState(start);
  const [voice, setVoice] = useState<Voice>(null);
  const [voiceErr, setVoiceErr] = useState('');
  useEffect(() => loadVoice((v) => (setVoice(v), setVoiceErr('')), setVoiceErr), []);
  const steps = ['Bienvenida', 'Cómo hablar', 'Qué puedo hacer', 'Tu pantalla', 'Tu voz', 'Listo'];
  const last = step === steps.length - 1;
  // Skipping or finishing without a voiceprint still asks for one (it's what keeps
  // Ultron from obeying its own voice, videos and other people). "Later" on that step closes.
  const close = () => (voice && !voice.enrolled && step !== VOICE ? setStep(VOICE) : onClose());
  return (
    <div className="jv-scrim jv-tour-scrim">
      <section className="jv-panel jv-tour" role="dialog" aria-modal="true" aria-label={`Configuración: ${steps[step]}`}>
        <div className="jv-tour-dots" aria-hidden>
          {steps.map((s, i) => <span key={s} className={i === step ? 'on' : i < step ? 'done' : ''} />)}
        </div>
        <small className="jv-tour-count">Paso {step + 1} de {steps.length} · {steps[step]}</small>
        {step === 0 && (
          <>
            <h2>Soy Ultron</h2>
            <p>Tu asistente en esta PC. Respondo preguntas, controlo tu equipo, leo tu correo, creo recordatorios y superviso tu sistema, todo por voz.</p>
            <p>Esta configuración rápida te muestra lo esencial y aprende tu voz para obedecerte solo a ti. Toma alrededor de un minuto.</p>
          </>
        )}
        {step === 1 && (
          <>
            <h2>Cómo hablarme</h2>
            <ul>
              <li>Empieza con <b>“Ultron”</b> y pide lo que necesites. Durante unos segundos después de responder, puedes seguir hablando.</li>
              <li>Presiona <kbd>Espacio</kbd>, haz clic en el orbe o activa <b>Manos libres</b> para hablar sin presionar botones.</li>
              <li>Habla por encima o di <b>“para”</b> para interrumpirme.</li>
              <li>¿Prefieres escribir? Usa la barra inferior.</li>
              <li>Cualquier acción que envíe, borre, pague o publique esperará tu <b>“sí”</b>.</li>
            </ul>
          </>
        )}
        {step === 2 && (
          <>
            <h2>Qué puedo hacer</h2>
            <dl className="jv-skills">
              {SKILLS.map(([name, what, ex]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{what}<small>{ex}</small></dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {step === 3 && (
          <>
            <h2>Tu pantalla</h2>
            <ul>
              <li><b>Izquierda:</b> la transcripción de nuestra conversación.</li>
              <li><b>Derecha:</b> Sistema (CPU, memoria, gráficos, velocidad del cerebro), Ahora (lo que estoy haciendo) y Autoprueba.</li>
              <li>Haz clic en el título de una tarjeta para plegarla.</li>
              <li><b>Arriba a la derecha:</b> registro de actividad y Ajustes (donde puedes restablecer tu voz y repetir este recorrido).</li>
            </ul>
          </>
        )}
        {step === VOICE && <VoiceSetup voice={voice} setVoice={setVoice} loadErr={voiceErr} />}
        {last && (
          <>
            <h2>Todo listo</h2>
            <p>Prueba decir:</p>
            <ul>
              <li>“Ultron, ¿cómo está el clima hoy?”</li>
              <li>“Ultron, diagnóstico del sistema.”</li>
              <li>“Ultron, recuérdame en diez minutos estirarme.”</li>
            </ul>
            <p>Presiona <kbd>Espacio</kbd> o activa <b>Manos libres</b> debajo del orbe para empezar a escuchar.</p>
          </>
        )}
        <footer className="jv-tour-foot">
          {!last && <button className="jv-reset" onClick={step === VOICE ? onClose : close}>{step === VOICE ? 'Más tarde' : 'Omitir'}</button>}
          <span />
          {step > 0 && <button className="jv-reset" onClick={() => setStep(step - 1)}>Atrás</button>}
          <button className="jv-reset jv-go" onClick={() => (last ? close() : setStep(step + 1))} autoFocus>
            {last ? 'Finalizar' : 'Siguiente'}
          </button>
        </footer>
      </section>
    </div>
  );
}

/** The read-aloud lines and a record button each. While the server has not answered
 *  yet, say so: three bare "…" boxes read as broken setup (issue #219). */
export function VoiceLines({
  lines, loadErr, clips, rec, secs, onRecord,
}: {
  lines: string[]; loadErr: string; clips: (Clip | null)[]; rec: number | null;
  secs: number; onRecord: (i: number) => void;
}) {
  if (!lines.length) {
    return (
      <p className="jv-voice-wait" role="status">
        {loadErr
          ? `Aún no puedo conectar con mi servidor (${loadErr}), así que todavía no están las frases. Reintentando cada 2 segundos.`
          : 'Cargando las frases para leer…'}
      </p>
    );
  }
  const next = clips.findIndex((c) => !c);
  return (
    <ol className="jv-voice">
      {lines.map((line, i) => (
        <li key={i} className={rec === i ? 'rec' : clips[i] ? 'ok' : i === next ? 'next' : ''}>
          <span className="jv-voice-line">“{line}”</span>
          <button
            className="jv-icon"
            onClick={() => onRecord(i)}
            disabled={rec !== null && rec !== i}
            aria-label={rec === i ? 'Detener grabación' : clips[i] ? 'Grabar de nuevo' : 'Grabar'}
          >
            {rec === i ? <Square size={16} /> : clips[i] ? <Check size={16} /> : <Mic size={16} />}
          </button>
          {rec === i && <small className="jv-voice-rec">● Grabando {secs.toFixed(1)} s · clic para detener</small>}
        </li>
      ))}
    </ol>
  );
}

function VoiceSetup({ voice, setVoice, loadErr }: { voice: Voice; setVoice: (v: Voice) => void; loadErr: string }) {
  const lines = voice?.lines ?? [];
  const enrolled = !!voice?.enrolled;
  const setEnrolled = (e: boolean) => setVoice({ lines, enrolled: e });
  const [clips, setClips] = useState<(Clip | null)[]>([null, null, null]);
  const [rec, setRec] = useState<number | null>(null); // line being recorded
  const [secs, setSecs] = useState(0);
  const [status, setStatus] = useState('');
  const recRef = useRef<{ r: MediaRecorder; stream: MediaStream; t0: number; timer: number } | null>(null);

  useEffect(() => () => recRef.current?.stream.getTracks().forEach((t) => t.stop()), []);

  const stop = () => recRef.current?.r.state === 'recording' && recRef.current.r.stop();

  const record = async (i: number) => {
    if (rec !== null) return stop();
    setStatus('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const r = new MediaRecorder(stream);
      const parts: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      const t0 = performance.now();
      r.onstop = () => {
        clearInterval(recRef.current?.timer);
        stream.getTracks().forEach((t) => t.stop());
        const s = (performance.now() - t0) / 1000;
        recRef.current = null;
        setRec(null);
        if (s < 1.5) return setStatus('Fue demasiado corto. Pulsa grabar, lee la frase completa y luego detén.');
        setClips((c) => c.map((x, j) => (j === i ? { blob: new Blob(parts, { type: r.mimeType }), secs: s } : x)));
      };
      r.start();
      const timer = window.setInterval(() => {
        const ms = performance.now() - t0;
        setSecs(ms / 1000);
        if (ms > MAX_MS) r.stop();
      }, 100);
      recRef.current = { r, stream, t0, timer };
      setSecs(0);
      setRec(i);
    } catch (e) {
      setStatus(`Micrófono no disponible: ${(e as Error).message}`);
    }
  };

  const save = async () => {
    const form = new FormData();
    clips.forEach((c, i) => c && form.append(`clip${i}`, c.blob, `clip${i}.webm`));
    setStatus('Aprendiendo tu voz…');
    try {
      const r = await fetch('/v1/ultron/voice', { method: 'POST', headers: authHeaders(), body: form });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.detail || `error ${r.status}`);
      setEnrolled(true);
      setClips([null, null, null]);
      setStatus('Listo. Desde ahora solo recibiré órdenes de tu voz.');
    } catch (e) {
      setStatus(`No se pudo guardar: ${(e as Error).message}`);
    }
  };

  const forget = async () => {
    await fetch('/v1/ultron/voice', { method: 'DELETE', headers: authHeaders() }).catch(() => undefined);
    setEnrolled(false);
    setStatus('Voz borrada. Responderé a cualquier voz hasta que vuelvas a grabarla.');
  };

  const next = clips.findIndex((c) => !c);
  return (
    <>
      <h2>Tu voz</h2>
      <p>
        {enrolled
          ? 'Ya conozco tu voz. Graba de nuevo para reemplazarla.'
          : 'Lee cada frase en voz alta con tu tono normal. Las uso para distinguirte de mi propia voz, videos y otras personas.'}
      </p>
      <VoiceLines
        lines={lines}
        loadErr={loadErr}
        clips={clips}
        rec={rec}
        secs={secs}
        onRecord={(i) => void record(i)}
      />
      <div className="jv-voice-actions">
        <button
          className="jv-reset jv-go"
          onClick={() => void save()}
          disabled={!lines.length || next !== -1 || rec !== null}
        >
          Guardar como mi voz
        </button>
        {enrolled && <button className="jv-reset" onClick={() => void forget()}>Restablecer mi voz</button>}
      </div>
      <p className="jv-voice-status" role="status">
        {status}
      </p>
    </>
  );
}
