# Guía paso a paso: Voz del presentador con ElevenLabs

Esta guía explica cómo clonar una voz (o usar una voz realista en español) en **ElevenLabs** y conectarla al presentador del Bingo de Nochevieja con **sincronización labial real**, **caché offline** y **respaldo automático** si falla internet.

---

## 1. Consentimiento y grabación de muestra (2–3 minutos)

> **Obligatorio:** Las condiciones de uso de ElevenLabs exigen el **consentimiento explícito** de la persona cuya voz vas a clonar. No subas audios sin su permiso.

Cómo grabar una buena muestra con el móvil (para *Instant Voice Clone*):
1. Busca una habitación silenciosa sin eco (evita baños o cocinas vacías; una habitación con cortinas o sofá es ideal).
2. Graba **entre 1 y 3 minutos** en formato `.m4a`, `.mp3` o `.wav` hablando **con el tono real de presentador animado** (sonriendo, haciendo pausas, cantando algunos números con gracia: *«¡El quince, la niña bonita! ¡Buenas noches, familia! ¡Falsa alarma!»*).
3. Evita música de fondo, risas de otras personas hablando encima o golpes al micrófono.

---

## 2. Crear la cuenta y el clon en ElevenLabs

1. Entra en [elevenlabs.io](https://elevenlabs.io) e inicia sesión.
2. **Plan recomendado:** para clonar una voz propia necesitas al menos el plan **Starter** (~5 $/mes, incluye 30.000 créditos y puedes cancelarlo el 1 de enero).
   - **Consumo estimado de toda la Nochevieja:** precargar las 50 bolas + todas las frases fijas + unas 25 frases dinámicas con nombres de ganadores son **~2.500 caracteres** en total (menos del **10 %** del plan Starter, y con el modelo **Flash v2.5** cuesta la mitad de créditos!).
3. En el menú lateral ve a **Voices → + Add a new voice → Instant Voice Clone**.
4. Sube la grabación (1–3 min), ponle un nombre (ej.: *Presentador Nochevieja*), marca la casilla de confirmación de derechos/consentimiento y guarda.
5. Copia el **Voice ID** (aunque la web también puede listar tus voces automáticamente al pegar la API key).

---

## 3. Crear una API Key segura (solo con los permisos mínimos)

1. En ElevenLabs ve a **Developers → API Keys → Create API Key** (o haz clic en tu perfil abajo a la izquierda → *API Keys*).
2. Ponle un nombre reconocible: `Bingo Nochevieja 2026`.
3. Restringe los permisos a lo mínimo necesario:
   - **Text to Speech**: `Access` (activado)
   - **Voices**: `Read` (activado, para el desplegable de voces)
   - Todo lo demás desactivado.
4. Copia la clave (`sk_...`). **No la pongas nunca en GitHub ni en variables `VITE_*`:** esta aplicación se publica en GitHub Pages y cualquier variable compilada sería pública. La clave se pega únicamente en el navegador del ordenador conectado a la TV.

---

## 4. Configurar la voz en el equipo de la TV

Haz estos pasos **en el mismo ordenador y navegador (Chrome o Edge)** que conectarás a la televisión:

1. Abre la web y entra en **`#/presentador`** (o desde *Admin → Partida → Configurar presentador*).
2. En el bloque **Voz**, selecciona **«ElevenLabs (voz clonada / realista)»**.
3. Pega tu **API Key** (`sk_...`) y pulsa **«Cargar mis voces»**.
4. Selecciona tu voz clonada en el desplegable (o pega su **Voice ID** directamente).
5. Elige el modelo:
   - **Flash v2.5 (`eleven_flash_v2_5`) — Recomendado:** latencia ultrabaja (~150 ms) y gasta la mitad de créditos; ideal para frases dinámicas con nombres durante la fiesta.
   - **Multilingual v2 (`eleven_multilingual_v2`)**: máxima expresividad y riqueza de entonación en español, algo más lenta en vivo (pero instantánea si la precargas antes!).
6. Ajusta la **Estabilidad** si quieres (`0.40–0.50` es el punto dulce para un presentador expresivo sin sonar raro).
7. Pulsa **«Decir»** con la frase de prueba (`¡El 15! La niña bonita.`) y comprueba que suena por los altavoces de la TV y que la boca del presentador se mueve sincronizada con el volumen real de la voz.

---

## 5. Precargar antes de la fiesta (latencia 0 ms y modo offline)

Un rato antes de que lleguen los invitados (con buena conexión Wi-Fi):

1. En **`#/presentador`**, pulsa **«Precargar bolas y frases fijas»**.
2. Espera ~20–40 segundos mientras la barra llega al 100 %: se guardarán los MP3 de las **50 bolas** y todas las frases fijas en la **IndexedDB** local del navegador de la TV.
3. A partir de ese momento:
   - Todos los cantos de bola y frases fijas suenan **al instante (0 ms)**, **sin gastar créditos repetidos** y **aunque se caiga el Wi-Fi de casa**.
   - Las frases con nombres de jugadores (*«¡Línea para Marta!»*, *«¡Esto lo ha subido Luis!»*) se generan en directo en <0,4 s y también se cachean.
   - Si en mitad de la noche falla la red o se acaban los créditos, el presentador cambia **automáticamente** a la voz local del navegador sin colgar nunca la partida.

---

## 6. Limpieza al día siguiente (1 de enero)

1. En **`#/presentador`**, pulsa **«Borrar clave»** (y opcionalmente **«Borrar caché de voz»**).
2. En tu panel de ElevenLabs, revoca/elimina la API Key `Bingo Nochevieja 2026` y cancela la suscripción Starter si no la vas a usar más.
