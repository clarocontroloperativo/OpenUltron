# Instalación y uso de OpenUltron en Español (Windows 10/11)

Esta versión de **OpenUltron** está configurada completamente en **español por defecto**:

- **Voz en español (TTS):** voz neural en español (`es-MX-JorgeNeural` por defecto, personalizable).
- **Reconocimiento de voz en español (STT):** configurado en `es` con modelos Whisper multilingües (`tiny`/`base`) y reconocimiento del navegador en `es-ES`.
- **Interfaz y menús en español:** HUD completo, orbe flotante, menú de bandeja de Windows, asistente inicial, ajustes, recorrido inicial, modo visión y modo Piloto.
- **Comandos instantáneos y respuestas en español:** hora, fecha, volumen, brillo, reproducción multimedia, abrir aplicaciones de Windows, leer pantalla, recordatorios, rutinas y control con Piloto.

---

## Requisitos

- **Windows 10 o Windows 11**
- **Git** (para clonar el repositorio) o descargar el ZIP desde GitHub
- **Micrófono** (para hablar con Ultron)
- **uv** y **Node.js 22.22+** (el script `Instalar Ultron.cmd` intenta instalarlos automáticamente si faltan)
- **Opcional (offline):** [Ollama](https://ollama.com/download) si quieres usar modelos locales sin internet

---

## Instalación rápida (3 pasos)

### 1. Descargar el repositorio en tu PC

Abre **PowerShell** o **Símbolo del sistema (CMD)** y ejecuta:

```powershell
git clone https://github.com/clarocontroloperativo/OpenUltron.git
cd OpenUltron
```

> Si los cambios todavía están en la rama `espanol` antes de fusionarla con `main`, clona así:
>
> ```powershell
> git clone -b espanol https://github.com/clarocontroloperativo/OpenUltron.git
> cd OpenUltron
> ```

### 2. Ejecutar el instalador en español

En la carpeta `OpenUltron`, haz doble clic en:

- **`Instalar Ultron.cmd`**

El instalador verificará `uv` y `Node.js`, instalará el entorno Python con soporte de voz/escritorio/navegador, instalará las dependencias del frontend y creará los accesos directos en tu **Escritorio** y **Menú Inicio**.

### 3. Configurar tu cerebro de IA e iniciar

Al finalizar la instalación (o haciendo doble clic en **`Iniciar Ultron.cmd`** o **`Start Ultron.cmd`**), se abrirá el asistente inicial en español donde puedes elegir:

1. **Clave gratuita de NVIDIA** (`build.nvidia.com`, empieza por `nvapi-`) — recomendada y gratis.
2. **Clave gratuita de OpenRouter** (`openrouter.ai`, empieza por `sk-or-`).
3. **Clave gratuita de Google Gemini** (`aistudio.google.com`).
4. **Ollama local (sin internet)** — requiere instalar [Ollama](https://ollama.com/download) y descargar un modelo (por ejemplo `ollama pull qwen3.5:2b`).
5. **Claude u OpenAI** (de pago).

Si después deseas volver a abrir el asistente de claves o cambiar tus proveedores, ejecuta:

```cmd
"Iniciar Ultron.cmd" --setup
```

---

## Ejemplos de comandos en español

Una vez abierto Ultron, puedes decir (o escribir en el HUD):

- **Conversación general:** *"Ultron, ¿cómo está el clima hoy en Lima?"*
- **Comandos instantáneos (sin IA, respuesta inmediata):**
  - *"Ultron, ¿qué hora es?"* / *"¿qué fecha es hoy?"*
  - *"Ultron, sube el volumen"* / *"pon el volumen al 40"* / *"silencia"*
  - *"Ultron, pausa la música"* / *"siguiente canción"*
  - *"Ultron, baja el brillo"* / *"pon el brillo al 70"*
  - *"Ultron, abre la calculadora"* / *"abre el bloc de notas"* / *"abre el explorador"*
  - *"Ultron, bloquea la PC"*
  - *"Ultron, ¿qué hay en mi pantalla?"*
- **Modo Piloto (controla mouse y teclado por ti):**
  - *"Ultron, modo piloto. Abre la calculadora y suma 12 más 30."*
  - Para detener Piloto al instante: presiona **Esc dos veces** o mueve el mouse.
- **Modo Visión (cámara web):**
  - *"Ultron, modo visión"* → muestra un objeto y pregunta *"¿qué es esto?"*
  - Para salir: *"salir del modo visión"*.
- **Aspecto del HUD:**
  - *"Ultron, modo humanoide"* / *"Ultron, volver al orbe"*.
- **Entrenamiento de tu voz (Voice ID):**
  - *"Ultron, aprende mi voz"*.

---

## Personalizar la voz en español

Por defecto, Ultron usa la voz masculina neural **`es-MX-JorgeNeural`** (Edge TTS). Si prefieres otra voz en español (por ejemplo, acento de Perú, España, Argentina o Colombia), define la variable de entorno `ULTRON_VOICE` en Windows o en `cloud-keys.env`:

| Voz (`ULTRON_VOICE`) | Región / Estilo |
|---|---|
| `es-MX-JorgeNeural` | México — masculina *(predeterminada)* |
| `es-PE-AlexNeural` | Perú — masculina |
| `es-PE-CamilaNeural` | Perú — femenina |
| `es-ES-AlvaroNeural` | España — masculina |
| `es-CO-GonzaloNeural` | Colombia — masculina |
| `es-AR-TomasNeural` | Argentina — masculina |

También puedes cambiar el idioma de escucha o la velocidad desde el botón **Ajustes** del HUD.

---

## Solución de problemas frecuentes

- **Windows Defender / SmartScreen pregunta al abrir `.cmd`:** haz clic en *Más información* → *Ejecutar de todas formas*.
- **El micrófono no escucha:** revisa permisos de micrófono en Windows (*Configuración → Privacidad y seguridad → Micrófono*) y verifica en el HUD de Ultron si la palabra de activación (*"Ultron"*) está activada o si prefieres hablar libremente desactivándola en **Ajustes**.
- **Falta una clave de IA o quieres cambiarla:** ejecuta `"Iniciar Ultron.cmd" --setup`.
- **Ver registros de error:** revisa `desktop-services.log` en la carpeta del proyecto o ejecuta `uv run ultron doctor`.
