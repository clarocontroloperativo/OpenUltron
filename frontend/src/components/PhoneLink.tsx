import { useEffect, useMemo, useRef, useState } from 'react';
import { ScanLine, X } from 'lucide-react';
import { cloudNames, pcKeys } from '../lib/brain';
import { readQr, setupLink, type PhoneLink } from '../lib/phone';
import { linkCode, parseTailnetAddress, qr, readLinkCode } from '../lib/qr';
import { CAM_CSS, openCam } from './PhoneVision';

/** On the PC: the code the phone scans. Dark on white, with the quiet border readers need.
 * web: the setup link, for the phone's own camera app; else the code the Android app reads. */
export function LinkQr({ address, pairKey, web = false }: { address: string; pairKey: string; web?: boolean }) {
  const path = useMemo(() => {
    try {
      return qr((web ? setupLink : linkCode)(address, pairKey)).flatMap((row, y) => row.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
    } catch {
      return ''; // a very long PC name: type it in instead
    }
  }, [address, pairKey, web]);
  if (!path) return null;
  return (
    <svg viewBox="0 0 45 45" role="img" aria-label="Código QR para vincular tu teléfono" shapeRendering="crispEdges" style={{ width: 220, maxWidth: '100%', borderRadius: 12, background: '#fff' }}>
      <path d={path} fill="#000" />
    </svg>
  );
}

/** Validate a manually typed PC link using the same https + *.ts.net rule as the QR code. */
export function validateManualLink(addressRaw: string, keyRaw: string): { address: string; key: string } | { error: string } {
  const address = parseTailnetAddress(addressRaw);
  if (!address) return { error: 'Usa la dirección https://…ts.net que aparece en tu PC.' };
  const key = keyRaw.trim();
  if (!key) return { error: 'Ingresa la clave de vinculación que aparece en tu PC.' };
  return { address, key };
}

/** In the web app: only the key. The page itself comes from the PC, so it knows the address. */
export function WebLinkSettings({ link, linked, onChange, onSave, onForget }: {
  link: PhoneLink;
  linked: boolean;
  onChange: (l: PhoneLink) => void;
  onSave: (l: PhoneLink) => void;
  onForget: () => void;
}) {
  const [tried, setTried] = useState(false);
  return (
    <form onSubmit={(e) => (e.preventDefault(), setTried(true), onSave({ ...link, key: link.key.trim() }))}>
      <p className="jv-hint" role="status">
        {linked
          ? 'Vinculado. El mismo cerebro, herramientas y chat que en tu PC.'
          : tried && link.key
            ? 'Aún sin vincular. Comprueba que Tailscale esté activo, que Ultron corra en tu PC y que la clave sea la que muestra ahora.'
            : 'En tu PC, abre Ultron, luego Ajustes, Teléfono, Vincular mi teléfono. Pega la clave de vinculación que muestra.'}
      </p>
      <label>
        Clave de vinculación (desde la PC)
        <input type="password" value={link.key} onChange={(e) => (setTried(false), onChange({ ...link, key: e.target.value }))} autoComplete="off" />
      </label>
      <button className="jv-reset jv-go" disabled={!link.key.trim()}>Guardar y conectar</button>
      {link.key && <button type="button" className="jv-reset" onClick={onForget}>Olvidar esta PC</button>}
    </form>
  );
}

/** On the phone: run alone, or linked to the PC. */
export function PhoneLinkSettings(p: {
  link: PhoneLink;
  linked: boolean;
  onChange: (l: PhoneLink) => void;
  onSave: (l: PhoneLink) => void;
  onScan: () => void;
  onForget: () => void;
}) {
  const { link } = p;
  const paired = !!(link.address && link.key);
  const clouds = cloudNames(link);
  const pc = pcKeys();
  const hasPcKeys = (['nvidia', 'openrouter', 'google', 'claude', 'openai'] as const).some((k) => !!pc[k]) || !!pc.other;
  const [linkError, setLinkError] = useState('');
  const field = (k: 'address' | 'key') => ({
    value: link[k],
    onChange: (e: { target: { value: string } }) => {
      setLinkError('');
      p.onChange({ ...link, [k]: e.target.value });
    },
  });
  const saveManual = () => {
    const res = validateManualLink(link.address, link.key);
    if ('error' in res) return setLinkError(res.error);
    setLinkError('');
    p.onSave({ ...link, ...res });
  };
  return (
    <>
      <div className="ph-tabs pl-mode" role="group" aria-label="Cómo funciona Ultron">
        <button aria-pressed={link.standalone} onClick={() => p.onSave({ ...link, standalone: true })}>Independiente</button>
        <button aria-pressed={!link.standalone} onClick={() => p.onSave({ ...link, standalone: false })}>Vinculado a mi PC</button>
      </div>
      {link.standalone ? (
        <p className="jv-hint">Ultron funciona solo en este teléfono.</p>
      ) : (
        <>
          <p className="jv-hint" role="status">
            {p.linked
              ? `Vinculado a ${link.address.replace('https://', '')}. El mismo cerebro, herramientas y chat que en tu PC.`
              : paired
                ? 'Tu PC no responde, así que Ultron corre en este teléfono hasta que vuelva.'
                : 'En tu PC, abre Ultron, luego Ajustes, Teléfono, Vincular mi teléfono. Escanea el código que muestra.'}
          </p>
          <button className="jv-reset jv-go" onClick={p.onScan}>
            <ScanLine size={18} aria-hidden /> {paired ? 'Escanear nuevo código' : 'Escanear código QR'}
          </button>
          <details>
            <summary>Escribirlo manualmente</summary>
            <label>
              Dirección de la PC (Tailscale)
              <input {...field('address')} placeholder="https://mi-pc.tail1234.ts.net" autoCapitalize="none" />
            </label>
            <label>
              Clave de vinculación (desde la PC)
              <input type="password" {...field('key')} />
            </label>
            <button className="jv-reset" onClick={saveManual}>Guardar y conectar</button>
            {linkError && <p className="jv-hint" role="alert">{linkError}</p>}
          </details>
          {paired && <button className="jv-reset" onClick={p.onForget}>Olvidar esta PC y sus claves de IA</button>}
        </>
      )}
      <p className="jv-hint">
        {clouds.length
          ? `Sin la PC: ${clouds.join(', ')}${hasPcKeys ? ' (claves copiadas de tu PC)' : ''}.`
          : 'Sin la PC, Ultron necesita una clave de IA gratuita o Gemma en este teléfono.'}
      </p>
    </>
  );
}

/** Any other AI with an OpenAI-style address. It stays off until you switch it on, because it may cost you. */
export function OtherAi({ link, onChange, onSave }: { link: PhoneLink; onChange: (l: PhoneLink) => void; onSave: (l: PhoneLink) => void }) {
  const [saved, setSaved] = useState(false);
  const field = (k: 'cloudBase' | 'cloudKey' | 'cloudModel') => ({
    value: link[k],
    onChange: (e: { target: { value: string } }) => (setSaved(false), onChange({ ...link, [k]: e.target.value })),
  });
  return (
    <>
      <p className="jv-hint">Para cualquier servicio de IA con dirección estilo OpenAI. Tu clave se queda en este teléfono y solo va a esa dirección.</p>
      <label>
        Clave de API
        <input type="password" {...field('cloudKey')} autoComplete="off" />
      </label>
      <label>
        Modelo
        <input {...field('cloudModel')} autoCapitalize="none" />
      </label>
      <label>
        Dirección de API
        <input {...field('cloudBase')} autoCapitalize="none" />
      </label>
      <button className="jv-reset jv-go" onClick={() => (onSave(link), setSaved(true))}>Guardar</button>
      <p className="jv-hint" role="status">
        {saved ? 'Guardado. ' : ''}Puede tener costo, así que permanece desactivado hasta que lo actives en IA y claves.
      </p>
    </>
  );
}

/** On the phone: point the back camera at the PC's code. Links only after you say yes. */
export function PhoneScan({ onLink, onExit }: { onLink: (l: { address: string; key: string }) => void; onExit: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [found, setFound] = useState<{ address: string; key: string } | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (found) return;
    let dead = false;
    let stream: MediaStream | null = null;
    void (async () => {
      try {
        const s = await openCam('back');
        if (dead) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play();
        while (!dead) {
          const text = await readQr(v);
          if (dead) return;
          if (text) {
            const l = readLinkCode(text);
            if (l) return setFound(l);
            setNote('Ese no es un código de Ultron. En tu PC: Ajustes, Teléfono, Vincular mi teléfono.');
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch (e) {
        if (!dead) setNote((e as Error).name === 'NotAllowedError' ? 'Ultron necesita la cámara. Permítela en Ajustes de Android, Aplicaciones, Ultron, Permisos.' : 'El escáner no inició. Elige “Escribirlo manualmente”.');
      }
    })();
    return () => {
      dead = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [found]);

  return (
    <div className="pv pl-scan" role="dialog" aria-label="Escanea el código en tu PC">
      <video ref={video} className="pv-cam" muted playsInline />
      <div className="pv-frame" aria-hidden><i /><i /><i /><i /></div>
      <header className="pv-top">
        <button className="ph-ico" onClick={onExit} aria-label="Cerrar el escáner"><X size={24} /></button>
        <b>Escanea el código de tu PC</b>
      </header>
      {found ? (
        <section className="pl-ask" role="alertdialog" aria-label="¿Vincular este teléfono?">
          <h3>¿Vincular a esta PC?</h3>
          <p>{found.address.replace('https://', '')}</p>
          <p>Ultron usará el cerebro y herramientas de esta PC, compartirá su chat y copiará sus claves de IA a este teléfono. Di sí solo si es tuya.</p>
          <button className="jv-reset jv-go" onClick={() => onLink(found)}>Sí, vincular</button>
          <button className="jv-reset" onClick={onExit}>No</button>
        </section>
      ) : (
        note && <p className="pv-note" role="status">{note}</p>
      )}
      <style>{CAM_CSS + CSS}</style>
    </div>
  );
}

const CSS = `
.pl-scan{z-index:12}
.pl-scan .pv-top{min-height:56px;font-weight:500;font-size:17px}
.pl-scan .pv-frame{inset:0;margin:auto;width:70vw;height:70vw;max-width:340px;max-height:340px}
.pl-ask{position:absolute;left:14px;right:14px;bottom:max(env(safe-area-inset-bottom),14px);z-index:4;display:flex;flex-direction:column;gap:12px;padding:24px;border-radius:32px;background:#1d0b0b;color:var(--text)}
.pl-ask h3{margin:0;font-size:24px;font-weight:400;letter-spacing:-.02em}
.pl-ask p{margin:0;line-height:1.45;overflow-wrap:anywhere}.pl-ask p+p{color:var(--muted)}
.pl-ask .jv-reset{height:52px;border-radius:26px;border:1px solid var(--edge);background:none;color:var(--text);font:500 16px "Geist Variable",sans-serif}
`;
