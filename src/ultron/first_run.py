"""First-time setup for the Ultron desktop app, asked in the console.

Asks which AI Ultron should think with, its key, which Ollama and local models to
use (an Ollama already running here or on another PC works), and the optional
extras, then writes ~/.openjarvis/cloud-keys.env. Every question can be left
empty, and the whole setup can be skipped: the file is then written with empty
values, ready to fill in by hand. `Start Ultron.cmd --setup` asks again, keeping
what is already there as the defaults.

Keys are typed hidden, only ever shown masked, and never logged.
"""

from __future__ import annotations

import getpass
import json
import os
import re
import shutil
import sys
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

import httpx

from ultron.core.paths import get_config_dir

Ask = Callable[[str], str]
Say = Callable[[str], None]

DEFAULT_LOCAL_MODEL = "qwen3.5:2b"  # small, runs on CPU, and can read images
DEFAULT_OLLAMA = "http://localhost:11434"
# Ollama's address, the model that answers locally, the model that reads the screen.
LOCAL_KEYS = ("OLLAMA_HOST", "OMNIROUTE_LOCAL_FALLBACK", "ULTRON_VISION_MODEL")
SETUP_HINT = (
    '.\\"Start Ultron.cmd" --setup'  # unquoted, "start" is a command of its own
    if sys.platform == "win32"
    else "uv run python -m ultron.launcher --setup --no-start"  # in Ultron's folder
)


def keys_file() -> Path:
    return get_config_dir() / "cloud-keys.env"


def config_file() -> Path:
    return get_config_dir() / "config.toml"


@dataclass(frozen=True)
class Choice:
    label: str
    provider: str = ""  # ULTRON_PROVIDER; "" = OmniRoute or local only
    url: str = ""  # where to get a key
    check: bool = True  # check_key can tell a bad key from a good one
    omniroute: bool = False


# Base URLs, key names and default models come from the brain (one source of truth).
CHOICES: tuple[Choice, ...] = (
    Choice("NVIDIA Nemotron (gratis, recomendado)", "nvidia", "https://build.nvidia.com"),
    Choice("Modelos gratuitos de OpenRouter", "openrouter", "https://openrouter.ai/keys"),
    Choice("Google Gemini (plan gratuito)", "gemini", "https://aistudio.google.com/apikey"),
    Choice("Z.ai GLM", "glm", "https://z.ai"),
    Choice("OpenAI (de pago)", "openai", "https://platform.openai.com/api-keys"),
    Choice(
        "Anthropic Claude (de pago)",
        "claude",
        "https://console.anthropic.com",
        check=False,  # its /models wants x-api-key, not the Bearer the brain sends
    ),
    Choice("DeepSeek (de pago)", "deepseek", "https://platform.deepseek.com"),
    Choice("Otro servicio compatible con OpenAI (Groq, Mistral, LM Studio...)", "custom"),
    Choice("OmniRoute: enrutador local entre modelos gratuitos", omniroute=True),
    Choice("Solo local: Ollama en esta PC, sin nube"),
)

# What the file holds, in order: (key, question, secret). The provider block is
# filled from the AI choice; the rest are the optional extras.
PROVIDER_KEYS = ("ULTRON_PROVIDER", "ULTRON_API_BASE", "ULTRON_BRAIN_MODEL")
EXTRAS: tuple[tuple[str, str, bool], ...] = (
    ("ULTRON_CREATOR", "Tu nombre (se usa solo en esta PC, nunca se envía fuera)", False),
    ("ULTRON_HOME_CITY", "Tu ciudad, para el clima y el resumen matutino", False),
    ("TELEGRAM_BOT_TOKEN", "Token del bot de Telegram, desde @BotFather", True),
    ("GMAIL_ADDRESS", "Dirección de Gmail, para leer correos y redactar respuestas", False),
    ("GMAIL_APP_PASSWORD", "Contraseña de aplicación de Gmail (no tu clave real)", True),
    ("GOOGLE_CALENDAR_ICS", 'Google Calendar "dirección secreta en formato iCal"', True),
)


def providers() -> dict[str, tuple[str, str, str]]:
    """The brain's table: name -> (base URL, key name, default model)."""
    from ultron.server.ultron_brain import PROVIDERS

    return PROVIDERS


def key_names() -> list[str]:
    return list(dict.fromkeys(k for _, k, _ in providers().values()))


# -- the keys file ------------------------------------------------------------------


def read_keys(path: Path | None = None) -> dict[str, str]:
    """KEY=value lines of the keys file ({} when it doesn't exist)."""
    path = path or keys_file()
    values: dict[str, str] = {}
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError:
        return values
    for raw in text.splitlines():
        line = raw.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            v = v.strip()
            if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
                v = v[1:-1]
            values[k.strip()] = v
    return values


def render(values: dict[str, str]) -> str:
    """The keys file: every known setting, empty ones included, so it can be edited
    by hand later. Settings this setup doesn't know about are kept at the end."""
    v = dict(values)
    lines = [
        "# Claves y ajustes de Ultron. Se leen al iniciar Ultron: tras editar, cierra",
        "# Ultron (clic derecho en el orbe o icono de bandeja > Salir) y vuelve a abrirlo.",
        f"# Las líneas vacías se ignoran. Para configurarlo otra vez: {SETUP_HINT}",
        "",
        "# Con qué IA piensa Ultron: nvidia, openrouter, gemini, glm, openai,",
        "# claude, deepseek o custom. Vacío = OmniRoute si está instalado, o local.",
    ]
    lines += [f"{k}={v.pop(k, '')}" for k in PROVIDER_KEYS]
    lines += ["", "# Claves de proveedores (solo necesitas la de tu proveedor)"]
    lines += [f"{k}={v.pop(k, '')}" for k in key_names()]
    lines += ["", "# Extras opcionales"]
    lines += [f"{k}={v.pop(k, '')}" for k, _, _ in EXTRAS]
    lines += [
        "",
        "# IA local (Ollama): su dirección, el modelo que responde cuando no hay",
        "# nube (o siempre, sin proveedor) y el modelo que lee tu pantalla.",
        "# Vacío = http://localhost:11434 y qwen3.5:2b.",
    ]
    lines += [f"{k}={v.pop(k, '')}" for k in LOCAL_KEYS]
    if v:
        lines += ["", "# Otros ajustes"] + [f"{k}={val}" for k, val in v.items()]
    return "\n".join(lines) + "\n"


def write_keys(values: dict[str, str], path: Path | None = None) -> Path:
    path = path or keys_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(render(values), encoding="utf-8")
    os.replace(tmp, path)  # never a half-written keys file
    return path


def mask(value: str, is_password: bool = False) -> str:
    """A secret as it may be shown, also in a screenshot of the setup window. Nothing
    of a password, token or private address; only the last 4 characters of a long key
    (enough to tell two keys apart), and nothing of a short one."""
    if not value:
        return "(sin configurar)"
    if is_password or len(value) < 16:
        return "*" * 8
    return f"...{value[-4:]}"


def is_password_setting(name: str) -> bool:
    """Settings shown as nothing at all: everything secret except an API key."""
    return name.endswith(("_TOKEN", "_PASSWORD", "_ICS"))


# -- checks -------------------------------------------------------------------------


def key_refused(r: httpx.Response) -> bool:
    """Did the provider refuse the key? Google says so with a 400, which can also
    mean a bad request, so there its words decide (#355)."""
    if r.status_code == 400:
        words = r"valid API key|API key (not valid|expired)"
        return re.search(words, r.text, re.I) is not None
    return r.status_code in (401, 403)


def check_key(base: str, key: str, model: str = "") -> bool | None:
    """True: the provider accepts the key. False: it refuses it. None: can't tell
    (offline, or the provider has no models list)."""
    base, auth = base.rstrip("/"), {"Authorization": f"Bearer {key}"}
    try:
        r = httpx.get(f"{base}/models", headers=auth, timeout=8)
        if r.is_success and model:
            # NVIDIA and OpenRouter list their models for any key (issue #309). An empty
            # request is refused for a bad key, and costs nothing for a good one.
            url = f"{base}/chat/completions"
            chat = httpx.post(url, headers=auth, json={"model": model}, timeout=8)
            if key_refused(chat):
                return False
    except httpx.HTTPError:
        return None
    if key_refused(r):
        return False
    return True if r.is_success else None


@dataclass(frozen=True)
class LocalModel:
    name: str
    size_gb: float
    vision: bool | None  # can it read images? None: this Ollama doesn't say


def ollama_url(text: str | None = None) -> str:
    """A full Ollama address from what people type, or from OLLAMA_HOST when text is
    None: 'localhost', '192.168.1.20', ':11435' and '0.0.0.0:11434' (a server bind
    address, reached as localhost) all become http://host:port."""
    if text is None:
        text = os.environ.get("OLLAMA_HOST", "")
    raw = text.strip() or DEFAULT_OLLAMA
    if raw.startswith(":"):
        raw = "localhost" + raw
    if "://" not in raw:
        raw = f"http://{raw}"
    u = urlparse(raw)
    host = u.hostname or "localhost"
    if host in ("0.0.0.0", "::"):
        host = "localhost"
    if ":" in host:  # IPv6
        host = f"[{host}]"
    try:
        port = u.port or 11434
    except ValueError:
        port = 11434
    return f"{u.scheme}://{host}:{port}"


def ollama_host(text: str | None = None) -> str:
    """OLLAMA_HOST as an address to call. A full one (https, its own port or path) stays
    as it is; Ollama's short form ('0.0.0.0', 'localhost:11434') is completed.

    With *text* None the value comes from the OLLAMA_HOST environment variable;
    passing *text* resolves an explicit value (e.g. one saved in config.toml or
    cloud-keys.env) the same way."""
    raw = (os.environ.get("OLLAMA_HOST", "") if text is None else text or "").strip()
    raw = raw.rstrip("/")
    if "://" in raw and urlparse(raw).hostname not in ("0.0.0.0", "::"):
        return raw
    return ollama_url(raw)


def ollama_list(url: str | None = None) -> list[LocalModel] | None:
    """The models in an Ollama, or None when nothing answers there."""
    try:
        r = httpx.get(f"{ollama_url(url)}/api/tags", timeout=3)
        r.raise_for_status()
        found = []
        for m in r.json().get("models", []):
            caps = m.get("capabilities")
            found.append(
                LocalModel(
                    m.get("name", ""),
                    round((m.get("size") or 0) / 1e9, 1),
                    None if caps is None else "vision" in caps,
                )
            )
        return found
    except (httpx.HTTPError, ValueError, AttributeError, TypeError):
        return None


def ollama_models(url: str | None = None) -> list[str] | None:
    """Model names in an Ollama, or None when nothing answers there."""
    models = ollama_list(url)
    return None if models is None else [m.name for m in models]


def has_model(models: list[str], wanted: str) -> bool:
    wanted = wanted if ":" in wanted else f"{wanted}:latest"
    return wanted in models


def pull(url: str, model: str, say: Say) -> bool:
    """Download a model into the Ollama at url, showing progress. True when done.
    Through Ollama's API, so it works for an Ollama on another PC too."""
    shown = None
    try:
        with httpx.stream(
            "POST",
            f"{url}/api/pull",
            json={"model": model},
            timeout=httpx.Timeout(30, read=None),
        ) as r:
            r.raise_for_status()
            for raw in r.iter_lines():
                if not raw.strip():
                    continue
                d = json.loads(raw)
                if d.get("error"):
                    say(f"  [X] {d['error']}")
                    return False
                status = d.get("status", "")
                pct = (
                    (100 * d.get("completed", 0) // d["total"])
                    if d.get("total")
                    else -1
                )
                if (status, pct // 10) != shown:  # a line per status and each 10%
                    shown = (status, pct // 10)
                    say(f"  {status}" + (f" {pct}%" if pct >= 0 else ""))
                if status == "success":
                    return True
    except (httpx.HTTPError, ValueError) as e:
        say(f"  [X] Falló la descarga: {e}")
    return False


def omniroute_installed() -> bool:
    appdata = os.environ.get("APPDATA")
    if appdata and (Path(appdata) / "npm" / "omniroute.cmd").exists():
        return True
    return shutil.which("omniroute") is not None


# -- the questions ------------------------------------------------------------------


class Skip(Exception):
    """The user chose to skip the setup."""


def _yes(ask: Ask, question: str, default: bool) -> bool:
    hint = "[S/n]" if default else "[s/N]"
    while True:
        a = ask(f"{question} {hint}: ").strip().lower()
        if not a:
            return default
        if a in ("s", "si", "sí", "y", "yes"):
            return True
        if a in ("n", "no"):
            return False


def _value(
    ask: Ask,
    secret: Ask,
    question: str,
    current: str,
    hidden: bool,
    is_password: bool = False,
) -> str:
    """One setting. Enter keeps the current value; '-' clears it. A hidden one is
    typed hidden and shown masked (as nothing at all when it is a password)."""
    if current:
        shown = mask(current, is_password) if hidden else current
        question += f" [Enter mantiene {shown}, - borra]"
    else:
        question += " [Enter para omitir]"
    a = (secret if hidden else ask)(f"{question}: ").strip()
    if a == "-":
        return ""
    return a or current


def _pick(ask: Ask, say: Say, current: str) -> Choice:
    say("")
    say("¿Con qué IA debe pensar Ultron?")
    for i, c in enumerate(CHOICES, 1):
        say(f"  {i:>2}) {c.label}")
    default = next(
        (i for i, c in enumerate(CHOICES, 1) if current and c.provider == current), 1
    )
    while True:
        a = ask(
            f"Elige 1-{len(CHOICES)} [{default}], u O para omitir la configuración: "
        ).strip()
        if a.lower() in ("o", "omitir", "s", "skip"):
            raise Skip
        n = int(a) if a.isdigit() else (default if not a else 0)
        if 1 <= n <= len(CHOICES):
            return CHOICES[n - 1]
        say(f"Escribe un número del 1 al {len(CHOICES)}.")


def _ask_key(
    ask: Ask,
    secret: Ask,
    say: Say,
    choice: Choice,
    base: str,
    key_name: str,
    current: str,
    model: str,
) -> str:
    if choice.url:
        say(f"Obtén una clave en {choice.url}")
    say("La escritura es oculta. Pega con clic derecho o Ctrl+V y presiona Enter.")
    while True:
        key = _value(ask, secret, f"{key_name}", current, hidden=True)
        if not key or key == current or not choice.check or not base:
            return key
        say("Verificando la clave...")
        ok = check_key(base, key, model)
        if ok:
            say("  [OK] La clave funciona.")
            return key
        if ok is None:
            say("  [!] No se pudo verificar (sin internet o el servicio no respondió).")
            say("      Se guardará de todos modos.")
            return key
        say("  [X] El servicio rechazó esta clave.")
        if not _yes(ask, "¿Escribirla de nuevo?", True):
            return key


def _ai(ask: Ask, secret: Ask, say: Say, v: dict[str, str]) -> Choice:
    choice = _pick(ask, say, v.get("ULTRON_PROVIDER", ""))
    if not choice.provider:  # OmniRoute or local only: no provider settings
        for k in PROVIDER_KEYS:
            v[k] = ""
        if choice.omniroute:
            _omniroute(say)
        else:
            say("Ultron pensará solo con un modelo en Ollama: lo elegirás ahora.")
        return choice
    base, key_name, default_model = providers()[choice.provider]
    v["ULTRON_PROVIDER"] = choice.provider
    if choice.provider == "custom":
        while True:
            base = _value(
                ask,
                secret,
                "URL del servicio, terminada en /v1 (ej. https://api.groq.com/openai/v1)",
                v.get("ULTRON_API_BASE", ""),
                hidden=False,
            )
            if base.startswith(("http://", "https://")) or not base:
                break
            say("Debe empezar con http:// o https://")
        v["ULTRON_API_BASE"] = base
    else:
        v["ULTRON_API_BASE"] = ""
    v[key_name] = _ask_key(
        ask, secret, say, choice, base, key_name, v.get(key_name, ""), default_model
    )
    model_q = "Modelo a usar"
    if default_model:
        model_q += f" (vacío = {default_model})"
    # "ok" right after "[OK] The key works." is a reply, not a model (issue #302)
    replies = ("ok", "okay", "s", "si", "sí", "y", "yes")
    current = v.get("ULTRON_BRAIN_MODEL", "")
    if current == default_model or current.lower() in replies:
        current = ""
    model = _value(ask, secret, model_q, current, hidden=False)
    v["ULTRON_BRAIN_MODEL"] = "" if model.lower() in replies else model
    return choice


def _omniroute(say: Say) -> None:
    if omniroute_installed():
        say("OmniRoute está instalado. Ultron lo iniciará automáticamente.")
    else:
        say("OmniRoute aún no está instalado. Hasta entonces, Ultron responderá en local.")
        say("  Instálalo con:  npm install -g omniroute")
    say("  Luego abre http://127.0.0.1:20128, agrega tus claves y crea un")
    say('  combo llamado exactamente "ultron-free" (ver README).')
    cfg = config_file()
    if not cfg.exists():
        cfg.parent.mkdir(parents=True, exist_ok=True)
        cfg.write_text(
            '[intelligence]\ndefault_model = "ultron-free"\n', encoding="utf-8"
        )
        say(f"  Se creó {cfg}")


def _extras(ask: Ask, secret: Ask, say: Say, v: dict[str, str]) -> None:
    say("")
    if not _yes(
        ask,
        "¿Agregar extras opcionales ahora (nombre, ciudad, Telegram, Gmail, Calendario)?",
        False,
    ):
        return
    for key, question, hidden in EXTRAS:
        v[key] = _value(
            ask, secret, question, v.get(key, ""), hidden, is_password_setting(key)
        )


def _ollama_address(ask: Ask, say: Say, current: str) -> tuple[str, list | None]:
    """Ask where Ollama runs until one answers, or the user leaves it.
    ('', None) when skipped; (url, None) when kept although nothing answered."""
    say("¿Dónde se ejecuta tu Ollama? Ej. localhost:11434, :11435 para otro puerto,")
    say("o 192.168.1.20:11434 para otra PC.")
    while True:
        a = ask("Dirección de Ollama [Enter para omitir]: ").strip()
        if not a:
            return "", None
        url = ollama_url(a)
        models = ollama_list(url)
        if models is not None:
            say(f"  [OK] Se encontró Ollama en {url} con {len(models)} modelo(s).")
            return url, models
        say(f"  [X] No hubo respuesta en {url}.")
        if not _yes(ask, "¿Probar otra dirección?", True):
            if _yes(ask, f"¿Guardar {url} igualmente (para cuando esté activo)?", False):
                return url, None
            return "", None


def _pick_model(
    ask: Ask,
    say: Say,
    url: str,
    models: list[LocalModel],
    current: str,
    vision: bool = False,
) -> str:
    """One model from this Ollama, by number; or a name to download. '' = none."""
    names = [m.name for m in models]
    shown = [m for m in models if m.vision is not False] if vision else list(models)
    for i, m in enumerate(shown, 1):
        tag = "  (lee imágenes)" if m.vision else ""
        say(f"  {i:>2}) {m.name}  {m.size_gb} GB{tag}")
    if not has_model(names, DEFAULT_LOCAL_MODEL):
        say(
            f"   d) Descargar {DEFAULT_LOCAL_MODEL} (aprox. 2 GB; ligero y lee imágenes)"
        )
    say("   O escribe el nombre de otro modelo para descargarlo (ver ollama.com/library).")
    default = next(
        (str(i) for i, m in enumerate(shown, 1) if current and m.name == current),
        "",
    ) or next(
        (
            str(i)
            for i, m in enumerate(shown, 1)
            if has_model([m.name], DEFAULT_LOCAL_MODEL)
        ),
        "",
    )
    if not default:
        default = "1" if shown else "d"
    while True:
        a = ask(f"Elige [{default}], o - para ninguno: ").strip() or default
        if a == "-":
            return ""
        if a.isdigit() and 1 <= int(a) <= len(shown):
            return shown[int(a) - 1].name
        name = DEFAULT_LOCAL_MODEL if a.lower() == "d" else a
        if a.isdigit() or " " in name:
            say("Escribe un número de la lista, d, un nombre de modelo o -.")
            continue
        if has_model(names, name):
            return name
        if _yes(ask, f"¿Descargar {name} en el Ollama de {url} ahora?", True):
            say(f"Descargando {name}...")
            if pull(url, name, say):
                say(f"  [OK] {name} está listo.")
                return name
            say("  La descarga no terminó. Elige de nuevo o - para ninguno.")
            continue
        return name  # saved by name; download it later with: ollama pull <name>


def _ollama(ask: Ask, say: Say, v: dict[str, str], local_only: bool) -> None:
    """Which Ollama (one already running here, another port, another PC) and which of
    its models answer and read the screen."""
    say("")
    say("-- IA local (Ollama) --")
    if local_only:
        say("Ultron piensa con un modelo en Ollama, en tu propio equipo.")
    else:
        say("Se usa cuando no hay conexión a la nube y para leer tu pantalla en privado.")
    url = ollama_url(v.get("OLLAMA_HOST") or None)
    models = ollama_list(url)
    if models is not None:
        say(f"Se encontró Ollama en {url} con {len(models)} modelo(s).")
        if not _yes(ask, "¿Usar este Ollama?", True):
            url, models = _ollama_address(ask, say, url)
    else:
        say(f"No respondió ningún Ollama en {url}.")
        say("(¿No está instalado? Descárgalo en https://ollama.com/download)")
        url, models = _ollama_address(ask, say, url)
    if not url:
        if local_only:
            say("[!] Sin Ollama ni IA en la nube, Ultron solo ejecutará comandos")
            say("    instantáneos (hora, volumen, apps). Vuelve a configurar para añadir una.")
        return
    v["OLLAMA_HOST"] = url
    if models is None:  # saved for later: its models can't be listed now
        say("No se pueden listar sus modelos ahora; vuelve a configurar cuando esté activo.")
        return
    say("")
    say("Qué modelo debe responder" + (":" if local_only else " sin internet:"))
    chat = _pick_model(
        ask, say, url, models, v.get("OMNIROUTE_LOCAL_FALLBACK") or DEFAULT_LOCAL_MODEL
    )
    v["OMNIROUTE_LOCAL_FALLBACK"] = chat
    models = ollama_list(url) or models  # a download added one
    picked = next((m for m in models if m.name == chat), None)
    if picked is not None and picked.vision:
        say(f"{chat} puede leer imágenes, así que también leerá tu pantalla.")
        v["ULTRON_VISION_MODEL"] = chat
        return
    say("")
    say('¿Qué modelo debe leer tu pantalla ("qué hay en mi pantalla")?')
    if not any(m.vision for m in models):
        say("Ninguno de tus modelos puede leer imágenes todavía.")
    v["ULTRON_VISION_MODEL"] = _pick_model(
        ask,
        say,
        url,
        models,
        v.get("ULTRON_VISION_MODEL") or DEFAULT_LOCAL_MODEL,
        vision=True,
    )


def run(
    ask: Ask = input,
    secret: Ask = getpass.getpass,
    say: Say = print,
    first_time: bool = True,
) -> dict[str, str] | None:
    """Ask the setup questions. The settings to save, or None when skipped."""
    v = read_keys()
    say("")
    say("=" * 64)
    say("  Configuración de Ultron" + ("" if not first_time else ": primer inicio"))
    say("=" * 64)
    say("Ultron necesita una IA para pensar (la mayoría de opciones son gratis) y puede")
    say("usar extras opcionales. Puedes dejar cualquier pregunta vacía.")
    say(f"Puedes volver aquí en cualquier momento con: {SETUP_HINT}")
    try:
        choice = _ai(ask, secret, say, v)
        _ollama(ask, say, v, local_only=not choice.provider and not choice.omniroute)
        _extras(ask, secret, say, v)
    except (Skip, KeyboardInterrupt, EOFError):
        say("")
        say("Configuración omitida.")
        return None
    say("")
    say("Tu configuración:")
    for k in (*PROVIDER_KEYS, *key_names(), *LOCAL_KEYS, *(k for k, _, _ in EXTRAS)):
        if v.get(k):
            hidden = k.endswith("_KEY") or is_password_setting(k)
            say(f"  {k} = {mask(v[k], is_password_setting(k)) if hidden else v[k]}")
    try:
        if not _yes(ask, f"¿Guardar en {keys_file()}?", True):
            say("No guardado.")
            return None
    except (KeyboardInterrupt, EOFError):
        return None
    return v


def ensure(force: bool = False, interactive: bool = True, say: Say = print) -> Path:
    """First start (no keys file), or force: ask the setup questions and save. Skipped
    on a first start, the file is still made, with empty values to fill in later."""
    path = keys_file()
    if path.exists() and not force:
        return path
    first = not path.exists()
    values = run(say=say, first_time=first) if interactive else None
    if values is not None:
        write_keys(values, path)
        say(f"[OK] Guardado {path}")
    elif first:
        write_keys({}, path)
        say(f"Se creó {path} con valores vacíos: complétalo o ejecuta {SETUP_HINT}")
    return path
