// Guide content: es. Translated from guideContent.zh.ts (authoritative mirror: 使用说明.md).
//
// Spanish guide data (46 sections), mirroring guideContent.zh.ts section-by-section:
// same section ids, same block-type sequence, same list item counts and sub structure.
// Inline markup supports **bold** and `inline code` only.
import type { GuideContent } from './guideTypes';

export const guideContent: GuideContent = {
  metaTitle: 'Guía de uso de Nianyu',
  searchPlaceholder: 'Buscar en la guía…',
  closeLabel: 'Cerrar',
  sections: [
    {
      id: 'guide-start',
      title: 'Inicio rápido',
      kw: ['inicio', 'arranque', 'instalación', 'pantalla de bienvenida', 'instancia única', 'primera vez', 'start', 'install'],
      body: [
        { type: 'p', text: 'Nianyu es un cliente de chat local con IA y personajes digitales; todos los datos se guardan en tu equipo.' },
        {
          type: 'ul',
          items: [
            'La primera vez que se inicia se reproduce una animación de apertura (solo la primera vez; después no se repite); el programa se ejecuta por defecto como instancia única y, al volver a pulsar el icono, se enfoca la ventana ya existente.',
            'El primer uso muestra un asistente de configuración: basta con añadir al menos un modelo para empezar a chatear.',
            'Cuando la configuración inicial ha terminado y **todavía no tienes ninguna tarjeta de personaje**, aparece además una **introducción interactiva para principiantes que se puede omitir** (ver «Introducción para principiantes (se puede omitir)» más abajo). Los usuarios veteranos que ya tienen tarjetas no la verán tras actualizar.',
            'En la interfaz principal, la izquierda contiene la navegación de funciones y la lista de conversaciones; la derecha es el área de chat.',
          ],
        },
      ],
    },
    {
      id: 'guide-tutorial',
      title: 'Introducción para principiantes (se puede omitir)',
      kw: ['introducción', 'guía interactiva', 'tutorial', 'onboarding', 'primeros pasos', 'omitir', 'volver a ejecutar', 'foco', 'crear tarjeta de personaje', 'primer chat'],
      body: [
        { type: 'p', text: 'Cuando termina la configuración inicial, si **aún no tienes ni una sola tarjeta de personaje**, Nianyu muestra además una **introducción interactiva para principiantes** que ilumina los elementos reales de la interfaz con una máscara de foco y te acompaña en los dos primeros pasos.' },
        {
          type: 'ul',
          items: [
            '**Paso 1 · Crear la primera tarjeta de personaje**: pulsa el «＋» resaltado para crear una tarjeta de personaje (puedes rellenar la ficha a mano o importar una tarjeta PNG ya preparada). Solo se pasa al paso siguiente cuando **la tarjeta existe de verdad**.',
            '**Paso 2 · Iniciar el primer chat**: pulsa el botón «Chatear» de la tarjeta de personaje para entrar en la conversación y envía tu primer mensaje. La introducción termina sola después de **enviar de verdad el primer mensaje**.',
            '**Progresión según el cumplimiento real**: no basta con pulsar «Siguiente»; solo se avanza al completar de verdad la acción correspondiente. Si saltas a otra página a mitad de camino, la máscara se recoge sola y continúa cuando vuelvas. Abajo hay botones «Anterior / Siguiente» para cambiar de paso manualmente en cualquier momento.',
            '**Se puede omitir en cualquier momento**: tanto «Omitir introducción» como «Cerrar introducción» (arriba a la derecha) marcan «ya vista» y no vuelve a aparecer durante esta sesión.',
            '**Exclusión mutua con el asistente de configuración inicial**: solo aparece cuando se cumplen a la vez tres condiciones: «configuración inicial completada **y** el asistente inicial no se está mostrando **y** todavía no hay ninguna tarjeta de personaje»; por eso **no molesta a los usuarios veteranos tras actualizar** (si ya tienes tarjetas, no se activa).',
            '**Volver a ejecutarla**: página de Ajustes → bloque «Acerca de» → pulsa «Volver a ejecutar la introducción». Ese botón solo limpia la marca «ya vista» y **salta directamente a la conversación con la asistente docente integrada «Xiaonian»** (el núcleo de la introducción es enseñarte a interactuar con Xiaonian; si la tarjeta de Xiaonian no existe, se omite en silencio). Si todavía no tienes ninguna tarjeta de personaje, la introducción volverá a aparecer en el próximo inicio.',
          ],
        },
        { type: 'p', text: 'Diferencia con el botón «Volver a ejecutar el asistente de configuración inicial»: este último repite desde el principio el asistente completo de tres pasos (modelos / personaje / tema); el primero solo afecta a esta introducción ligera de dos pasos.' },
      ],
    },
    {
      id: 'guide-model',
      title: 'Gestión de modelos (página secundaria)',
      kw: ['modelo', 'api', 'baseurl', 'key', 'configuración', 'model', 'modelo por defecto', 'parámetros globales', 'temperatura', 'topp', 'topk', 'sonda', 'detección', 'capacidades', 'seguir global', 'búsqueda', 'límite de velocidad', 'qps', 'cambio de modelo de chat'],
      body: [
        { type: 'p', text: '«Ajustes → Gestión de modelos» es una página secundaria independiente que centraliza toda la configuración de modelos:' },
        {
          type: 'ul',
          items: [
            'Añadir / editar modelos: Base URL, API Key, nombre del modelo, longitud de contexto, etiqueta de grupo, límite QPS, etc. **Ni el nombre del modelo ni la Base URL vienen predefinidos**; bajo el campo hay texto gris con el formato (por ejemplo, la Base URL se rellena hasta el número de versión y el software concatena la ruta de la API; el nombre del modelo se puede escribir a mano o elegir con «Refrescar lista de modelos»).',
            'Proveedores: OpenAI / DeepSeek / Anthropic / **compatible con Anthropic** / **Gemini (API nativa)** / modelos locales / compatible con OpenAI. El modo compatible con Anthropic acepta una dirección de pasarela de terceros (protocolo /v1/messages); Gemini usa la API nativa generateContent (streaming nativo). El antiguo proveedor «Personalizado» se eliminó; las configuraciones antiguas migran automáticamente a «compatible con OpenAI».',
            'Parámetros globales del modelo (valores por defecto): salida en streaming, temperatura (1.00), Top-P (0.95), Top-K (50); cada modelo puede sobrescribirlos en su editor; la casilla «Seguir la configuración global» viene marcada y se desmarca sola al ajustar.',
            'Detección de capacidades: pruebas reales con sonda de soporte de visión / herramientas / JSON / NSFW / streaming y ventana de contexto, mostradas como insignias. El **alcance de la prueba** (bajo el botón de detección) decide qué elementos se prueban de verdad y no interfiere con las «marcas de capacidad» de arriba; durante la detección el alcance queda congelado.',
            'El límite QPS también rige «Detectar capacidades / Probar conexión / Detectar todo de una vez»: se ejecuta con el QPS puesto en ese momento en la interfaz y **los borradores sin guardar surten efecto de inmediato** (las esperas de más de 1 segundo se indican en el resultado).',
            'El cuadro de búsqueda de modelos permite buscar de forma difusa por **nombre de configuración API o nombre de modelo** (varias palabras, sin distinguir mayúsculas); al pulsar un resultado se desplaza hasta su tarjeta y la resalta con un parpadeo.',
            '**Modelo de visión**: se elige entre los modelos ya añadidos en «Gestión de modelos» (con búsqueda difusa y lista desplazable). Una vez definido, todas las imágenes que envíes en el chat se entregan a ese modelo para reconocerlas y responder (la llamada también respeta el límite QPS y la respuesta pasa por la tubería normal de mensajes); si no se define, cada imagen la procesa el modelo del personaje según su capacidad «soporta entrada de imágenes». La tarjeta asignada como modelo de visión lleva la insignia «Visión».',
            '«↺ Restaurar valores globales» borra de un golpe los parámetros independientes del modelo. Funciona con los seis proveedores: DeepSeek / OpenAI / Anthropic / local / personalizado / compatible con OpenAI.',
          ],
        },
      ],
    },
    {
      id: 'guide-model-presets',
      title: 'Ajustes predefinidos de parámetros (aplicación con un clic)',
      kw: ['preset', 'ajustes predefinidos', 'preset del modelo', 'un clic', 'temperatura', 'topp', 'topk', 'temperature', 'preset', 'inmersión', 'tierno', 'creativo', 'riguroso'],
      body: [
        { type: 'p', text: 'Dentro de la ventana «**Editar**» de cada modelo, justo encima de la sección plegable «**▸ Ajustes avanzados**», hay una fila de botones de **ajustes predefinidos** que aplican de un clic temperatura / Top-P / Top-K a un combinado ya afinado:' },
        {
          type: 'ul',
          items: [
            '**Inmersión**: temperatura 0.90 / Top-P 0.95 / Top-K 50 (interpretación inmersiva de tramas)',
            '**Tierno**: temperatura 0.75 / Top-P 0.90 / Top-K 40 (conversación de acompañamiento suave)',
            '**Creativo**: temperatura 1.00 / Top-P 0.95 / Top-K 60 (creación divergente, ideas locas)',
            '**Riguroso**: temperatura 0.50 / Top-P 0.85 / Top-K 30 (preguntas técnicas, respuestas fácticas)',
          ],
        },
        {
          type: 'ul',
          items: [
            '**Regla personalizada**: al pulsar un preset se aplica en el acto (los tres valores se guardan como valores independientes del modelo y se desmarca «Seguir la configuración global»); si después **modificas a mano** cualquiera de los tres (incluidos los deslizadores de los ajustes avanzados, «None» para vaciar, «Restaurar valores globales» y «Restaurar por defecto»), el estado del preset vuelve automáticamente a «**Personalizado**» y muestra un resumen de los parámetros actuales.',
            '**Volver a cambiar**: en estado personalizado los botones de preset siguen pulsables; pulsa el que quieras para volver a cambiar de un clic.',
            '**Búsqueda directa**: escribe «preset / ajustes predefinidos» en el buscador de Ajustes para localizar la descripción de la entrada de presets de la página de gestión de modelos.',
            'Los presets solo afectan a «temperatura / Top-P / Top-K»; no tocan el streaming, las penalizaciones de frecuencia / presencia ni las peticiones personalizadas.',
          ],
        },
      ],
    },
    {
      id: 'guide-error-diagnosis',
      title: 'Diagnóstico de errores y guía de resolución',
      kw: ['error', 'fallo', 'diagnóstico', 'resolución de problemas', '400', '401', '403', '429', '500', '503', 'red', 'detail', 'código de estado', 'error', 'diagnosis'],
      body: [
        { type: 'p', text: 'Cuando un modelo da error, Nianyu hace un diagnóstico estructurado combinando el **detail** devuelto por el proveedor y el código de estado HTTP, e intenta responder a cuatro preguntas: qué ha pasado, por qué ha pasado, qué deberías hacer y cuándo podría recuperarse.' },
        {
          type: 'ul',
          items: [
            '**detail prima sobre el código de estado**: por ejemplo, si un 403 devuelve además «saldo insuficiente», se clasifica como problema de cuota y no de permisos.',
            'Al expandir la burbuja de error se muestran directamente las respuestas a las cuatro preguntas; en Ajustes → Registro de errores también puedes ver estadísticas por tipo de diagnóstico y la guía completa.',
          ],
        },
        { type: 'diagnosis' },
      ],
    },
    {
      id: 'guide-roles',
      title: 'Gestión de personajes',
      kw: ['personaje', 'rol', 'digital humano', 'avatar', 'contactos'],
      body: [
        { type: 'p', text: 'Crea y gestiona tus personajes digitales en «Contactos».' },
        {
          type: 'ul',
          items: [
            'Cada personaje puede tener su propio modelo, avatar, ficha de personalidad y voz TTS.',
            'Inicia chats individuales desde Contactos; los personajes también pueden unirse a chats grupales.',
          ],
        },
      ],
    },
    {
      id: 'guide-tutor',
      title: 'Xiaonian (asistente docente integrado)',
      kw: ['Xiaonian', 'integrado', 'enseñanza', 'asistente', 'tarjeta de personaje integrada', 'no se puede eliminar', 'tutor'],
      body: [
        { type: 'p', text: 'En el primer arranque se inyectan automáticamente tres **tarjetas de personaje integradas**; «**Xiaonian**» es la **asistente docente** integrada:' },
        {
          type: 'ul',
          items: [
            '**Lista para usar**: no hace falta importar tarjetas ni configurar personalidad; basta con pulsar «Chatear» en Contactos. La base de conocimiento docente integrada de Xiaonian se refresca automáticamente con cada actualización de versión (los textos oficiales se sobrescriben; tus datos de chat y el estado en tiempo de ejecución se conservan).',
            '**No se puede eliminar**: las tarjetas integradas están protegidas: el botón de eliminar aparece deshabilitado en Contactos y el backend también rechaza la petición; operaciones de reinicio como «Borrar todos los datos» tampoco reviven tarjetas integradas ya borradas.',
            "**Ajustes bloqueados, libro de mundo vinculado**: la configuración de la ficha de Xiaonian no se puede editar (el botón Editar está deshabilitado y el backend rechaza el guardado). Está vinculada permanentemente al libro de mundo «Guía de uso de Nianyu»: el vínculo no se puede cambiar y el libro de mundo integrado no se puede editar ni eliminar; se actualiza automáticamente con la aplicación.",
            '**Límites funcionales (desactivado)**: en la conversación con Xiaonian no están disponibles: mensajes proactivos, eventos aleatorios, imágenes de escena, juicio del valor del vínculo / relación, búsqueda en línea, generación de imagen / vídeo, línea de historia (interruptores / nodos / bifurcaciones), inyección de memoria larga y destilación automática, resumen de memoria por IA; sus entradas de herramientas se ocultan solas en la interfaz y el backend también hace de cinturón de seguridad.',
            '**Capacidades conservadas**: el **chat normal** igual que cualquier personaje, contexto básico (libro de mundo / reglas), memoria rápida, lectura en voz alta (TTS), sistema de ánimo, publicación manual de Momentos, etc., funcionan con normalidad.',
            'Las otras dos tarjetas integradas (personajes de ejemplo masculino / femenino) se comportan como personajes normales y tampoco se pueden eliminar.',
          ],
        },
      ],
    },
    {
      id: 'guide-chat',
      title: 'Chats individuales y grupales',
      kw: ['chat', 'grupo', 'mención', 'hablar', 'chat', 'group', 'imagen', 'online', 'búsqueda', 'cita', 'ir al final', 'cambio de modelo', 'seguir personaje', 'modelo de chat', 'retroceso'],
      body: [
        { type: 'p', text: 'El chat individual es conversar con un personaje digital; en el chat grupal se unen varios personajes y el orador lo deciden el modelo director, el turno rotativo o una mención con @.' },
        {
          type: 'ul',
          items: [
            'Permite enviar varias imágenes juntas (burbuja de galería), imagen a imagen / vídeo, búsqueda en línea (la burbuja de resultados y las citas [n] siguen pulsables tras reiniciar).',
            '**La imagen se muestra dentro de la burbuja** (v3.0.1-beta.4): también se ve correctamente cuando **solo envías imágenes sin texto** y no se queda atascada en la animación de «respondiendo».',
            '**¿Puede el modelo ver la imagen?** (v3.0.1-beta.4): la imagen se envía al modelo como multimodal `image_url`, pero el modelo debe **admitir entrada visual**. Si no hay **modelo de visión** configurado y el modelo actual no admite imágenes, el software avisa claramente de «el modelo actual no ve imágenes» y hace que el modelo pregunte al usuario por el contenido de la imagen **sin adivinar ni inventar**. Para que el modelo lea de verdad las imágenes, designa un modelo de visión en «Gestión de modelos».',
            '**Añadir imágenes arrastrando**: arrastra archivos de imagen desde el explorador hasta la zona del cuadro de entrada y suéltalos para añadirlos a la lista de pendientes (equivalente al botón 📷; funciona en la ventana principal y en la mini). Los tipos de archivo no admitidos se avisan y se ignoran. Soltar en otra zona vacía de la ventana dispara la «Importación rápida».',
            '**Etiqueta del modelo**: a la derecha del nombre del personaje en la barra de título se muestra el modelo vigente; **pulsando se alterna entre «nombre de configuración API / nombre real del modelo»** (preferencia global). Tras cambiar el modelo del chat la etiqueta se actualiza al momento. La etiqueta sobre la burbuja se retiró; la información del modelo se muestra unificada en la barra de título.',
            '**Cambio de modelo del chat (solo chat individual)**: en el menú «Otras acciones» puedes marcar «Seguir el modelo del personaje (o por defecto)»: marcado, este chat usa el modelo vinculado en la edición del personaje (o el por defecto si no hay) y no se puede cambiar; desmarcado, puedes elegir otro modelo **solo para este chat** (los demás chats del personaje no cambian). La lista del selector es desplazable, admite búsqueda difusa por nombre de configuración API / nombre de modelo, y pulsar un resultado salta y resalta con parpadeo.',
            'En conversaciones largas aparece automáticamente el botón «⬇ Ir al final»; admite retirar / retroceder / reenviar mensajes y memoria rápida. **Durante la respuesta del modelo puedes desplazarte hacia arriba con libertad** — solo sigue el contenido nuevo si la vista ya estaba abajo; al subir se detiene el seguimiento (vuelve al bajar del todo o pulsar «⬇ Ir al final»).',
            '**Retroceder** elimina todos los mensajes posteriores a ese mensaje, **toda la memoria posterior a ese punto** (manual / automática, editada a mano o escrita por la IA) y **los Momentos del personaje posteriores a ese punto** (con o sin me gusta / favoritos). «Editar y reenviar» sigue la misma lógica.',
            '**Limpieza en cascada de nodos de historia (corregido en v2.3.90)**: retroceder sigue borrando los nodos de historia (**incluido el propio nodo del mensaje retrocedido**); **vaciar los mensajes de la conversación actual** ahora también borra todos los nodos de historia de ese chat, igual que borrar toda la conversación — antes solo borraba mensajes y los nodos quedaban «huérfanos» (el mensaje marcado ya no existe, no se abre desde la barra lateral y el retroceso no los recupera jamás). **Los nodos huérfanos existentes se recuperan de una sola vez en el próximo arranque** (se imprime el número recuperado en la consola; los nodos sin mensaje asociado se conservan siempre, idempotente y sin reescrituras duplicadas). También se corrigió que **el nodo de relleno se borrara por error**: la marca de tiempo del nodo es la del **momento del marcado**, no la del mensaje, así que marcar mensajes antiguos tiempo después ya no los borra la limpieza por tiempo — los nodos ya asociados se limpian solo por coincidencia exacta con el mensaje.',
            'Sistema de streaming de tres niveles: interruptor global en Ajustes, interruptor independiente en el editor de modelos, y botón 🌊 en el chat que muestra el valor vigente en esta conversación.',
            'Falso streaming (opcional): al activar «Falso streaming» en Ajustes, el cuerpo deja de mostrarse palabra por palabra en tiempo real (la cadena de pensamiento sigue en tiempo real) y, cuando la respuesta entera está lista, se va revelando a intervalos fijos; el intervalo es ajustable entre 0,05 y 1 segundo por carácter, por defecto 0,2. Es pura presentación de front-end, no cambia el modo real de la petición, y rige a la vez en la ventana principal y en la mini.',
          ],
        },
        { type: 'h', text: 'Acciones con clic derecho en la burbuja de mensaje' },
        {
          type: 'ul',
          items: [
            '**Iniciar una nueva conversación desde aquí**: clic derecho en cualquier burbuja → «Iniciar nueva conversación desde aquí»: se genera una conversación nueva desde ese mensaje (la original no se toca); por defecto copia la memoria hasta ese mensaje y activa el aislamiento de memoria; un mensaje en generación no puede ser punto de bifurcación.',
            '**Seleccionar texto y copiar**: clic derecho en la burbuja → «Seleccionar texto y copiar»: se abre un cuadro de texto; tras arrastrar la selección pulsa «Copiar selección»; si no seleccionas nada, copia todo.',
            '**Reenviar / reenvío**: si tras enviar tarda mucho en llegar respuesta de la IA, o interrumpes a la IA (aún no terminó de escribir), bajo la burbuja aparece el botón «Reenviar / reenvío»; púlsalo para reenviar ese mensaje (con antirrebote del estado «generando», sin pulsaciones falsas).',
          ],
        },
      ],
    },
    {
      id: 'guide-worldbook',
      title: 'Libro de mundo',
      kw: ['libro de mundo', 'worldbook', 'ambientación', 'trasfondo', 'lorebook'],
      body: [
        { type: 'p', text: '«Biblioteca → Libro de mundo» gestiona la ambientación del mundo, inyectada en la conversación por palabras clave o de forma permanente.' },
        {
          type: 'ul',
          items: [
            'Se puede aplicar a un chat concreto (el ajuste del chat tiene prioridad: chat > personaje > global por defecto).',
            'Admite reordenar arrastrando (solo orden de visualización) e importar lorebooks de SillyTavern / NAI.',
          ],
        },
      ],
    },
    {
      id: 'guide-quickimport',
      title: 'Importación rápida',
      kw: ['arrastrar', 'soltar', 'importación rápida', 'importar', 'importar tarjeta de personaje', 'importar plugin', 'importar reglas', 'importar libro de mundo'],
      body: [
        { type: 'p', text: 'Arrastra archivos desde el explorador a una zona vacía de la ventana y suelta: el tipo se reconoce y se importa automáticamente, sin buscar carpetas a mano en el selector de archivos.' },
        {
          type: 'ul',
          items: [
            'Admite: tarjetas de personaje PNG de SillyTavern (crea la tarjeta directamente usando la imagen como avatar), JSON de tarjeta de personaje, libros de mundo / reglas / manifiestos de plugins (reconocimiento automático, compatible con los formatos SillyTavern / NovelAI / OpenAI ai-plugin).',
            'Diferenciación por zonas: soltar sobre el **cuadro de entrada del chat** = añadir imágenes pendientes de enviar (no importa); soltar en **cualquier otra zona de la ventana** = importación rápida. Cada vez se procesan como máximo 20 archivos, importados uno a uno de forma independiente, sin interferirse.',
            'El resultado se notifica con burbujas: en caso de éxito se muestra el tipo y la cantidad; en caso de fallo se da la razón de cada archivo (por ejemplo «no es un PNG de tarjeta de personaje», «tipo de archivo no admitido», «fallo al leer el archivo»).',
          ],
        },
      ],
    },
    {
      id: 'guide-memory',
      title: 'Sistema de memoria',
      kw: ['memoria', 'memory', 'destilación', 'aislamiento', 'olvido'],
      body: [
        { type: 'p', text: 'La IA puede destilar memoria a largo plazo de las conversaciones automáticamente, y también puedes añadirla a mano.' },
        {
          type: 'ul',
          items: [
            'Aislamiento de memoria (activado por defecto): la memoria de un mismo personaje es independiente en cada chat.',
            'Búsqueda rápida de memoria (v2.3.89): el buscador en la parte superior del panel permite filtrar la memoria por contenido / chat / origen / fecha, con saltos al anterior / siguiente con resaltado y apertura directa del editor.',
            '**Resaltado de búsqueda «lo que ves es lo que buscas» (v2.3.90)**: el alcance ya incluye origen / nombre del chat / fecha, y ahora también se resaltan los aciertos en la **insignia de origen, la insignia de nombre de chat y la etiqueta de fecha** (antes solo se resaltaba el cuerpo), con la misma presentación que el cuerpo — todo campo buscable muestra su acierto.',
            'La elección de un evento aleatorio se escribe en la memoria junto con el evento; retirar / borrar los mensajes asociados limpia la memoria en cascada.',
            'Titularidad de la memoria: cada memoria cuelga del **personaje** y lleva la marca «en qué chat se originó» — lo escrito por destilación automática / resumen manual / eventos aleatorios es memoria «de este chat» (respeta el aislamiento); la memoria rápida por pulsación larga en un mensaje, la memoria de imágenes y la añadida a mano desde el panel son **memoria compartida a nivel de personaje** (la leen todos los chats de ese personaje con memoria larga activada).',
            '**Retroceder limpia en cascada**: al retroceder hasta un mensaje se borran toda la memoria del personaje de ese chat posterior a ese punto (manual / automática, editada o escrita por la IA) y sus Momentos posteriores (con o sin me gusta / favoritos); el número de elementos borrados se muestra en el aviso.',
          ],
        },
      ],
    },
    {
      id: 'guide-asr',
      title: 'Entrada de voz (ASR)',
      kw: ['voz', 'grabación', 'reconocimiento', 'asr', 'entrada', 'wav'],
      body: [
        { type: 'p', text: 'Pulsa el botón de voz del cuadro de entrada para empezar a grabar; al soltar se convierte en texto. Por defecto usa el reconocimiento sin conexión incluido en el instalador (tinyasr · chino): sin clave API ni conexión; las grabaciones se transcriben localmente y nunca se suben.' },
        {
          type: 'ul',
          items: [
            '«Ajustes → Gestión de modelos → Motor de reconocimiento de voz» cambia en cualquier momento entre el modelo sin conexión incluido y una API de ASR personalizada; marcar «Usar como activa» en una configuración de API cambia automáticamente. Quien ya tenía una API de ASR configurada conserva el motor de API tras actualizar.',
            'El modelo incluido salida en chino simplificado / tradicional («Idioma del modelo incluido»); el motor de API personalizado sube wav (16 kHz mono) por defecto, el formato más compatible.',
            'El modelo incluido se precarga al empezar a grabar; la transcripción suele terminar en ~1 segundo tras soltar. El modelo viene con el instalador (Apache-2.0, atribución en README).',
          ],
        },
      ],
    },
    {
      id: 'guide-tts',
      title: 'Lectura en voz alta (TTS)',
      kw: ['voz', 'locución', 'lectura', 'tts', 'timbre', 'personaje', 'pausa', 'continuar', 'reproducir de nuevo', 'interruptor global'],
      body: [
        { type: 'p', text: 'Rellena la API específica de TTS en los ajustes de voz y podrás leer en voz alta: clic derecho en cualquier burbuja con texto → «Leer», o activa «Locución automática global» para que las respuestas de la IA se reproduzcan solas.' },
        {
          type: 'ul',
          items: [
            '**Interruptor global**: el 🔊 / 🔇 de la barra de título del chat activa o desactiva de un golpe la voz TTS global (en la mini está en el menú del cajón); al desactivarlo las burbujas dejan de mostrar el botón de locución y la locución automática se detiene.',
            '**Reproducir / pausar / continuar**: durante la locución el botón de reproducción pasa a ⏸; púlsalo para pausar; vuelve a pulsarlo y cambia a ▶ para seguir desde donde se detuvo (sin re-sintetizar). Al lado, ⟳ vuelve a reproducir — reutiliza el audio ya sintetizado, no se genera de nuevo.',
            '**Regenerar la voz**: solo con clic derecho en el mensaje → «Regenerar voz» se ignora la caché y se sintetiza de nuevo (reproducir / volver a reproducir siempre acierta en caché y no consume cuota).',
            'Reconocimiento automático multi-protocolo (enrutado por Base URL): OpenAI nativo / pasarelas compatibles con OpenAI, MiniMax, voz Doubao 1.0, voz Doubao 2.0 y BytePlus, Google Gemini, ElevenLabs, Fish Audio, voz Azure, AWS Polly, Tencent Cloud, Baidu, Alibaba Tongyi qwen-tts, Cartesia.',
            'La lista «Proveedores TTS adaptados» de Ajustes enumera todos los protocolos admitidos e indica si cada protocolo soporta nativamente velocidad / tono, si ofrece endpoint de lista de voces y si distingue sitio nacional del internacional; los nuevos proveedores irán entrando en la lista.',
            'Sitio nacional / internacional: MiniMax (api.minimaxi.* ↔ api.minimax.io), ByteDance Doubao y BytePlus, Azure (global ↔ China 21Vianet), Tencent Cloud (nacional ↔ tts.intl), Alibaba Bailian (nacional ↔ Singapur ↔ EE. UU.) y AWS Polly (global ↔ China) están todos adaptados a la vez; por el dominio de la Base URL se elige el sitio automáticamente y normalmente cada sitio necesita su propia API Key.',
            'La lista de voces se descarga automáticamente del endpoint del fabricante; los fabricantes sin endpoint de lista se rellenan a mano — el software no trae ninguna lista de voces / modelos interna; si lo dejas vacío, al sintetizar avisa claramente de que hay que rellenarlo.',
            'Velocidad / tono: se envían como parámetros nativos del protocolo del fabricante (sin cambiar la velocidad en el front-end ni alterar el timbre). Velocidad de 0,5 a 2,0; tono de -12 a +12 (aprox. semitonos). Si surten efecto depende de si el protocolo los soporta nativamente — MiniMax, Doubao, Azure y Baidu soportan tono; OpenAI, Tencent Cloud, Alibaba, ElevenLabs, Fish Audio, Cartesia, etc., solo velocidad; Gemini y AWS Polly no soportan ninguno. Cada personaje puede sobrescribirlo; si se deja vacío, se usa el global.',
            'Velocidad / tono forman parte de la clave de caché de locución: al ajustarlos se vuelve a sintetizar y no se reutiliza por error una caché vieja.',
            'ByteDance / AWS Polly / Tencent Cloud / Baidu exigen en el campo API Key las credenciales dobles `ID:Secret` (en ByteDance, AppID:AccessToken).',
            'El alcance de la lectura se puede elegir: diálogo / narración / pensamientos del personaje («…» es la marca de pensamiento), por defecto solo diálogo; el audio sintetizado se cachea y reutiliza automáticamente y volver a leer no consume tokens (se puede desactivar en Ajustes).',
            '«Configurar voz por personaje»: para cada personaje puedes definir su Base URL / Key / modelo / voz / velocidad / tono propios; vacío, se usa el global.',
          ],
        },
      ],
    },
    {
      id: 'guide-minichat',
      title: 'Mini ventana de chat rápido',
      kw: ['mini ventana', 'mini', 'mini', 'rápido', 'miniwindow', 'cajón', 'cambio de modelo', 'modelo de chat'],
      body: [
        { type: 'p', text: 'La mini ventana es una ventana de chat compacta e independiente, invocable desde la bandeja o un atajo; cerrarla solo la oculta, no sale.' },
        {
          type: 'ul',
          items: [
            'Funciones idénticas a la ventana principal: varias imágenes, voz, TTS, búsqueda en línea, interruptor de streaming, etc.',
            'La mini ventana y la interfaz principal comparten los mismos ajustes y datos, sincronizados en tiempo real.',
            '**Cambio de modelo**: en el «menú del cajón» de la mini, el mismo que en la principal (solo chat individual) — marca «Seguir el modelo del personaje (o por defecto)» o desmárcalo para cambiar el modelo solo de este chat; ambas puntas comparten la misma implementación y se sincronizan al instante (al cambiar en una ventana, la otra sigue de inmediato).',
            '**Interruptor global de TTS**: el menú del cajón también ofrece 🔈 / 🔇 para la locución global, sincronizado con la ventana principal.',
          ],
        },
      ],
    },
    {
      id: 'guide-image',
      title: 'Generación de imágenes e imágenes de escena',
      kw: ['generar imagen', 'dibujar', 'imagen', 'image', 'texto a imagen', 'imagen de escena', 'aviso de estado', 'generando imagen', 'fallo al generar', 'imagen lista', 'imagen de Momentos', 'vídeo de Momentos', 'empezar a generar'],
      body: [
        { type: 'p', text: 'Rellena una API independiente de generación de imágenes en los ajustes de «Generar imagen» y podrás invocar texto a imagen en la conversación.' },
        {
          type: 'ul',
          items: [
            'La generación de imágenes está totalmente desacoplada de la configuración de modelos, con Base URL / API Key propias.',
            'El avatar del personaje puede servir de imagen de referencia; admite imágenes de escena asíncronas.',
          ],
        },
        { type: 'p', text: '**Avisos de estado de la imagen de escena asíncrona (tres estados, vigentes en la interfaz principal y en la mini)**:' },
        {
          type: 'ul',
          items: [
            '**Generando imagen**: si estás mirando esa conversación, dentro aparece una barra ligera de estado «Generando imagen…», con punto de luz respirando y los segundos transcurridos; desaparece sola al terminar o fallar. **Desde v2.3.88**: si en ese momento **no estás** en esa conversación, también salta una vez una tarjeta de aviso «Empezó a generar imagen» para que sepas al instante que empezó (si la estás mirando, solo barra de estado, sin aviso extra; nunca dos avisos a la vez en pantalla).',
            '**Imagen generada**: si estás mirando esa conversación, salta un aviso ligero dentro de la app; si el software está en segundo plano (ambas ventanas ocultas / minimizadas) o estás en otra conversación, salta una tarjeta de aviso arriba a la derecha con la etiqueta «Imagen generada».',
            '**Fallo al generar**: **avisa exactamente una vez**, eligiendo el modo según lo que estuvieras haciendo — si mirabas esa conversación, aviso ligero rojo con la causa; si estabas en otro chat o el software estaba en segundo plano, tarjeta «Fallo al generar». Fuera del «Modo silencioso» de la bandeja no existe un silencio total.',
            'Solo avisa cuando **empieza de verdad a generar**: si decide que no toca imagen, si lo frena el intervalo mínimo, si la conversación no lo tiene activado, si la API de imagen no está configurada o si rechazaste la pregunta previa, todo queda en silencio.',
            '**Cambiar de chat no deja residuos**: si esperas una imagen en A y cambias a B, B no mostrará «Generando imagen» — la barra de estado pertenece solo a la conversación que genera de verdad.',
            '**Tiempo máximo de 120 segundos**: si la API de imagen no responde, la barra desaparece sola tras 120 segundos como mucho; no se queda colgada para siempre.',
            '**Enfriamiento de 60 segundos tras un fallo**: tras un fallo, esa conversación no reintenta ni repite el error durante 60 segundos, para no molestar en bucle ni bombardear la API cuando está caída.',
            'Cada resultado avisa una sola vez: el aviso ligero dentro de la conversación y la tarjeta de fondo no se apilan (lo mismo con éxito que con fallo).',
            '**Avisos de éxito y de fallo con la misma intensidad**: los tres niveles (inicio / éxito / fallo) siguen las mismas reglas — con las ventanas ocultas salta la **tarjeta de aviso**; con las ventanas visibles y mirando esa conversación, el **aviso ligero dentro de ella** (el nivel de inicio es la barra de estado); con las ventanas visibles pero mirando **otra** conversación, también la **tarjeta de aviso**. Fuera del «Modo silencioso» de la bandeja, nunca silencio total.',
          ],
        },
        { type: 'p', text: '**Avisos de estado de la imagen / el vídeo automáticos de Momentos (nuevo en v2.3.88)**:' },
        {
          type: 'ul',
          items: [
            'En versiones anteriores, cuando la IA publicaba Momentos con imagen / vídeo automática era **todo silencio** — nada mientras generaba, nada al tener éxito, y los fallos se tragaban por dentro: solo veías un Momento sin imagen. Desde v2.3.88 ambos tienen **avisos de tres estados** (generando / generado / fallo).',
            '**Cada nivel avisa exactamente una vez**, con las mismas reglas que la imagen de escena asíncrona: si estás en la **página de Momentos**, aviso ligero dentro de la app; si estás en otra página o el software está en segundo plano, tarjeta de aviso (etiquetada «Generando imagen de Momentos / Generada / Fallo», etc., sin apilarse con el aviso ligero).',
            '**Solo avisa cuando empieza de verdad a generar**: si esa publicación no necesita imagen, si rechazaste «preguntarme antes de generar», si la API no está configurada o el interruptor correspondiente está apagado, no aparece aviso alguno.',
            '**El fallo siempre se te comunica**: si falla la imagen, el Momento se degrada igualmente a solo texto (comportamiento de siempre, sin bloquear la publicación), pero recibirás además un aviso «Fallo de imagen: causa». Lo mismo con el vídeo.',
            'Las causas de fallo son de dos tipos: si la API lanza una excepción se muestra el mensaje de la excepción (truncado si es larguísimo); si la API responde bien pero no trae imagen / vídeo utilizable, se muestra «La API no devolvió imagen / vídeo utilizable».',
            'El Modo silencioso se comporta igual: las tarjetas de fondo no saltan; el aviso ligero dentro de la página de Momentos es retroalimentación de la interfaz y no se ve afectado.',
          ],
        },
      ],
    },
    {
      id: 'guide-video',
      title: 'Generación de vídeo',
      kw: ['vídeo', 'generar vídeo', 'video', 'progreso', 'burbuja'],
      body: [
        { type: 'p', text: 'Al invocar la generación de vídeo, abajo a la derecha aparece una burbuja flotante de progreso que se puede arrastrar.' },
        {
          type: 'ul',
          items: [
            'El backend distingue automáticamente las APIs «por tareas» (sondeo cada 3 segundos) de las de «retorno inmediato»; al terminar, la burbuja se recoge sola.',
            '(v3.0.27) Antes de generar se pueden fijar nombre, proporción de la imagen (anchura x altura, cada una de 64 a 4096, por defecto 1280x720) y duración (5 / 10 / 15 segundos). El nombre solo afecta al archivo local, no al título del mensaje del chat.',
            '(v3.0.27) Pulsar ✕ en la burbuja de progreso la hace desaparecer al instante y los progresos siguientes no la restauran; después de arrastrarla sigue cerrándose y la bola flotante se detiene a la vez. Cerrar solo cierra la UI: el vídeo se guarda igualmente y se inserta en el mensaje.',
            'El mensaje de vídeo se muestra con un reproductor integrado y se reproduce directamente; requiere configurar una API independiente en los ajustes de «Generar vídeo».',
          ],
        },
      ],
    },
    {
      id: 'guide-moments',
      title: 'Momentos',
      kw: ['Momentos', 'publicaciones', 'me gusta', 'favoritos', 'moments', 'vídeo'],
      body: [
        { type: 'p', text: 'Momentos es la función social: los personajes digitales pueden generar publicaciones automáticamente (con imágenes / vídeo) y tú puedes interactuar.' },
        {
          type: 'ul',
          items: [
            'Admite generación de publicaciones por IA, me gusta, favoritos y juicio del valor de la relación entre personajes.',
            'Cada personaje puede tener un límite diario de publicaciones automáticas.',
          ],
        },
      ],
    },
    {
      id: 'guide-random',
      title: 'Eventos aleatorios',
      kw: ['evento aleatorio', 'eventos', 'opciones', 'afinidad', 'random', 'event'],
      body: [
        { type: 'p', text: 'En el chat se disparan ventanas emergentes de eventos al azar, y tú eliges el rumbo.' },
        {
          type: 'ul',
          items: [
            'Las opciones afectan a la afinidad y al ánimo del personaje; los cambios de ánimo tienen transición suave.',
            'Tu elección se escribe en la memoria del personaje junto con el evento (las opciones no elegidas no se escriben), respetando el aislamiento de memoria.',
          ],
        },
      ],
    },
    {
      id: 'guide-observer',
      title: 'Modo observador (partida)',
      kw: ['observador', 'partida', 'pantalla pública', 'privado', 'observer'],
      body: [
        { type: 'p', text: 'El chat grupal puede activar el modo observador: dos flujos aislados, el canal de pantalla pública y la mini ventana privada del observador.' },
        {
          type: 'ul',
          items: [
            'Se puede configurar la congelación de memoria, la escritura de memoria pública / privada y el interruptor de cálculo emocional.',
            'La interfaz de estadísticas muestra la trayectoria emocional de la partida.',
          ],
        },
      ],
    },
    {
      id: 'guide-proactive',
      title: 'Mensajes proactivos (temporizador clásico / planificación inteligente NHPP)',
      kw: ['proactivo', 'mensajes', 'inactivo', 'idle', 'nhpp', 'bayesiano', 'no molestar', 'revisita', 'temporizador', 'esperar respuesta', 'esperar tu respuesta', 'enfriamiento', 'frecuencia adaptativa', 'adaptativo', 'ema', 'subir frecuencia', 'bajar frecuencia', 'intervalo'],
      body: [
        { type: 'p', text: 'En Ajustes eliges una de dos: temporizador clásico (mecanismo original) o planificación inteligente NHPP; son independientes entre sí.' },
        {
          type: 'ul',
          items: [
            'Temporizador clásico: cuenta con intervalos fijos / aleatorios, con interruptor y enfriamiento independientes por chat.',
            'NHPP: modela la intensidad por franjas horarias + aprende de tus respuestas la frecuencia ideal (respuestas activas suben, ignorar mucho tiempo baja) + protección contra fatiga + ventana de no molestar + revisitas dirigidas (si mencionas «reunión / cena», un seguimiento a la hora) + límite diario.',
            'Los datos de NHPP se guardan en el archivo independiente proactive-nhpp.json y no tocan los datos del chat.',
          ],
        },
        { type: 'p', text: '**Comportamientos vitales proactivos (v3.0.31, ampliados en v3.0.32)**: además de buscarte para chatear, el personaje puede actuar como alguien con vida propia — publicar por su cuenta una imagen de escena cuando la escena cambia claramente, compartir un Momento según su estado vital y vivir pequeños eventos aleatorios. Los tres comportamientos tienen interruptor y deslizador de «grado de proactividad» propios en «Ajustes → Mensajes proactivos» (cuanto más alto, más frecuente; apagado, se detiene por completo).' },
        {
          type: 'ul',
          items: [
            '**Configuración por personaje (v3.0.32)**: en «Editar personaje → Comportamiento proactivo (este personaje)» puedes definir para cada personaje los interruptores de los tres comportamientos, el grado de proactividad, la frecuencia, los minutos de enfriamiento, el límite diario y el modelo; si no lo tocas, hereda el global, y «Restaurar herencia» vuelve al global. Los cambios surten efecto al instante, sin reiniciar. Al borrar / copiar / importar / exportar personajes, estas configuraciones se tratan en sincronía.',
            '**Enrutado de modelo independiente (v3.0.32)**: globalmente puedes designar un modelo por defecto para cada comportamiento (seguir el por defecto del sistema / modelo concreto); el personaje puede sobrescribirlo. Si el modelo designado falla, se degrada automáticamente al modelo por defecto dejando constancia de la causa; si ninguno está disponible, el comportamiento se salta con seguridad. Todas las llamadas pasan por la cola de peticiones y la configuración de modelos existentes; no se lanzan peticiones paralelas extra.',
            '**Sincronía con las sondas de capacidad (v3.0.32)**: las capacidades del modelo se clasifican en «soportado / no soportado / desconocido / aún no detectable», registrando el origen del juicio (medición real / metadatos / declaración) y su fiabilidad; el nombre solo sirve de pista, no de prueba de soporte. Las capacidades profundas o de coste exigen activación explícita; lo desconocido nunca se trata como soportado.',
          ],
        },
        {
          type: 'ul',
          items: [
            '**Imagen de escena**: la dispara preferentemente el cambio de escena (por ejemplo, del dormitorio a la playa, del día a la noche, una trama especial); no genera imagen cada turno ni repite si la escena no cambió; al desactivarlo, se vuelve por completo al mecanismo antiguo.',
            '**Momentos**: aunque no le escribas, el personaje puede compartir un momento de su día según su estado vital; no repite vuestras conversaciones privadas ni publica tu información privada.',
            '**Eventos aleatorios**: los dispara una oportunidad independiente, equilibrando coherencia con el contexto y enfriamientos anti-duplicados; si estás manteniendo una conversación continua, se retrasa para no interrumpir. El uso antiguo de pulsar manualmente «Evento aleatorio» no cambia.',
            'Los tres comportamientos comparten coordinación global y no se disparan en ráfaga en poco tiempo; el registro de decisiones se consulta en la depuración. Todo ocurre en local: nada se sube ni se llaman APIs de modelos extra.',
          ],
        },
        { type: 'p', text: '**Esperar tu respuesta antes del siguiente (v2.3.92, activado por defecto, válido para ambos mecanismos)**: tras enviar un mensaje proactivo, si no respondes, **no se envía el siguiente mensaje proactivo** y espera hasta que respondas.' },
        {
          type: 'ul',
          items: [
            '**Temporizador clásico: congelación real** — mientras espera, la base del conteo **se congela de verdad** (no un simple salto que acumule cuenta atrás); cuando respondes, **el conteo empieza de cero**, sin reenviarte algo de inmediato por haber respondido.',
            '**NHPP: candidatos retenidos en su sitio** — durante la espera no remuestrea ni empuja las horas candidatas; al responder, reprograma con naturalidad.',
            '**Las revisitas dirigidas pasan por la misma puerta** — de lo contrario, «esperar respuesta» se esquivaría con una revisita. El estado de espera es independiente por chat.',
            '**Cuántos mensajes disparan la espera**: el cuadro numérico junto al interruptor define N = se empieza a esperar tras enviar N mensajes proactivos; con 9999 (el máximo) = espera desactivada.',
            'Desde v2.3.92, este interruptor **se movió del bloque exclusivo del clásico a la zona común junto al interruptor principal** — antes, al cambiar a NHPP desaparecía entero; ahora es visible y utilizable con ambos mecanismos. Desactivado, se dispara libremente por intervalos / horas aleatorias.',
            '**Limitación conocida**: tras reiniciar la app, el lado NHPP recupera el estado de espera desde sus registros de retroalimentación (con 4 comprobaciones de consistencia para no quedarse colgado para siempre); pero quien use solo el temporizador clásico pierde el estado al reiniciar y **podría reenviarse un mensaje**.',
          ],
        },
        { type: 'p', text: '**Frecuencia adaptativa (v2.3.92, activada por defecto, solo NHPP)**: Ajustes → Mensajes proactivos → «Frecuencia adaptativa».' },
        {
          type: 'ul',
          items: [
            'Modela con EMA (media móvil exponencial, factor 0,3) según los **intervalos de tus respuestas**: **cuanto más rápido respondes, más tiende a subir la frecuencia; cuanto más tarde o nunca, más tiende a bajar**, con la escala limitada a **0,5–1,5 veces**.',
            'El aprendizaje bayesiano original por «responder / ignorar / tono negativo» **se conserva intacto**; esta versión incorpora la dimensión de «intervalo de respuesta», antes solo registrada pero sin entrar en el cálculo, y añade el punto ciego de 30 minutos (aunque respondas al instante, puede subir la frecuencia de inmediato).',
            'Desactivada, la frecuencia se mantiene fija.',
          ],
        },
        { type: 'p', text: '**Corrección aprovechada (v2.3.92)**: si fallaba el envío de una revisita dirigida, esa revisita se **perdía para siempre**; ahora el fallo la devuelve al grupo de candidatos y reintenta 15 minutos más tarde.' },
      ],
    },
    {
      id: 'guide-mcp',
      title: 'Extensión de herramientas MCP',
      kw: ['mcp', 'herramientas', 'servidores', 'tool', 'protocolo', 'extensión'],
      body: [
        { type: 'p', text: '«Ajustes → Gestión de modelos → Servidores MCP» permite conectar servidores MCP (Model Context Protocol).' },
        {
          type: 'ul',
          items: [
            'Rellena nombre, comando de arranque y parámetros (por ejemplo, npx -y @modelcontextprotocol/server-filesystem ruta), y consulta en tiempo real el estado de conexión y la lista de herramientas.',
            'Las herramientas solo se inyectan en los modelos cuya detección de capacidades confirma soporte de llamadas a herramientas; las peticiones no-streaming se ejecutan automáticamente en varias rondas.',
          ],
        },
      ],
    },
    {
      id: 'guide-skill',
      title: 'Habilidades (Skill)',
      kw: ['habilidades', 'skill', 'paquete de habilidades', 'skill.md', 'frontmatter', 'inyección', 'instrucciones', 'ámbito', 'scope', 'global', 'vinculación a personaje', 'vinculación a conversación', 'scripts', 'no ejecuta', 'integrada', 'habilidad por defecto', 'goutoujunshi', 'estratega', 'insignia integrada', 'restaurar integrada'],
      body: [
        { type: 'p', text: '**Ajustes → Plugins → abajo, «Habilidades (Skill)»** (también puedes buscar «habilidades» en el buscador de Ajustes para saltar directo). Una habilidad es un **manual de instrucciones** adicional para la IA: importas un archivo `.md` con formato `SKILL.md` y entra en el prompt del sistema como «habilidad disponible»; cuando el contexto encaja, la IA actúa según su cuerpo.' },
        { type: 'p', text: '**Habilidad integrada por defecto: Goutoujunshi (`goutoujunshi`, desde v2.3.93, sin importar nada a mano).** Nianyu trae de fábrica esta habilidad por defecto — **después de instalar ya está en la lista de habilidades**, no tienes que hacer ninguna importación. En la lista lleva la insignia violeta «**Integrada**» y en la columna de origen figura «**Incluida con Nianyu**», así se ve de un vistazo que no la importaste tú. **Viene activada** (`scope: global`, rige en cualquier conversación), **se puede apagar en cualquier momento** (cada habilidad tiene su interruptor de activar / desactivar; apagada deja de inyectarse entera y ahorra tokens) **y también se puede borrar** — tras borrarla y reiniciar **no se reinstala por su cuenta**: la página de Ajustes lista «habilidades integradas que borraste» y con un clic la restauras (conservando tu estado de activación previo). Su contenido es asesor sentimental y apoyo emocional: análisis y sugerencias de qué decir en situaciones de enamoramiento, coqueteo, cortejo, análisis de chats / capturas, citas, confirmación de relación, elección entre varias personas, conflictos, frialdad, desequilibrio de inversión, rupturas, reconciliaciones, infidelidades, problemas de pareja o familia. Origen: repositorio público `shengjidaguai-china/goutoujunshi` (**licencia MIT**).' },
        { type: 'p', text: '**Declaración de código abierto:** «Goutoujunshi» procede del repositorio público `shengjidaguai-china/goutoujunshi`; su autor / titular de derechos es `powerycy` y se publica con **MIT License** (`Copyright (c) 2026 powerycy`). Nianyu **toma únicamente el texto del cuerpo de su SKILL.md** como inyección de prompt (sin `scripts/`, sin empaquetar `references/`), con posibles adaptaciones y recortes; Nianyu **no reivindica la autoría original de ese contenido**. Como exige MIT, su aviso de copyright y la licencia completa se conservan con el software (ver la sección «Declaración de código abierto y titularidad» de la Guía de uso).' },
        { type: 'p', text: '**Solo se importó el SKILL.md principal; hay que aclarar otras dos cosas:**' },
        {
          type: 'ul',
          items: [
            'El `SKILL.md` de la raíz → ✅ **importado**, es la habilidad integrada de arriba (cuerpo de 3600 caracteres medidos, sin truncar).',
            'El directorio `scripts/` (14 scripts) → ❌ **no importado y jamás se ejecuta**. Las habilidades de Nianyu son inyección pura de prompt: no pueden leer ni escribir archivos ni ejecutar comandos (ver los límites de seguridad más abajo).',
            'El directorio de base de conocimiento `references/` → ❌ **no empaquetado** (pesa mucho). Las rutas `references/...` de la tabla «carga bajo demanda» del cuerpo son solo **texto de sugerencia de consulta del original de arriba**; esos archivos no existen en tu equipo — la habilidad funciona igual, solo que sin ese lote de fascículos.',
          ],
        },
        { type: 'p', text: '**Estrategia de actualización de versiones de las habilidades integradas (sin perder tus cambios)**: cuando una actualización de código trae un cuerpo integrado nuevo, se procede según «lo hayas tocado o no» — si **no modificaste el cuerpo** (solo activar / desactivar / filtrar), **se refresca en silencio** a la versión nueva sin interrumpirte; si **sí lo modificaste** (o cambiaste el origen), **se conserva tu versión** y jamás se sobrescribe, con un aviso en la lista «esta habilidad integrada tiene versión nueva; se conservó tu contenido modificado», y solo si pulsas «Restaurar versión integrada» se sustituye (el estado de activación se conserva).' },
        { type: 'p', text: '**⚠️ Límites de seguridad: las habilidades son inyección pura de prompt y no ejecutan ningún script (también las integradas).** Una habilidad **no puede leer ni escribir archivos, no puede ejecutar comandos, no puede acceder a la red**. Si un paquete de habilidades declara alguno de los 14 campos relacionados con scripts (`scripts` / `exec` / `command` / `run` / `hook` / `bin`, etc., sin distinguir mayúsculas), se **bloquea en la capa de datos** y la UI avisa «campos de script ignorados»; **el contenido de los scripts jamás entra en los registros de almacenamiento ni en el prompt**. La capa de habilidades **no tiene** interruptor «permitir ejecutar scripts» ni lo tendrá — para dar a la IA capacidad real de ejecución usa la extensión de herramientas MCP.' },
        { type: 'p', text: '**La barra de estado en la conversación se eliminó (v3.0.40)**: las habilidades de Nianyu son **inyección pura de prompt** (el cuerpo entra en el prompt del sistema), **no hay eventos de «llamada a funciones» en tiempo de ejecución** y no se ejecuta ningún script. En v3.0.1 se mostraba bajo la burbuja de la IA una barra de estado de inyección de Skill; desde v3.0.40 esa barra y sus textos se borraron por completo y ya no aparece ningún aviso de ese tipo en la conversación. La inyección en sí no se ve afectada: las habilidades activadas y con ámbito coincidente siguen entrando en el prompt del sistema y pueden verse y activarse / desactivarse en la lista de la página de Ajustes.' },
        { type: 'p', text: '**Formato del paquete de habilidades**: un archivo `.md`, o un directorio que contenga `SKILL.md` (**hay que seleccionar el archivo a mano**, no se autolocaliza). La cabecera es un frontmatter YAML (envuelto en `---`) y el cuerpo que le sigue son las instrucciones que se inyectan a la IA:' },
        {
          type: 'ul',
          items: [
            '`name` (obligatorio), `description` (obligatorio, **el único fundamento con el que la IA decide cuándo disparar la habilidad**, describe bien «en qué situaciones toca usarla»), `scope` (`global` / `role` / `chat`, por defecto global), `roleId` (obligatorio con scope=role), `chatKey` (obligatorio con scope=chat, formato `tipo:ID`), `version` (opcional).',
          ],
        },
        {
          type: 'ul',
          items: [
            '**Ámbito y prioridad de conflictos**: global rige en todo; role se vincula a un personaje; chat se vincula a una conversación. En conflicto, **chat > role > global**.',
            '**Punto de inyección (protege la personalidad)**: el bloque de habilidades se inserta **después de la ficha del personaje y antes de las reglas del grupo** (se inyecta tanto en la cadena del chat individual como en la del grupal) — evita que el texto de la habilidad, como «instrucción posterior», pisotee la personalidad del personaje; las restricciones del grupal (hablar solo con una identidad, no hablar por otros) siguen siendo la última barrera. Con la lista vacía no se inyecta nada (ahorro de tokens).',
            '**Importar y gestionar**: «Importar archivo de habilidad» abre el **diálogo de archivos del sistema** (no acepta rutas arbitrarias como parámetro); cada habilidad tiene su interruptor de **activar / desactivar** para silenciarla temporalmente; **importar de nuevo el mismo nombre y ámbito cuenta como actualización por sobrescritura** (la versión puede actualizarse). Las entradas con insignia «Integrada» están en la lista desde la instalación y también se pueden activar / desactivar, borrar y restaurar de un clic; si importaste tú una habilidad con el mismo nombre que una integrada, la integrada **cede el paso** a tu versión y no se inyecta duplicada.',
            '**Validación**: frontmatter ausente / falta name / falta description / scope inválido / falta roleId / falta chatKey / cuerpo vacío / archivo que excede el límite (>60000 caracteres) se rechazan con aviso de error; un cuerpo de más de **20000 caracteres se trunca** con aviso.',
            '**Almacenamiento**: un `skills.json` independiente (directorio userData del proceso principal), **no se escribe en store.json**, para que los recursos de habilidades no contaminen los datos principales del chat; **borrar ese archivo desinstala por completo la capa de habilidades**.',
            '**Aún no soportado**: vista previa del cuerpo de la habilidad, autolocalización de SKILL.md en paquetes de directorio, detección de contradicciones entre habilidades, sobrescribir skills.json en copias de seguridad, cambiar el scope tras importar (hay que borrar y reimportar), y los fascículos `references/` de las habilidades integradas (**se omiten a propósito**: pesan mucho, y Nianyu no ejecuta scripts de habilidades).',
          ],
        },
      ],
    },
    {
      id: 'guide-appearance',
      title: 'Temas y apariencia',
      kw: ['tema', 'apariencia', 'vidrio esmerilado', 'bordes redondeados', 'transparencia', 'cursor', 'fuente', 'theme', 'animaciones', 'efectos', 'control avanzado de animaciones', 'tres niveles', 'activar todo', 'desactivar todo', 'nivel personalizado', 'personalizado', 'grupos', 'por elementos', 'uno a uno', 'nivel', 'resaltado de la introducción', 'máquina de escribir', 'streaming', 'preset', 'tono', 'contraste', 'efectos de sonido'],
      body: [
        { type: 'p', text: 'Varios temas (con fondo personalizado de vidrio esmerilado), fuente / tamaño globales, redondeo y transparencia de burbujas, colores del cuadro de entrada.' },
        { type: 'p', text: '**Cambio de tema más suave (v3.0.71)**: una auditoría completa por pares de todos los tokens que cambian entre temas cerró los dos últimos sin ruta de interpolación — los tokens de radio de esquina `--radius` / `--radius-sm` (Vibrant usa 18px/12px frente a 10px/6px en los demás temas; antes todas las esquinas de los paneles saltaban de golpe al cambiar de tema). Ahora colores, fondos degradados, desenfoque y radio de esquina se interpolan fotograma a fotograma; los cambios rápidos y consecutivos de tema continúan sin costuras desde el estado intermedio actual, y con las animaciones apagadas todo converge al instante.' },
        { type: 'p', text: '**Arrastre de ventanas totalmente fluido (v3.0.71)**: el arrastre de ventanas ahora lo dirige directamente el proceso principal — en el instante en que agarras la barra de título, el proceso principal sondea la posición real del cursor cada 8ms y mueve la ventana por sí mismo (reutilizando el canal de agrupación de fotogramas y limitación existente), sin depender de que el renderer reenvíe los eventos del ratón fotograma a fotograma: la ventana ya no se congela ni salta por más ocupada que esté la interfaz (renderizado de respuestas de IA, animaciones, efectos de cursor). Se detiene al soltar / perder el foco / cancelar el puntero, con una protección de latidos de 300ms contra sesiones descontroladas; la ruta 1:1 del renderer se conserva como respaldo. La ventana principal y la mini comparten la misma corrección, y no hay doble escritura durante la restauración de maximizado por arrastre.' },
        {
          type: 'ul',
          items: [
            'Cursor dinámico (rehecho en v2.3.126): funciona igual en la interfaz principal, la mini ventana y la bola flotante. El glifo se renderiza con DOM y **sigue el puntero con precisión** (la posición del glifo que ves es la posición real del clic, cero retardo); la estela y el **efecto de partículas al arrastrar** se activan por separado; admite **subir una imagen propia** (PNG transparente de ≤128 px) para sustituir el cursor por defecto; el **punto de clic (hotspot)** se guarda como proporción (0~1) y se afina en directo arrastrando el punto rojo en la vista previa; al sacar el ratón de la app, el cursor vuelve a ser el nativo de inmediato, y al entrar vuelve al dinámico. Al pasar el ratón por la bola flotante, la ventana principal / mini cubierta solo oculta su glifo y **el cursor nativo sigue suprimido**: nunca aparecen «cursor dinámico de la bola + cursor nativo de fondo» a la vez (corregido en v3.0.21).',
          ],
        },
        { type: 'p', text: '**Control de animaciones (tres niveles excluyentes: activar todo / desactivar todo / personalizado, rediseñado en v2.3.92)**: los niveles de efectos de «Temas y apariencia» en Ajustes. **El antiguo «interruptor maestro con casillas + exclusión mutua entre control global e individual» se retiró entero**; ahora son tres niveles de opción única.' },
        {
          type: 'ul',
          items: [
            '**Activar todo** (por defecto): se reproducen todas las animaciones y transiciones de la interfaz, sin límite de grupo alguno.',
            '**Desactivar todo**: todas las animaciones apagadas; mejora la fluidez en equipos modestos.',
            '**Personalizado**: solo los grupos marcados abajo reproducen animaciones; los no marcados quedan quietos.',
            '**Solo el nivel «Personalizado» muestra los ajustes avanzados de animación** (15 interruptores de grupo, cada uno con su casilla «Activar» + velocidad independiente); «Activar todo» y «Desactivar todo» no muestran grupos — en esos dos niveles las casillas de grupo no harían nada y solo confundirían.',
            'Cada grupo se puede activar/desactivar y ajustar por separado — por ejemplo, ralentizar o desactivar «Abrir/cerrar panel de búsqueda» sin afectar a los demás grupos.',
            'Los tres niveles son **opción única excluyente**: solo uno rige en cada momento; ya no existe el gesto oculto del que «mover un interruptor cambiaba el modo», ni el estado de «casillas individuales en gris».',
          ],
        },
        { type: 'p', text: '**⚠️ La animación de máquina de escribir del streaming está siempre activada en cualquier nivel (no se puede apagar)**: la revelación palabra a palabra del streaming / falso streaming de las respuestas de la IA **se omitió a propósito como grupo** y **no se apaga en ninguno de los tres niveles** — apagada, el texto aparecería de golpe en bloque y no se percibiría que «se está escribiendo».' },
        { type: 'p', text: '**Los 15 grupos de animación con interruptor individual (visibles solo en el nivel personalizado)**:' },
        {
          type: 'ul',
          items: [
            '① Paneles que se despliegan / se recogen (barra lateral de historia, barra de acciones del mensaje, ir al final) · ② Menú contextual y desplegables (menciones @, desplegable «Más», cajón y fundido de la mini, selector de modelo del chat)',
            '③ Avisos ligeros y banner de actualización (incluidas las tarjetas de notificación de escritorio y su botón de cerrar) · ④ Elementos de la burbuja de mensaje (los tres iconos de IA, el ángulo de cita, la burbuja de error, el plegado, la flecha de la cadena de pensamiento)',
            '⑤ Carga e indicadores de respiración (puntos de «escribiendo», luz de respiración de la generación de imagen, grabando, **los dos estados del temporizador de eventos: normal y urgente**) · ⑥ Barras de progreso · ⑦ Panel de la cola de peticiones · ⑧ Ventana de la bola flotante (**incluidos el arrastre y escalado de la bola y la transición del anillo de progreso del vídeo**)',
            '⑨ Saludo de apertura · ⑩ Cursor personalizado (incluidos **fundido al perder el foco / fundido al ganarlo**) · ⑪ Banner de nodos de historia · ⑫ Temas e interacción general (incluido **el propio deslizador de interruptores**, los globos de ayuda, el resaltado de saltos de Ajustes, las máscaras de arrastre e importación rápida, **el pop-up de eventos aleatorios y su máscara**) · ⑬ Barra de desplazamiento personalizada · ⑭ **Abrir/cerrar panel de búsqueda** (el panel de candidatos de «búsquedas recientes» de Ajustes y la barra de búsqueda de mensajes; abrir y recoger son animaciones lineales) · ⑮ **Resaltado de la introducción para principiantes** (grupo nuevo en v2.3.92): el anillo de foco de la introducción y sus tarjetas. **El anillo de foco es una animación en bucle infinito** y se muestra por defecto al primer arranque; es lo más perceptible, así que es grupo aparte y se puede apagar solo.',
          ],
        },
        { type: 'p', text: '**Completado en v2.3.92**: antes había 18 animaciones fuera de todo grupo (imposibles de apagar); esta versión las incorporó a su grupo y corrigió el selector desalineado del grupo del banner de nodos de historia (estaba registrado un contenedor padre que no participaba en la animación).' },
        { type: 'p', text: '**Mapeo automático tras actualizar (sin intervención manual)**: antiguo «modo de control individual» → **Personalizado**; antiguo interruptor maestro apagado → **Desactivar todo**; el resto → **Activar todo**.' },
        {
          type: 'ul',
          items: [
            '**Alcance**: interfaz principal, mini ventana de chat rápido, bola flotante y ventana de notificaciones de escritorio: **cuatro ventanas** con reglas idénticas, cada una juzga por su cuenta sin interferirse.',
          ],
        },
        { type: 'h', text: 'Tema de vidrio y efectos de sonido' },
        {
          type: 'ul',
          items: [
            '**Tono predefinido del vidrio**: en Ajustes → Temas y apariencia → Fondo de vidrio (vidrio esmerilado / Liquid Aura), a la derecha de «Tono» hay un botón «Restablecer» que vuelve al blanco de fábrica; debajo, una fila de paletas predefinidas (blanco niebla / coral cálido / verde menta / lavanda / rosa melocotón / azul celeste) que cambian el color al pulsar.',
            '**Ajuste automático del contraste del texto**: con tema de vidrio, si el fondo se aclara y el texto no se lee, se oscurece automáticamente la base del vidrio; si aún no basta, el texto se invierte a oscuro; el interruptor está en «Ajustes → Apariencia → Ajuste automático de contraste» (activado por defecto), recalcula al cambiar de tema / fondo / estirar la ventana / abrir menús, y sigue funcionando aunque apagues los efectos.',
            '**Tema de sonido**: en la zona de sonidos de Ajustes se elige arriba el «Tema de sonido» (el clásico por defecto + cinco: Aurora / Cristal / Madera / Burbuja / Carillón, cada uno cubre las 6 clases de pitidos) + «Lingyin» (el antiguo «Personalizado (sonidos locales)», por defecto de fábrica y activado desde v3.0.34; desde v3.0.35, 8 archivos propios del usuario cubren las 6 clases de pitidos, sin retorno al clásico); los ajustes ya guardados de los usuarios veteranos no se sobrescriben. Pulsa el nombre del tema para cambiarlo y oírlo; cada clase de sonido admite importar archivos externos (prioridad: personalización del personaje > archivo externo > paquete de tema > clásico).',
          ],
        },
      ],
    },
    {
      id: 'guide-floatingball',
      title: 'Bola flotante de escritorio',
      kw: ['bola flotante', 'esfera flotante', 'bola', 'floating', 'no leído', 'arrastre'],
      body: [
        { type: 'p', text: 'La bola flotante es una ventana transparente e independiente siempre por encima, para volver a Nianyu en cualquier momento.' },
        {
          type: 'ul',
          items: [
            'Clic izquierdo: muestra la interfaz principal y limpia los no leídos; clic derecho: salir / cerrar por esta vez / interruptor de fijar arriba.',
            'Al pasar el ratón se despliega el panel de chat rápido (fijar arriba / reordenar arrastrando, sincronizado con la principal).',
            '**Dirección de despliegue adaptativa**: con la bola a la izquierda de la pantalla, el panel sale hacia la derecha; a la derecha, hacia la izquierda (igual en vertical); antes de desplegar y durante el arrastre se comprueban los bordes y el panel siempre se ve entero, sin cortes con el borde de la pantalla; recogerse y reabrirse son animaciones lineales.',
            '**Recogerse encoge la ventana**: al recoger el panel, la ventana se encoge hasta envolver solo la bola; la zona original del panel se superpone y escala con otras ventanas sin molestarse.',
            'La insignia de no leídos muestra el número hasta 99, y «99+» por encima; el cursor dinámico coincide con la mini / principal.',
            '**El menú contextual sigue el arrastre**: tras abrir el menú contextual de la bola, si arrastras la bola, el menú la acompaña (al mismo ritmo, sin saltos) y se queda en la nueva posición al soltar.',
            '**El menú contextual se pega al borde sin tapar la bola (corregido en v3.0.35)**: el menú esquiva a la vez la ventana de la bola y la del panel; si la bola toca el borde, sale preferentemente al lado opuesto; si ninguna posición esquiva, elige la de menor solape con la bola y siempre dentro del área visible.',
          ],
        },
      ],
    },
    {
      id: 'guide-characters',
      title: 'Personajes de escritorio (mascotas)',
      kw: ['personajes de escritorio', 'mascota', 'ventana de personaje', 'ilustración', 'live2d', 'vrm', 'glb', '3d', 'paquete de personajes', 'importar personaje', 'bloqueo de clics', 'personaje arriba', 'burbuja', 'comportamiento autónomo', 'escenario de personaje', 'cubism', 'pet', 'chat vinculado', 'frases interactivas', 'generación del modelo', 'sin vincular', 'bola flotante', 'capas'],
      body: [
        { type: 'p', text: '«Personajes de escritorio» pone un personaje en tu escritorio para acompañarte: transparente y siempre encima, arrastrable, con respiración / parpadeo / animaciones de reposo y pequeños paseos; **solo tras vincular un chat** usa el modelo de IA para soltar burbujas de frases divertidas según la personalidad del personaje de esa conversación, y esas frases se pueden ver en la conversación vinculada; con un clic saltas directamente a su conversación.' },
        {
          type: 'ul',
          items: [
            '**De serie en el escritorio (desde v3.0.1)**: el software **viene con los personajes de escritorio activados de fábrica** e incluye un personaje placeholder de dibujo geométrico original, «Xiaonian» (no es ningún personaje comercial ni contiene material de terceros). Al arrancar se ve en el escritorio: se puede arrastrar, pulsar y abrir con clic derecho. Si nunca has añadido personajes, al cargar los datos se añade automáticamente este «Xiaonian» con su ventana de personaje — **no hace falta ninguna operación manual**.',
            '**Activar / desactivar (dos capas de interruptores)**: el «Mostrar en el escritorio» en la parte superior del panel «🐾 Mascotas» es el **interruptor principal** de los personajes de escritorio — al apagarlo se recoge toda la ventana de personajes (se ocultan todos a la vez); también se llega por Ajustes → «Ventana y sistema» → «Personajes de escritorio». Dentro del panel, **cada personaje tiene además su casilla «Mostrar» independiente**, que solo controla si ese personaje aparece en el escritorio, sin afectar al interruptor principal. Así, **un escritorio puede mostrar varios personajes a la vez**: con el interruptor principal activado, aparecen los que tengan la casilla «Mostrar» marcada. Si ya has añadido / borrado personajes o apagado expresamente el interruptor principal, Nianyu no sobrescribe tus ajustes.',
            '**Añadir personajes**: «Añadir personaje placeholder» en el panel añade una figura geométrica original (personaje por defecto, no comercial); «Importar paquete / Importar carpeta» permite traer tu propio material.',
            '**Formatos admitidos**: ilustraciones estáticas (png / jpg / webp / gif), modelos 3D (`.vrm` / `.glb` / `.gltf`), Live2D (`.model3.json` de Cubism 4 y `.model.json` de Cubism 2). También puedes **arrastrar directamente a la ventana** un zip de personaje, archivos de modelo o una carpeta de personaje entera: detecta el archivo de entrada y desempaqueta solo.',
            '**Postura natural de VRM / mirada que sigue / amplitud de movimiento (v3.0.8)**: el VRM importado detecta al cargar el ángulo real de los brazos por huesos y pasa de la T-pose a una postura natural con los brazos caídos unos **15°** (compatible con A-pose y VRM0), y encima se suman respiración, mover la cabeza, balanceo de brazos y demás animaciones de reposo; los ojos y la cabeza siguen al ratón (la ventana de personaje usa el cursor global y el escenario de personaje el ratón de la ventana principal). **El seguimiento con la mirada es una función independiente**: aunque pongas la amplitud de movimiento al **0 %** y el cuerpo quede quieto en la postura natural, los ojos siguen al ratón con normalidad. Cada tarjeta de personaje tiene un **deslizador «Amplitud de movimiento»** (0~100 %, paso 5 %, por defecto 100 %) que solo afecta a las animaciones de reposo del modelo 3D, no al parpadeo / labios / expresiones; en «Ajustes → Temas y apariencia → Ajustes avanzados → Grupos de animación → Ajuste fino de mascotas» hay además **dos sub-interruptores, «Animaciones de reposo» y «La mirada sigue al ratón»**, ambos sujetos al grupo «Animación de mascotas» y a la puerta de los tres niveles de efectos.',
            '**Runtime de Live2D**: el Cubism Core (`live2dcubismcore.min.js`) y el runtime de Cubism 2 (`live2d.min.js`) tienen copyright de Live2D Inc. y no se distribuyen con Nianyu. Consíguelos por tu cuenta en el canal oficial y ponlos en el «directorio de runtimes» (el panel y los Ajustes tienen botón «Abrir directorio»). Si faltan, bajo el personaje se avisa «Falta el Cubism Core» en lugar de mostrar una pantalla en blanco.',
            '**Vincular chat y frases interactivas (desde v3.0.1-beta.9)**: se elige una conversación en la tarjeta y el vínculo queda hecho. **Sin chat vinculado, la mascota no genera ninguna frase**: no salta burbujas de texto proactivo / de reposo / de clic / de arrastre y solo conserva las expresiones sin habla: gestos, movimientos, parpadeo, paseos. **Tras vincular el chat**, la mascota conecta con el modelo de IA y **según la personalidad del personaje de esa conversación** (tarjeta, libro de mundo, memoria y clima actual del diálogo) genera todo tipo de frases cortas divertidas, ya no las cuatro frases fijas de siempre; la generación reutiliza el conducto ya existente de «mensajes proactivos», con intervalo mínimo y límite de concurrencia, así que no llama al modelo sin parar. **Esas frases se ven todas en la conversación**: la frase original del modelo se escribe además como mensaje «el personaje habla por iniciativa propia» en el chat vinculado, visible en la lista de mensajes de la ventana principal y de la mini (la burbuja de la mascota solo recorta la vista, no toca el original). Si el modelo no está configurado, la llamada falla o no hay red, **degrada en silencio**: sin burbuja, sin aviso de error, y jamás disfraza un texto fijo de salida del modelo. Las frases de la mascota son una **función independiente** bajo la autorización explícita de «vincular chat» y **no les afectan el interruptor principal de «Mensajes proactivos» ni los interruptores por chat de Ajustes**: aunque apagues los mensajes proactivos, con el chat vinculado la mascota sigue generando frases a su ritmo limitado; si quieres silencio total, desvincula o apaga «Comportamiento autónomo / burbuja». El clic / el arrastre son retroalimentación inmediata de alta frecuencia y **no disparan peticiones al modelo**, solo gestos, movimientos y sonidos. Con vínculo, **el clic izquierdo sobre el personaje** salta a esa conversación; **sin vínculo** el clic izquierdo solo da retroalimentación y no salta, y el menú contextual sigue funcionando igual.',
            '**Menú contextual**: bloqueo de clics, personaje arriba, vincular / volver al chat, abrir escenario, gestionar personajes, ocultar personaje. Todo el color del menú va con variables de tema y se ha verificado la legibilidad en WCAG AA con las 14 temas y con vidrio esmerilado. «Vincular / volver al chat», «Abrir escenario» y «Gestionar personajes» surten efecto al instante al pulsar: «Abrir escenario» **entra directamente en la vista previa del escenario de ese personaje** (se puede girar, escalar y leer en voz alta) y ya no se queda solo en la lista.',
            '**El menú sigue sirviendo con la interfaz principal cerrada (corregido en v3.0.2)**: aunque cierres la interfaz principal de Nianyu (a la bandeja o cerrando la ventana), «Vincular / volver al chat», «Abrir escenario» y «Gestionar personajes» del menú contextual **vuelven a despertar la interfaz principal** y aterrizan donde toca — ya no pasa que «pulses y no reacciona nada». Antes, con la interfaz destruida, las órdenes de navegación se descartaban sin más; ahora se reconstruye la interfaz y se reenvía la orden, y **funciona al primer clic** (no hace falta pulsar dos veces).',
            '«Gestionar personajes» y «Abrir escenario» cada uno a lo suyo (corregido en v3.0.2): «Gestionar personajes» entra en el **panel de mascotas** (la lista de personajes) y «Abrir escenario» es el que entra en la vista previa del escenario de ese personaje. Antes, si estabas dentro de la vista previa del escenario de un personaje y pulsabas «Gestionar personajes», como el escenario no se cerraba **parecía que seguías en el escenario**; ahora cierra el escenario correctamente y vuelve a la lista.',
            '**El menú contextual tiene animación de apertura y de recogida (nuevo en v3.0.2)**: abrir y recoger el menú son animaciones **lineales** (por defecto 0,20 s linear, ajustable desde v3.0.3 en el ajuste fino de animaciones), y al recogerse primero se reproduce la animación y luego desaparece, sin esfumarse de golpe. La animación obedece al interruptor de efectos de «Temas y apariencia» (con efectos apagados el menú se abre y se cierra al instante, sin residuos).',
            '**Animación de la burbuja de la mascota (ajustado en v3.0.2)**: la burbuja de mensaje sobre la cabeza de la mascota usa una animación de salida **lineal** (0,18 s linear), sujeta al interruptor de efectos.',
            '**Los mensajes nuevos del chat vinculado saltan en tiempo real a la cabeza de la mascota (nuevo en v3.0.2)**: tras vincular el chat, cada vez que **llega un mensaje nuevo** a esa conversación (respuesta de la IA o mensaje tuyo), el contenido **salta en tiempo real a la burbuja sobre la cabeza de la mascota** (se recorta si es muy largo), sin esperar a que la mascota hable por sí sola. Lo que la mascota dice por iniciativa propia sigue saliendo a su propio ritmo, sin duplicarse. Los mensajes de sistema, los de fallo y los de solo imagen no disparan burbuja.',
            '**Arrastrar hasta pegar a los cuatro bordes de la pantalla (corregido en v3.0.1)**: al arrastrar el personaje al borde superior o a los bordes izquierdo / derecho, el cuerpo del personaje **queda pegado al borde** en lugar de chocar contra una invisible «pared de aire» (antes la ventana transparente entera estaba limitada al área de trabajo y, como el personaje solo está en el centro-bajo de la ventana, la mitad superior era intocable y la izquierda quedaba en blanco). Ahora el borde se juzga por el cuerpo del personaje: la parte transparente puede salir de la pantalla y el personaje puede ocupar todo el escritorio. Al soltar se para, sin «suelto el ratón y sigue arrastrando, el personaje persigue el cursor» (hay además un perro guardián que cierra la sesión en casos extremos).',
            '**Ocultar personaje (menú contextual)**: retira **solo ese personaje** del escritorio y le quita automáticamente la casilla «Mostrar» del panel (la casilla se sincroniza en tiempo real con el escritorio, queda desmarcada). El personaje no se borra — vuelve a marcarle «Mostrar» en el panel y regresa al instante. Ojo: «Ocultar personaje» solo actúa sobre el personaje actual y **no toca** el interruptor principal «Mostrar en el escritorio»; los demás personajes marcados siguen en el escritorio, que admite varios a la vez.',
            '**Bloqueo de clics**: bloqueado, el personaje deja pasar por completo los clics del ratón (no tapa las ventanas de debajo); solo se desbloquea desde el panel o el menú contextual — ideal para dejar el personaje aparcado en una esquina.',
            '**Personaje arriba (desde v3.0.1-beta.9)**: con la mascota fijada arriba, está siempre **bajo la bola flotante y por encima de la mini / de las ventanas normales**. En macOS se estratifica por level de Electron: «bola flotante `screen-saver` > mascota `pop-up-menu` > mini `floating`»; **en Windows el level de Electron no entra en el cálculo del Z-order** (todas las ventanas fijadas arriba pertenecen a la misma banda topmost y el orden lo decide el orden de creación / el foco), así que Nianyu usa además `moveTop()` para subir de forma explícita las tres ventanas de la bola flotante al techo de esa capa, lo reafirma en el momento en las rutas clave (crear / cambiar el interruptor de fijado / recuperar) y hace un refuerzo de baja frecuencia cada ~1 s (cubre el caso dinámico de «pulsar la mascota le roba el foco»), sin robar foco ni estorbar el arrastre de la bola ni el cursor único. Antes, al estar ambas en la capa más alta, pasaba que «la mascota tapaba la bola flotante»; ahora el orden sigue correcto al conmutar el interruptor, reactivar la mascota / recuperarla de la bandeja o reconstruir la bola flotante. **Corregido en v3.0.1**: en el instante en que el panel de la bola se despliega o se reanima se reafirma la capa, así la animación de despliegue discurre siempre por encima de la mascota y ya no «salta arriba solo cuando termina de desplegarse». Al desactivar el fijado, la mascota vuelve a la capa de ventana normal. **Este refuerzo del Z-order aún no se ha inspeccionado a ojo en GUI real; se recomienda confirmarlo en una máquina Windows.**',
            '**Escenario de personaje**: «Escenario de personaje» en la tarjeta abre la ventana de vista previa: se puede girar arrastrando y escalar con la rueda; «Di algo» lee con la configuración TTS actual y mueve la boca (3D con la expresión `aa`, Live2D con `ParamMouthOpenY`).',
            '**Deslizador del escenario para el tamaño del modelo (nuevo en v3.0.2, corregido en v3.0.4)**: la vista del escenario añade el **deslizador «Tamaño del modelo»**: arrastrando con el ratón se ajusta el tamaño de forma continua (rango 0,6~5,0 —desde v3.0.10 el 2,0 se abre hasta 500 %—, paso 0,05, idéntico a la rueda del escritorio desde v3.0.3) y a la derecha se ve el porcentaje en vivo; comparte rango y paso con el zoom de rueda, y ambas vías se pueden mezclar cuando quieras. **Corregido en v3.0.4**: antes, al arrastrar ese deslizador la ventana del escenario desaparecía de golpe (la difusión del cambio de escala disparaba la actualización de la captura y ejecutaba por error la rama de cierre); ya se puede ajustar a placer y la ventana se queda abierta.',
            '**Zoom con la rueda del ratón (nuevo en v3.0.1-beta.2, corregido en v3.0.2)**: con el ratón sobre el **cuerpo del personaje** de la mascota, rueda arriba agranda y rueda abajo reduce (rango 0,6~5,0 —desde v3.0.10 el 2,0 se abre hasta 500 %—, paso 0,05); el tamaño se recuerda y se mantiene tras reiniciar. Ojo: solo se dispara «con el ratón encima del personaje»; sobre la burbuja o el vacío no escala. **Corregido en v3.0.2**: antes el valor se guardaba, pero **la imagen no cambiaba** — la variable de escala se escribía en el contenedor interior del personaje mientras la transformación real ocurría en el exterior, que siempre leía el valor por defecto. Ahora la variable vive en la capa que de verdad aplica la transformación y **el zoom con rueda se ve a simple vista**.',
            '**Ventana ceñida al cuerpo del personaje y zoom sin saltos (refactor de v3.0.12, fin del temblequeo en v3.0.14)**: el personaje pasa a **renderizarse 1:1 a su tamaño real**, **el menú contextual aparece a la derecha del cursor del clic derecho y centrado en vertical sobre el cursor** (se voltea solo al tocar el borde, no se mueve con el zoom), y la burbuja sube con la altura del personaje (ya no se solapa con el personaje ampliado). **Desde v3.0.14 la ventana toma de una vez su tamaño máximo (unos 1100×1332) al crearse y ya no cambia de tamaño ni de posición nunca** — el zoom solo altera el tamaño de renderizado del cuerpo; el punto de los pies queda clavado por el `bottom:10px`, así que durante todo el zoom **cero saltos de ventana, cero parpadeos, cero tirones**; el viejo «cambiar la ventana por cada escalón» y los «dos grandes saltos» de v3.0.13 al empezar / terminar el gesto se eliminaron por completo. La posición del menú contextual se fija con el cursor en el momento del clic derecho, **clavada a su derecha con volteo automático en los bordes**, sin correr con el zoom ni volar al otro lado de la pantalla. **Se guarda solo 180 ms después de soltar**. Los ajustes de posición y tamaño ya existentes no necesitan migración.',
            {
              text: '**Frecuencia de hablar por iniciativa propia ajustable (nuevo en v3.0.3, mejorado en v3.0.5)**: en la tarjeta de personaje, la fila «Hablar por su cuenta» tiene tres formas de introducir el valor, **deslizador + caja numérica + unidad de tiempo**, y puedes usar cualquiera.',
              sub: [
                '**Unidades**: minutos / horas / días (sin segunda). En minutos, 0~60 mensajes / min; en horas, 0~3600 mensajes / h; en días, 0~86400 mensajes / día. **Desde v3.0.5 la unidad se recuerda por personaje** — si la pones en «días», al cerrar y reabrir el panel, e incluso tras reiniciar el software, sigue en «días», sin volver a «minutos».',
                '**Caja numérica (nueva en v3.0.5)**: para escribir un valor exacto, teclea directo en la caja; surte efecto al perder el foco o pulsar Enter. Vaciar la caja **no** pone la frecuencia a 0 (eso sería apagar el hablar por su cuenta a escondidas), sino que vuelve al valor anterior; un valor fuera de rango se recorta automáticamente al tope de la unidad actual.',
                '**Sincronía bidireccional**: arrastras el deslizador y la caja cambia; tecleas un número y el deslizador se mueve; al cambiar de unidad el valor se convierte solo (por ejemplo, 2 mensajes / min = 120 mensajes / h).',
                '0 = no habla por iniciativa ninguna (ni siquiera se crea el temporizador). El valor del deslizador **es la velocidad objetivo real** y ninguna cadencia fija la rebaja a escondidas. Al pasar de 20 mensajes / min el número se tiñe de color de aviso y aparece una nota del coste de llamadas al modelo.',
                'Si con una unidad no llega a 1 mensaje (por ejemplo, 1 mensaje / día con la unidad «minutos»), se muestra claramente «**menos de 1 mensaje / minuto**», ya sin el espejismo de «0 mensajes / minuto».',
              ],
            },
            '**Animación del menú contextual visible y ajustable (v3.0.3; corregido en v3.0.5 la animación muerta)**: la duración por defecto pasó de 0,14 s a **0,20 s** con más recorrido (`scale 0.96→1` + desplazamiento). **Corregido en v3.0.5 (tercer aviso del usuario, confirmado a nivel de render)**: la causa raíz era el `prefers-reduced-motion` que se activa al apagar «Ajustes → Accesibilidad → Efectos visuales → Animaciones» en el sistema — v3.0.4 lo bajaba a 0,01 ms, que a simple vista sigue siendo igual que sin animación. Ahora el menú y la burbuja **salieron por completo de esa media query** (solo las animaciones en bucle infinito de respiración / paseo siguen apagándose), así que con el «reducir movimiento» del sistema activado ya se ven la salida y la recogida lineales; al pulsar un elemento del menú, **primero se reproduce la animación de recogida y después se ejecuta la acción**. En «Ajustes → Temas y apariencia → Ajustes avanzados → Grupos de animación → Ajuste fino de mascotas» se ajustan por separado la duración del menú, la de la burbuja y la base de permanencia de la burbuja (por defecto 3 s) / el añadido por cada 20 caracteres (por defecto 1 s) / el tope (por defecto 10 s): 5 deslizadores, visibles solo en el nivel «Personalizado»; con el grupo «Animación de mascotas» apagado, este bloque aparece en gris con su explicación.',
            '**La burbuja tiene animación de recogida y su duración va por caracteres (v3.0.3; confirmada visible en v3.0.5)**: la burbuja de la mascota ahora anima **salida + permanencia + recogida** (todo lineal). La permanencia se calcula por los caracteres del texto mostrado: hasta 20 caracteres, 3 segundos; un segundo más por cada 20 de más, con tope de 10 s (los tres parámetros son ajustables). Un mensaje nuevo interrumpe la burbuja vieja y reinicia la animación; el texto largo se corta por puntos de código, sin partir ningún emoji por la mitad.',
            '**El escenario y el escritorio se sincronizan en ambos sentidos y el zoom deja de ser borroso (v3.0.3; reescritura de un solo canal en v3.0.12)**: al mover el deslizador «Tamaño del modelo» del escenario o hacer zoom con la rueda, el personaje del escritorio **se agranda o reduce en sincronía** (desde v3.0.12 la sincronía ocurre **una sola vez al soltar / confirmar** y, durante el arrastre, la mascota ya no sigue en vivo — es el precio necesario para eliminar el temblequeo de doble canal); al revés, al hacer zoom con la rueda en el escritorio, el deslizador del escenario se actualiza también. El zoom del escenario ya no es borroso — el render se remuestrea al tamaño final (la resolución de render 3D / Live2D sube con el zoom), la misma ruta de nitidez que la mascota del escritorio. El rango de zoom queda unificado en **0,6~5,0** (desde v3.0.10 el 2,0 se abre hasta 500 %). **Otra corrección de v3.0.12**: tras ampliar en el escenario se recortaba arriba / a la izquierda y no se podía hacer scroll — el contenedor de scroll pasa a centrarse con seguridad y hasta a 5× se alcanza el borde, sin parpadeos al arrastrar. **Otra de v3.0.13**: tras ampliar y girar, también se puede hacer scroll hasta la coronilla y los pies, y el modelo no se dibuja fuera del escenario.',
            '**Procedencia del material**: importa solo modelos con licencia propia o de uso comercial. Nianyu no trae personajes, texturas ni audios de terceros; el material importado se renderiza solo en local y nunca se sube.',
          ],
        },
      ],
    },
    {
      id: 'guide-sidebar',
      title: 'Plegado de la barra lateral de chats',
      kw: ['barra lateral', 'plegado', 'recoger', 'restaurar', 'chat a pantalla completa'],
      body: [
        { type: 'p', text: 'El botón ««» de la cabecera de la lista de chats recoge la lista de conversaciones y deja el área de chat a página completa.' },
        {
          type: 'ul',
          items: [
            'Recogida la lista, al pie de la columna de iconos de navegación de la izquierda (bajo el icono de Ajustes) aparece el botón «›» para restaurar.',
          ],
        },
      ],
    },
    {
      id: 'guide-launch',
      title: 'Inicio automático al arrancar',
      kw: ['arranque', 'autoinicio', 'inicio', 'launch', 'boot'],
      body: [
        { type: 'p', text: 'Interruptor «Inicio automático al arrancar» en «Ajustes → General» (activado por defecto).' },
        {
          type: 'ul',
          items: [
            'Nianyu arranca solo tras iniciar sesión en el sistema; si lo desactivas, hay que abrirlo a mano.',
          ],
        },
      ],
    },
    {
      id: 'guide-stats',
      title: 'Interfaz de estadísticas',
      kw: ['estadísticas', 'token', 'consumo', 'stats', 'vínculo', 'gráfico circular', 'favorito', 'afinidad', 'compañía', 'estimación', 'faltante', 'archivado', 'origen', 'etapa de la relación', 'diario grupal'],
      body: [
        { type: 'p', text: '«📊 Estadísticas» a la izquierda resume el consumo de Tokens y las estadísticas de personajes. Las cuatro vistas (global / personaje / modelo / por mensaje) derivan del mismo libro mayor de Tokens, con el mismo criterio.' },
        {
          type: 'ul',
          items: [
            'Bloque de personajes: valor del vínculo + etiqueta de categoría de relación. El vínculo (0~1000, un nivel cada 100 puntos) entra en el prompt del chat como «etapa de relación a largo plazo», en pie de igualdad con la afinidad actual y el ánimo, sin pisarse entre sí; al llegar el vínculo a 100, la barra de progreso del pop-up se llena y sube a Lv.2.',
            '**Contexto del diario grupal acotado (v3.0.40)**: en el chat grupal se inyectan como máximo 8 entradas / 1600 caracteres de comentarios y resúmenes del diario según el alcance visible por personaje, 2 por entrada como máximo, ordenados por fecha con prioridad a las recientes y de forma estable; el chat individual sigue funcionando por mención bajo demanda, sin cambios.',
            'Ranking de llamadas por modelo de chat: ordena por Tokens acumulados por modelo, **incluye todos los modelos y el histórico ya archivado** (tras deshabilitar o borrar un modelo, su histórico conserva la atribución; las llamadas internas también cuentan en el uso real).',
            '**Desglose por origen (v3.0.38)**: la página de estadísticas muestra las proporciones en cinco clases — real (api) / total de pasarela (gateway_total) / estimado (estimated) / faltante (missing) / histórico (legacy) — y aparte dos cubos: «sin atribuir (llamadas internas, incluidas en el total acumulado de Tokens)» y «archivado (no cuenta en las estadísticas actuales)».',
            '**Marca de origen por mensaje**: tras los Tokens de cada mensaje se indica su origen — real directo, estimado `~N (estimado)`, faltante `—`, histórico `(histórico)`; igual en la ventana principal que en la mini.',
            '**Criterio de borrado**: al borrar un chat, su contabilidad pasa al archivo y el historial de llamadas por modelo se conserva (incluido el archivado); el total acumulado de Tokens y las estadísticas de personajes / roles disminuyen; la copia de seguridad exporta los registros de Token y, al importarla, las estadísticas se recuperan.',
          ],
        },
        { type: 'h', text: 'Gráfico circular de Tokens y tu personaje favorito' },
        {
          type: 'ul',
          items: [
            '**Gráfico circular de Tokens**: muestra por personaje la proporción de consumo de Tokens; lo que baja del 10 % se agrupa en «Otros»; pulsa el gráfico para ver la lista completa; la paleta cambia con el tema. Al entrar en la interfaz de estadísticas se despliega una sola vez y solo se reanima cuando los Tokens cambian de verdad (cuando chateas).',
            '**Tu personaje favorito**: la tarjeta más arriba y con el mayor peso visual de la interfaz de estadísticas; muestra nombre, avatar, tiempo de compañía, sexo, Tokens y firma personal. Pulsa el ✎ de la esquina superior derecha para editar: profesión / personalidad / aficiones / nacionalidad / estudios / plato favorito (≤60 caracteres cada uno), sexo (masculino / femenino / sin elegir) y firma (varias líneas, ≤120 caracteres); solo surte efecto al pulsar «Guardar», y cambiar de personaje limpia estos campos. Sin configurar, se ve un gran signo más: púlsalo para elegir a quién destacar. La capa de elección muestra 5 personajes por pantalla y admite rueda del ratón o arrastrar la barra lateral para ver más.',
            '**Ranking de afinidad / tiempo de compañía**: a igual afinidad gana el de más tiempo de compañía; a igualdad de ambos, orden alfabético; la interfaz principal solo muestra los cinco primeros, entra para ver todos.',
          ],
        },
      ],
    },
    {
      id: 'guide-search',
      title: 'Búsqueda en Ajustes y navegación a páginas secundarias',
      kw: ['búsqueda', 'buscar', 'ajustes', 'search', 'página secundaria', 'volver'],
      body: [
        { type: 'p', text: 'El buscador de la parte superior de Ajustes cubre todos los ajustes (incluidas las entradas dentro de la página secundaria de gestión de modelos).' },
        {
          type: 'ul',
          items: [
            'Los candidatos se ordenan por relevancia y el acierto se resalta; al pulsar / dar Enter se entra en la página secundaria correspondiente, se desplaza y resalta el ajuste.',
            '**Búsquedas recientes (corregido en v3.0.35)**: al enfocar con el campo vacío se muestran las 5 últimas búsquedas; al pulsar una, la palabra entra en el campo, el panel de candidatos se mantiene estable y con Enter se salta, sin «asomarse y replegarse». La causa raíz era que el mousedown de la entrada histórica burbujeaba y disparaba el cierre por clic externo del panel recién montado; ya se detiene la burbuja; la defensa original de 150 ms de retardo al perder foco cancelable se conserva.',
            'El botón de volver de las páginas secundarias de fuentes / tarjetas de personaje / gestión de modelos queda fijo a la derecha del nombre de la página; pulsar de nuevo el icono «Ajustes» de la izquierda regresa directo a la página principal de Ajustes.',
          ],
        },
      ],
    },
    {
      id: 'guide-model-compat',
      title: 'Compatibilidad de modelos de personajes de escritorio (VRM / GLB / Live2D)',
      kw: ['vrm', 'glb', 'gltf', 'modelo', '3d', 'live2d', 'cubism', 'ilustración', 'svg', 'paquete comprimido', 'zip', 'nombre de archivo en chino', 'japonés', 'borroso', 'sin moverse', 'parpadeo', 'respiración'],
      body: [
        { type: 'p', text: 'Desde v3.0.6, los personajes de escritorio mejoraron de forma sistemática la compatibilidad con los paquetes de modelos más comunes.' },
        {
          type: 'ul',
          items: [
            '**El VRM se mueve**: el personaje VRM importado tiene en el escritorio **un vaivén de respiración evidente (el pecho se infla al inhalar), giro y cabeceo de la cabeza, balanceo natural de los dos brazos, pequeños desplazamientos del centro de gravedad y parpadeo natural** (mejorado en v3.0.7: en v3.0.6 la amplitud era tan pequeña que apenas quedaba el parpadeo) — sin depender de animaciones del propio modelo ni de texturas fijas. Las expresiones y la boca se ajustan a los nombres de expresión que el modelo soporta de verdad, incluidos los nombres no estándar tipo «Blink / Joy / Angry» del viejo VRM0.',
            '**El escritorio ya no es borroso (v3.0.6; desde v3.0.12, render 1:1)**: la versión antigua renderizaba con sobremuestreo de ≥1,5×; desde v3.0.12 el personaje se dibuja en una caja de layout 1:1, la ventana física crece y el multiplicador de resolución de render se mantiene en 1 (pr=dpr, es decir, 1:1 con la pantalla), sin volver a asignar el framebuffer en cada escalón de zoom — por eso es nítido y sin parpadeos.',
            '**Formatos y codificación**: admite VRM 0.x / 1.0, GLB / GLTF, Live2D Cubism 4 / 2, ilustraciones PNG / JPG / WebP / GIF / APNG / AVIF / SVG; dentro de un zip, los nombres de archivo en chino (GBK) y japonés (Shift_JIS / CP932) se reconocen bien y las texturas no se pierden. Arrastrar un solo archivo `.model3.json`, `.model.json` o una imagen también importa correctamente. Los GLB con varias animaciones eligen solo el tramo de reposo / bucle; **desde v3.0.34 se puede rellenar `idleClip`** para fijar con precisión el tramo de animación de reposo; si no acierta, se conserva la reserva original.',
            '**Marcas de capacidad y mejoras de compatibilidad (v3.0.34 / v3.0.36)**: el panel de personajes se anota por la extensión de entrada — GIF / APNG «reproducción en bucle, sin pausa ni control de fotogramas», SVG «scripts desactivados, normalmente estático». Desde v3.0.36 hay secuencia de fotogramas, FBX / OBJ / DAE / USDZ, GLB con máquina de estados multi-animación, motion activo de Live2D, clip propio de VRM y sandbox de scripts con permiso por personaje y apagado por defecto (ver la sección 65).',
            '**Aún no admitido**: FBX / OBJ / DAE / BLEND / USDZ (se avisa con claridad, sin cuelgues ni pantallas en blanco); Live2D exige traer por tu cuenta Cubism Core / runtime; tope de 800 MB por paquete y máximo 8 niveles de directorios escaneados.',
          ],
        },
      ],
    },
    {
      id: 'guide-about',
      title: 'Acerca de Nianyu (eslogan / versión / GitHub)',
      kw: ['acerca de', 'Nianyu', 'versión', 'autor', 'Qianfang', 'github', 'eslogan', 'todo se puede conversar', 'los sentimientos encuentran su eco'],
      body: [
        { type: 'p', text: 'Se abre desde «Ayuda → Acerca de Nianyu» o desde el pie de Ajustes. Tras el rediseño de v3.0.4, el texto solo conserva **«Todo se puede conversar; los sentimientos encuentran su eco»** — la antigua autopresentación larga se eliminó; **v3.0.5** quitó el borde y el fondo del eslogan y la frase ya no lleva punto final.' },
        {
          type: 'ul',
          items: [
            'La página tiene como visual principal el Logo de la marca + línea de énfasis respirante + tarjeta del eslogan; debajo se muestran el autor **Qianfang** y la **insignia del número de versión** vigente.',
            'Hay un **botón de GitHub** que abre directamente la página del proyecto https://github.com/qufang888/Nianyu-Chat (si el enlace externo falla, se degrada en silencio sin afectar a la ventana).',
            'Todo el color pasa por variables de tema, legible en los 14 temas; la animación de la línea de énfasis obedece al interruptor de efectos de Ajustes y se degrada a estática con el «reducir movimiento» del sistema.',
            '**Corregido en v3.0.5**: la ventana Acerca de es una máscara a pantalla completa; antes, estando abierta, usar el menú contextual de la mascota para «Vincular conversación / Abrir escenario / Gestionar personajes» «no hacía nada» (la máscara bloqueaba la interfaz); ahora esas tres acciones cierran solas la ventana Acerca de y saltan correctamente.',
          ],
        },
      ],
    },
    {
      id: 'guide-update',
      title: 'Actualización del software (comprobación automática / descarga del instalador)',
      kw: ['actualizar', 'actualización', 'versión', 'comprobar actualizaciones', 'actualización automática', 'descargar actualización', 'github', 'update', 'upgrade', 'version', 'release'],
      body: [
        { type: 'p', text: 'Nianyu comprueba nuevas versiones por su cuenta y puede descargar el instalador directamente desde GitHub.' },
        {
          type: 'ul',
          items: [
            'Comprobación automática: una vez unos 8 segundos tras el arranque (se puede desactivar en Ajustes) y luego cada 6 horas; solo lee el número de versión en GitHub, no sube datos de tu equipo.',
            'Aviso: al encontrar una versión nueva aparece una barra en la parte superior del chat (número de versión + descargar / abrir página de lanzamientos / × ignorar esta versión); el × solo ignora esa versión y las nuevas vuelven a avisar. Desde v2.3.48, además, la interfaz principal muestra un pop-up de actualización (una sola vez por versión; la comprobación manual no lo dispara), y en Ajustes se puede apagar el aviso para siempre (ya no aparece ni pop-up ni barra; la comprobación manual no se ve afectada).',
            'Descarga: el instalador se baja en streaming a la carpeta «Descargas» del sistema (primero escribe un temporal .part y luego lo renombra), con porcentaje y tamaño recibido en curso; con «Descargar automáticamente al descubrir una versión nueva» empieza solo.',
            'Instalación: terminada la descarga puedes «Abrir la carpeta» o «Instalar ahora y salir» (llama al instalador del sistema y Nianyu sale después, para no bloquear el archivo).',
            'Ruta en Ajustes: Ajustes → General → «Actualización del software»; incluye la versión actual, comprobar actualizaciones, los accesos de descarga / instalación y tres interruptores: «Comprobar actualizaciones al arrancar» (activado por defecto), «Descargar automáticamente al descubrir una versión nueva» (desactivado por defecto) y «Silenciar avisos de actualización» (desactivado por defecto).',
          ],
        },
      ],
    },
    {
      id: 'guide-backup',
      title: 'Copia de seguridad y restauración de datos',
      kw: ['copia de seguridad', 'restaurar', 'datos', 'backup', 'restablecer', 'ruta', 'registro'],
      body: [
        { type: 'p', text: 'Los datos de Nianyu se guardan en local y puedes hacer copias de seguridad y restaurarlas a mano.' },
        {
          type: 'ul',
          items: [
            '**Nuevo sistema de copias en v3.0.67**: arriba en Ajustes → Copia y restauración, «Formato de copia nueva» ofrece dos opciones — (1) **Copia portátil (predeterminada, recomendada)**: cifrada con la clave integrada (clave única derivada de una sal aleatoria por archivo); créala en el PC A, cópiala al PC B y suéltala en la ventana de Nianyu (o pulsa «Importar copia» en el asistente inicial / ajustes) y confirma una vez para restaurar — **sin contraseña ni archivo de clave**; (2) **Copia segura (contraseña)**: genera una contraseña de un solo uso de 24 caracteres que se muestra una sola vez; restaurar en otro PC la exige. Ambas son cifrados AES-256-GCM completos que las herramientas comunes no pueden abrir. El límite de la copia portátil es que cualquiera que tenga Nianyu y el archivo puede restaurarla; usa la copia segura si necesitas evitarlo. Tanto los ajustes como el asistente inicial tienen botones «Convertir a portátil» y «Convertir a segura»: ZIP antiguo en texto plano, v2 segura y v3 portátil **se convierten entre sí** (se guarda un archivo nuevo, el original no se toca; el ZIP antiguo también se restaura directamente; v2→v3 pide la contraseña original, v3→v2 muestra una contraseña nueva).',
            'En los ajustes de «Copia de seguridad» puedes crear / restaurar copias o exportar un paquete comprimido; admite directorio de datos y directorio de copias por defecto personalizados.',
            'Desde v3.0.19 se crean copias portátiles v2: el software genera una contraseña de un solo uso de 24 caracteres, que se muestra una sola vez en un pop-up dibujado por la propia app (se puede copiar); al cerrarlo ya no se puede consultar y, si se olvida, no hay recuperación; la clave derivada de la contraseña solo envuelve la clave maestra — dentro del paquete nianyu-master.key nunca va desnudo, y para cambiar de equipo basta la contraseña.',
            'La copia v2 es un estado completo: todo el directorio de datos (personajes, sesiones e historiales de chat, imágenes / vídeos de mensajes, memoria, Momentos, diario con comentarios y resúmenes, nodos de historia, todos los ajustes y las API Key de modelos) + userData/skills.json y el directorio de habilidades + proactive-nhpp.json + custom-sounds/ + character-runtime/; dentro del contenedor se separa en data/ y userdata/.',
            'Las configuraciones locales de la máquina — path-config.json, custom-data-path.txt, nianyu-master.key, tts-cache y .nyenc.tmp — no entran en el paquete ni se sobrescriben: tras cambiar de equipo las conserva la máquina nueva.',
            'Entrada de restauración: elige el archivo en la página de Ajustes o arrastra el .NY directamente a la ventana principal / a la mini de compañía (los demás tipos siguen por la importación rápida original). En v2 primero lee la versión sin contraseña; si es demasiado alta pide confirmación con su propio pop-up y luego pide la contraseña de un solo uso para restaurar todo y reiniciar; contraseña equivocada o paquete manipulado solo da error en el sitio: datos intactos y sin reiniciar.',
            'El .NY v1 (v3.0.18 y anteriores) se restaura en la misma máquina con la clave local, y para pasar de equipo hay que copiar nianyu-master.key; el zip antiguo en claro se puede restaurar directamente y lo que produce el conversador sigue siendo v1, que también exige la clave entre máquinas. Solo la v2 promete consistencia completa.',
            'El nombre del archivo de copia incluye la versión del software al crearla: NianyuBackup_v3.0.19_20261125_163045_123ab9c.ny; del zip antiguo en claro también puedes usar «Convertir copia ZIP antigua» para generar un _converted.ny en el mismo directorio, sin modificar el ZIP original.',
            'Al restaurar una copia creada por una versión más reciente del software, primero aparece un aviso de «puede ser incompatible» con la recomendación de actualizar antes; solo tras confirmar continúa (las copias viejas sin manifiesto de versión no avisan).',
            '«Restablecer ajustes» solo vacía la configuración; «Borrar todos los datos» vacía todos los datos locales: úsalo con cuidado.',
            'El registro de errores se consulta y exporta en Ajustes; el pop-up de errores del modelo da la causa y la solución en el idioma vigente.',
            '**Exportación por tipo de datos (nueva en v3.0.1-beta.2)**: tarjetas de personaje / libros de mundo / reglas / memoria / historiales de chat se pueden exportar por separado en cada interfaz como JSON compatible con SillyTavern — hay accesos en el editor de personajes, el editor de libros de mundo, el editor de reglas (una entrada) y la página «Reglas» de la Biblioteca (todas), el panel de memoria y el menú «⋯» del chat: cómodo para llevar los datos a software de terceros o archivarlos en local.',
          ],
        },
      ],
    },
    {
      id: 'guide-stories',
      title: 'Barra lateral de nodos de historia (posición del primer fotograma / pop anclado al icono)',
      kw: ['nodos de historia', 'línea de historia', 'barra lateral', 'línea divisoria', 'primer fotograma', 'teletransporte', 'pop', 'anclaje al icono', 'memoria de posición', 'stories', 'arrastre', 'animación'],
      body: [
        { type: 'p', text: 'Al activar «Línea de historia» en el menú «Otras acciones» del chat, a la **izquierda** del chat aparece el icono «Nodos de historia»; con clic derecho en cualquier mensaje lo «marcas como nodo de historia», y al pasar el ratón por el icono se despliega la barra lateral con la lista completa de nodos (un clic salta al mensaje correspondiente).' },
        {
          type: 'ul',
          items: [
            '**El primer fotograma ya está bajo la línea divisoria (v3.0.1-beta.11)**: en arranque en frío, al abrir el software, al cambiar de chat o al abrir la mini, el icono **aparece en su primer fotograma clavado bajo la línea divisoria (entre la barra de chat y la mini superior de mensajes proactivos / vínculo + la barra de voz TTS)**; nunca se pinta a caballo sobre la línea ni se teletransporta hacia abajo al pasar el ratón o pulsar. Antes, como la barra se renderizaba condicionada al resultado asíncrono y el límite del primer fotograma no estaba fijado, el icono se dibujaba primero sobre la línea y saltaba a su sitio solo tras la primera interacción.',
            '**Pop desde el icono (v3.0.1-beta.11)**: el panel usa el mismo estilo que el de la cola de peticiones, con **el icono de nodos de historia como ancla** para un pequeño escalado + fundido de entrada (`transform-origin` clavado al lado del icono, `scale(0.92) → 1` + `opacity 0 → 1`), sin aquel deslizamiento de larga distancia desde el fondo. El eje de escala queda en el lado del icono y, al recogerse, se pliega hacia el icono con fundido de salida, **sin quedarse jamás a caballo sobre el icono**; la amplitud de escala es leve, no es «primero diminuto y luego grande».',
            '**Memoria de posición**: la posición vertical ajustada arrastrando el interruptor arriba y abajo sigue recordándose (`storiesDockTop`) y no se restablece al cambiar de chat / abrir uno nuevo; **la posición recordada ya participa en el posicionamiento del primer fotograma** (la ventana principal y la mini la leen unificadas desde Ajustes), ya no se inyecta de forma asíncrona tras el render y, en la ruta normal de arranque, no hay segundo salto; solo en el caso extremo de que la lectura de Ajustes llegue más tarde que la barra lista, se corrige una vez antes del paint entre dos posiciones legítimas (ambas bajo la línea divisoria) y la posición final es siempre correcta, jamás vuelve al medio de la línea; los límites superior e inferior se calculan de forma dinámica según los hitos de la interfaz: arriba se detiene bajo la línea base de la fila «mensajes proactivos / vínculo» y abajo por encima de la fila superior de iconos sobre el cuadro de entrada.',
            '**Intención de hover**: si al desplegarse por hover nunca entras en el panel, se recoge solo a los 1,5 segundos; en cuanto entras en el panel, se mantiene desplegado y se recoge al instante al salir de la barra; durante el arrastre y la edición del nombre jamás se recoge solo.',
            '**Interruptor de efectos**: las animaciones de pop / recogida obedecen al interruptor de tres niveles de «Temas y apariencia → Efectos», dentro del grupo **«① Paneles que se despliegan / se recogen»** de los ajustes avanzados de animación, con interruptor propio; el multiplicador de «velocidad de efectos» también rige (duración × multiplicador). La ventana principal y la mini se comportan exactamente igual.',
          ],
        },
      ],
    },
    {
      id: 'guide-queue',
      title: 'Cola de peticiones (visualización de la cola QPS)',
      kw: ['cola', 'hacer fila', 'qps', 'límite de velocidad', 'queue', 'pegado al borde', 'reordenar', 'cuenta atrás'],
      body: [
        { type: 'p', text: 'En el borde derecho de la interfaz principal hay un icono pegado al borde que muestra en tiempo real la cola de peticiones QPS de cada modelo (v2.3.46).' },
        {
          type: 'ul',
          items: [
            'Icono pegado al borde: por defecto en el borde derecho de la interfaz principal, **solo se puede arrastrar hacia arriba y abajo por ese borde** para ajustar la posición (se recuerda automáticamente); muestra 🕒 y una insignia con el total en cola, semitransparente cuando no hay cola.',
            'Al pulsar el icono se despliega el panel completo de la cola (**animación lineal**); otra pulsación en el icono o el × lo recogen; **si el ratón abandona el panel, se encoge solo 1,5 segundos después** (vuelve y se cancela al momento), con transiciones tanto al abrir como al recoger.',
            'Las colas de distintos modelos se **muestran por páginas**, sin interferirse y con cronómetros separados.',
            'Reordenación manual: **arrastra las entradas** o usa ↑↓ para ajustar el orden de envío; el proceso principal deja pasar en el nuevo orden; la cabecera en cuenta atrás se muestra como «en cuenta atrás» y queda bloqueada, sin mover.',
            'La mini y la bola flotante no ofrecen este panel, pero sus peticiones hacen la misma fila.',
          ],
        },
      ],
    },
    {
      id: 'guide-diary',
      title: 'Diario (identidad actual y visibilidad para la IA)',
      kw: ['diario', 'identidad actual', 'visible', 'comentarios', 'resumen', 'búsqueda', 'etiquetas', 'historial', 'diary', 'journal', 'privacy', 'search'],
      body: [
        {
          type: 'ul',
          items: [
            'El 📔 Diario de la barra lateral lleva a la página del diario. Arriba se muestra «Identidad actual (nombre)», que por defecto sigue la identidad en uso en «Ajustes → Mi tarjeta de personaje»; con el desplegable «Identidad del diario» de al lado también puedes cambiar temporalmente en esta página a cualquier identidad propia (v3.0.23). El cambio solo vale durante esta sesión de la página del diario: al reiniciar o al irte y volver regresa a la «Identidad actual», sin tocar los Ajustes; cambiar limpia los borradores sin guardar para no escribir en la identidad equivocada. El diario antiguo (incluido el que deja una identidad borrada) se atribuye automáticamente a la identidad actual, conservando cuerpo, comentarios de la IA y resúmenes.',
            'Sin identidad propia se avisa «Crea primero una identidad para escribir el diario» y «Ir a crear identidad en Ajustes» salta a la sección de identidades de Ajustes resaltándola. El fondo del diario usa el color del tema opaco y, al maximizar, el editor y el cuadro de cuerpo llenan la zona principal (v3.0.23); la paleta comparte los mismos «ajustes de aspecto del cuadro de entrada» que el chat.',
            'Un diario nuevo se crea con «Permitir comentarios de IA» apagado y personajes visibles vacíos: el cuerpo solo se guarda en local, sin red, sin entrar en contexto de IA, en resúmenes ni en memoria: un diario normal y corriente.',
            '«Permitir comentarios de IA» y «Personajes visibles» van en serie: con el interruptor principal apagado, la zona de marcado aparece entera en gris y con el rótulo «🔒 Solo local · invisible para la IA»; aunque marques, no surte efecto.',
            'Con el interruptor principal encendido puedes marcar, entrada por entrada, qué personajes de IA ven el diario (con seleccionar todo / vaciar). Al guardar con lista no vacía se genera automáticamente un comentario por cada personaje de la lista; también puedes pulsar «Dejar que la IA comente de nuevo» para regenerarlo a mano. El comentario se ajusta a la personalidad de ese personaje, su ánimo actual y su afinidad: con afinidad alta y ánimo positivo es cálido y empático; con afinidad baja o ánimo negativo quizá no comenta o lo hace con pinchos — ambos son resultados legítimos.',
            'En Ajustes, «La IA resume el diario automáticamente» viene apagado por defecto; en la página del diario puedes pulsar a mano «Dejar que la IA resuma esta entrada». Los resúmenes se guardan por personaje en una colección independiente de la memoria del chat.',
            'Las conversaciones posteriores solo inyectan el resumen de esa entrada cuando mencionas el diario (dices el título, o «este / aquel diario», «en el diario…»); el cuerpo del diario nunca entra en la conversación.',
            '(v3.0.24) La lista de personajes visibles pasa a ser una zona de desplazamiento independiente de 240 px de alto, con «seleccionar todo / vaciar» fijados arriba y el nombre completo al mantener el puntero sobre nombres largos; por muchos personajes que haya, no revienta el editor del diario.',
            '(v3.0.24) La hora de los comentarios se configura por personaje en «Ajustes → Diario y privacidad → Ajustes de la hora de comentarios»: en modo normal, aleatoria dentro del tramo, unos minutos tras guardar o una hora fija diaria; el modo NHPP usa su propio archivo de estado del diario y no afecta a los mensajes proactivos del chat. Los personajes sin configurar comentan en cuanto guardas.',
            '(v3.0.24) Bajo un comentario se puede responder y mantener varias rondas: la IA añade una sola ronda centrada en tu respuesta nueva, sin encadenar por su cuenta; si la generación falla, el aviso permite reintentar. «Dejar que la IA vuelva a comentar» pide confirmación previa y revoca el comentario viejo junto con toda la conversación.',
            '(v3.0.24) En modo silencioso, comentarios y respuestas se generan y se escriben en disco igual, solo que sin pop-ups ni pitidos; activar el «no molestar» de los mensajes proactivos solo afecta al ritmo NHPP y es otra cosa distinta del silencio.',
            '(v3.0.25) Resumen y comentarios no se pisan: regenerar el resumen solo sustituye el resumen viejo de ese personaje, dejando comentarios y toda la cadena de respuestas tal cual; regenerar el comentario solo sustituye esa cadena de comentarios, dejando el resumen intacto.',
            '(v3.0.25) Tras enviar una respuesta, el cuadro de entrada se vacía al instante, sin esperar a que la IA acabe; si la generación falla, el texto original vuelve al cuadro con la opción de reintentar. El panel de edición hace scroll interno en la ventana pequeña y «Guardar / Cancelar» están siempre al alcance.',
            '(v3.0.25) En el chat normal, al mencionar una entrada del diario (el título, o «este / aquel diario», «en el diario…»), la IA recuerda sobre todo con el resumen de esa entrada y, si falta, recurre a comentarios y respuestas; el cuerpo del diario jamás entra en la conversación.',
            '(v3.0.26) En tema oscuro, la barra de búsqueda, los resultados, los resaltados de acierto y el texto de las burbujas de destello alcanzan ya el estándar de legibilidad; el destello aparece en un solo sitio al mismo tiempo y, al saltar a un mensaje, solo parpadea la propia burbuja y no toda la fila.',
            '(v3.0.26) Tras cambiar de identidad de chat, el personaje te llama al instante por la nueva identidad en la siguiente respuesta, sin reescribir el historial; la nueva animación «destello de burbuja como aviso» se puede desactivar por separado en los ajustes avanzados.',
            '(v3.0.26) Al mencionar el diario en el chat (título, «este / aquel diario de hace un momento», «el diario dice…», etc.), la IA lee a demanda el resumen o los comentarios visibles; si no lo mencionas, no carga nada del diario y no gasta tokens extra.',
            '(v3.0.27) El resumen solo contiene los puntos clave del diario, sin personalidad del personaje ni frases tipo «para responder mejor»; el cuadro de cuerpo y «Permitir comentarios de IA» no se solapan a ninguna proporción, con un mínimo de 8 px de separación.',
            '(v3.0.27) Chat individual y grupal ya tienen recuerdo bajo demanda: al mencionar el diario de forma explícita solo se inyecta el resumen de los miembros visibles en ese momento; cambiar título / fecha / personajes visibles no lo invalida, cambiar el cuerpo sí; entre identidades sigue sin verse.',
            '(v3.0.25) «La IA resume el diario automáticamente» viene activado por defecto: al guardar se genera el resumen solo y un diario sin cambios no se vuelve a resumir; se puede apagar en Ajustes. Quitar la marca de un personaje solo afecta a las respuestas futuras: sus comentarios / respuestas / resumen quedan congelados como última versión y se pueden seguir citando en el chat.',
            '(v3.0.25) Regenerar comentarios / respuestas sustituye la cadena vieja en lugar de apilar. Bajo cada tarjeta del diario se muestra por personaje el modo de comentarios, la próxima hora prevista y la cuenta atrás en vivo, con estados claros de enviado / esperando respuesta / evaluación dinámica NHPP.',
            '(v3.0.30) La búsqueda del diario sube de nivel: el cuadro de búsqueda puede alternar «todo / solo título / solo cuerpo / solo etiquetas»; el panel «Búsqueda avanzada» viene recogido y, al abrirlo, permite multi-palabra AND / OR, exclusiones, rango de fechas y tiempos rápidos, filtro de etiquetas y orden. La entrada lleva un antirrebote de 280 ms y las condiciones se muestran como chips que se pueden borrar uno a uno o vaciar de un golpe. El cuadro admite además separar palabras con espacios, frases exactas entre comillas dobles y -exclusiones, sin memorizar sintaxis: los controles hacen lo mismo.',
            '(v3.0.30) Los resultados se presentan en tarjetas con fecha, título, insignia del lugar del acierto, relevancia, fragmento acertado resaltado y contexto; el acierto en el cuerpo toma el entorno del acierto y no el principio, y al pulsar la tarjeta se abre en modo edición intentando llevar al párrafo acertado; al volver a la lista se conservan las condiciones y la posición de scroll. 20 entradas por página, con opción de cargar más.',
            '(v3.0.30) El editor añade entrada de etiquetas: Enter o coma para añadir, 10 como máximo y 24 caracteres por etiqueta; el diario viejo sin etiquetas no sufre. El historial de búsqueda guarda en local las últimas 20 palabras (borrar una a una / vaciar), sin guardar cuerpo ni resultados y sin subir nada. Atajos: Ctrl / Cmd+Shift+F enfoca el cuadro de búsqueda, Ctrl / Cmd+Shift+X vacía todas las condiciones, Escape cierra primero el historial y luego el panel avanzado.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3029',
      title: 'v3.0.29 correcciones y percepción',
      kw: ['detección de conexión', 'sonda', 'detección de capacidades', 'falso éxito', 'avisos de error', 'ayuda', 'barra de herramientas', 'hover', 'interruptor', 'tarjeta de notificación', 'sombra', 'tema', 'v3.0.29', 'probe', 'tooltip', 'notify'],
      body: [
        {
          type: 'ul',
          items: [
            '**La detección de conexión y la sonda de capacidades ya no dan falsos éxitos**: probar la conexión comprueba primero los errores estructurados que devuelve el proveedor (401 / 403 / 429 / 5xx / fallos de red) y, al fallar, muestra el código de error, el de estado y el detalle; una respuesta vacía o un relleno del tipo «lo siento / error» tampoco cuenta como éxito. La sonda de capacidades marca «sin determinar» ante una respuesta 2xx vacía y juzga no soportado cuando el cuerpo trae error, sin exhibir como usable lo que no se puede usar.',
            '**Los errores desconocidos ganan una pista de ayuda**: el diagnóstico de errores añade a «Otros errores» y a la sugerencia de reserva, bajo los pasos originales, una frase más — copia los detalles del error y pregunta a un asistente de IA (ChatGPT, DeepSeek, etc.) cómo resolverlo (la interfaz en inglés tiene su pista equivalente).',
            '**El hover de la barra de herramientas muestra el estado del interruptor**: los botones «Imagen de escena» y «Búsqueda en línea» de la interfaz principal y de la mini muestran en su tooltip «Imagen de escena: sí / no» y «Búsqueda en línea: sí / no»; buscando o con la búsqueda fallida se sigue priorizando el estado.',
            '**Tarjetas de notificación sin sombras, adaptadas a todos los temas**: la tarjeta de aviso de mensajes en segundo plano retira todas las sombras exteriores e interiores y pasa a capas de trazo y color de fondo; cada tema tiene su paleta propia (incluida la de aura), y todo el texto y los fondos cumplen WCAG AA ≥4,5:1.',
          ],
        },
      ],
    },
    {
      id: 'guide-encryption',
      title: 'Cifrado local y límites de seguridad de las copias',
      kw: ['cifrado', 'copia de seguridad', 'clave', 'seguridad', 'encrypt', 'backup', 'key'],
      body: [
        {
          type: 'ul',
          items: [
            'Los datos estructurados en texto local (store.json, settings.json, diary.json, errors.json, matches/*.json, skills.json, proactive-nhpp.json) y los medios binarios (imágenes del chat, avatares de personajes / identidades propias, ilustraciones de Momentos, imágenes / vídeos generados, material de personajes) se cifran todos de forma transparente con AES-256-GCM; la clave se genera automáticamente en tu máquina y se guarda en userData/nianyu-master.key. Abiertos con el Bloc de notas o un visor de imágenes no se ve ni texto claro ni imagen.',
            'Al actualizar a la 3.0.18, el primer arranque cifra de forma atómica los datos existentes en claro; si falla, conserva el original sin bloquear el arranque; repetir el arranque no cifra dos veces.',
            'La copia de seguridad es un contenedor binario propio de Nianyu (número mágico NYENC001 + IV + AuthTag + texto cifrado) con la extensión uniforme .ny en disco (se muestra .NY en la interfaz); su primer byte es N y no PK, así que las utilidades de descompresión genéricas no la abren. El botón de copia / restauración del software y la restauración directa de un zip antiguo en claro funcionan con normalidad, y la vista previa de versiones lee tanto el formato nuevo como el viejo.',
            'Ajustes → Copia y restauración ofrece un «conversador del formato antiguo»: eliges una copia .zip antigua en claro y genera en el mismo directorio un _converted.ny sin modificar el ZIP original; el .ny convertido se puede restaurar directamente y previsualizar sus versiones.',
            'Límite de seguridad: los datos locales y las copias van con cifrado transparente AES-256-GCM; la clave se genera automáticamente en tu máquina y se guarda en el directorio de datos del usuario, sin acción por tu parte. El cifrado evita la lectura directa en claro, no al atacante que ya controla todo el equipo. Las copias v2 creadas desde v3.0.19 envuelven la clave maestra con una contraseña de un solo uso: para restaurar en otro equipo basta la contraseña, sin copiar claves; en la v1 y en lo que produce el conversador hay que copiar además userData/nianyu-master.key. Guarda tú mismo con cuidado la contraseña / clave y las copias.',
            'Excepciones explícitas sin cifrar (regenerables o sin privacidad): dataDir/tts-cache/*.mp3|*.wav (caché derivada de audio TTS), userData/custom-sounds/* (sonidos aportados por el usuario), userData/character-runtime/* (scripts de runtime Live2D / VRM); path-config.json / custom-data-path.txt solo contienen configuración de rutas. Todo lo demás se cifra.',
          ],
        },
      ],
    },
    {
      id: 'guide-feature-v3030',
      title: 'Recursos de habilidades, herramientas de plugins y hora del chat',
      kw: ['habilidades', 'recursos', 'plugins', 'herramientas', 'hora', 'goutoujunshi', 'base de conocimiento', 'flujo de trabajo', 'skill', 'plugin', 'tool', 'chat time', 'goutou'],
      body: [
        { type: 'p', text: 'Las habilidades siguen siendo solo inyección de prompt, sin ejecutar scripts; los recursos de texto importados se seleccionan en pocos fragmentos según la conversación actual y se inyectan junto con ella, y la causa de un fallo de carga es visible. El estado de la llamada se divide en descubrimiento, elección, ejecución / inyección, resultado y error.' },
        {
          type: 'ul',
          items: [
            'Los modelos con soporte de llamadas a herramientas pueden usar a la vez las herramientas MCP y las herramientas HTTP controladas de los plugins activados; las herramientas de plugin exigen acertar la lista blanca de URL y pasar la validación de parámetros, y el entrypoint JS del plugin jamás se ejecuta.',
            'En «Ajustes → Hora del chat» se elige el umbral de agrupación de 1, 5, 10, 30 o 60 minutos: la hora se muestra solo cuando la diferencia con el mensaje anterior alcanza el umbral, sin mirar quién envía. La hora sigue justo bajo el avatar, en formato de 24 horas, y al cruzar el día aparece la línea divisoria de fecha. Los cambios surten efecto al momento también en los mensajes históricos.',
            '«Ajustes → Plugins → plugin completo Goutoujunshi» ofrece una base de conocimiento propia (importación txt / md / json, segmentación, etiquetas, recuperación bajo demanda, seguimiento de fuentes, aislamiento por alcance), cuatro herramientas reales, flujos de trabajo multi-paso, elección de modelo y registro de ejecución. La habilidad integrada original se conserva; escribir en el expediente exige consentimiento explícito y, en situaciones de crisis, se prioriza la derivación segura.',
            'La base de conocimiento y el expediente se guardan en archivos cifrados independientes, goutou-knowledge.json y goutou-profiles.json; en la página de Ajustes se pueden importar, borrar o reconstruir el índice en cualquier momento.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3031',
      title: 'v3.0.31 actualizador, temas, fuentes, copias y arrastre de ventana',
      kw: ['actualizador', 'verificación', 'sha256', 'tema', 'Galaxia brumosa', 'fuente', 'importar', 'copia de seguridad', 'convertir', 'zip', 'arrastre', 'maximizar', 'historial de búsqueda', 'ajustes', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            'El actualizador corrige el falso aviso al fallar la descarga del .sha256: distingue agotamiento de conexión, inactividad de lectura, estado HTTP, archivo de verificación ausente e incongruencia de hash; solo reintenta con retroceso acotado ante errores de red recuperables. Sin verificación (ausente o no coincidente) no se instala jamás; la verificación SHA-256 nunca se desactivó.',
            'El cambio de tema pasa a un degradado sincrónico de una sola capa de 0,3 segundos, siempre sujeto al interruptor de tres niveles de animación; en la primera inicialización el tema por defecto es «Galaxia brumosa» y la preferencia de tema ya guardada no se sobrescribe.',
            'En «Ajustes → Estilo de fuente» se cambia la tipografía; tras importar un archivo de fuente TTF / OTF / WOFF / WOFF2 / TTC llega el aviso «Fuente añadida con éxito; ve a los ajustes y actualiza la configuración de fuente para completar el cambio». Importar no cambia la fuente al instante: hay que volver a Ajustes y elegirla a mano para que rija; cada fuente de hasta 20 MB, 30 como máximo.',
            'La búsqueda de Ajustes recuerda las últimas 5 entradas, hasta 20 de historial; los candidatos se muestran 5 por defecto y, al pasarse, «Desplegar todos los candidatos (quedan N)» los revela, con un área desplegada de hasta 70vh.',
            'Copias y restauración: la copia .ny nueva se importa directamente; el ZIP antiguo se importa de forma compatible (se analiza, convierte y restaura) o puedes «convertir a copia nueva» para generar un archivo independiente con su contraseña de un solo uso. El ZIP original no se modifica; el informe enumera con claridad los datos que el formato antiguo jamás guardó y que no se pueden migrar (habilidades, programación de mensajes proactivos, sonidos personalizados, runtimes de personajes, configuración local de rutas de la máquina) — no es que se perdieran al analizar. La contraseña se muestra una sola vez: guárdala bien.',
            'Al arrastrar la barra de título de una ventana maximizada, esta vuelve sola a ventana normal y sigue el cursor sin despegarse; el umbral de 3 px evita el choque con el clic / doble clic y el doble clic queda suprimido 300 ms tras restaurar. El arrastre normal, los botones de ventana y el doble clic de maximizar / restaurar quedan como estaban; con varias pantallas y DPI distintos se clampa al área de trabajo del monitor de destino, sin multiplicar escalas a mano.',
            'Firma de esta versión: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3032',
      title: 'v3.0.32 corrección de cursor único y degradado del texto temático',
      kw: ['cursor dinámico', 'cursor doble', 'bola flotante', 'cursor nativo', 'cursor único', 'texto temático', 'degradado', '0.3s', 'configuración inicial', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            'Corregido el cursor doble que aparecía al mover con el cursor dinámico activado: en la fase de fundido de entrada ya no se levanta por error la supresión del cursor nativo y, tras entrar el puntero en la ventana, se mantiene con estabilidad un único cursor; al detenerse ya no ocurre el salto de «primero dos, luego uno».',
            'Corregido el parpadeo del cursor nativo sobre la bola flotante mientras el cursor dinámico seguía vivo: la rama de restauración del level de la ventana de la bola vuelve a construir la compuerta y la supresión nativa, y al hacer hover y al salir hay un solo cursor en todo el equipo en cada instante.',
            'Cambiar de tema o del interruptor del cursor dinámico no exige nada más; ya no hace falta arrastrar la mascota para «reencuadrar» el cursor. La posición del cursor sigue con rigor las coordenadas del evento, sin lerp ni easing de persecución.',
            'El cambio de tema de la página de configuración inicial y de la página de Ajustes completa ahora su degradado de una capa de 0,3 segundos al ritmo de las tarjetas de tema, sin simplificar la animación; sigue sujeto al interruptor de tres niveles y, con la animación apagada, el texto cambia al momento.',
            'Firma de esta versión: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3033',
      title: 'v3.0.33 texto temático, ir al final, configuración inicial y corrección de Liquid Aura',
      kw: ['texto temático', 'degradado', 'ir al final', 'configuración inicial', 'modelo', 'Liquid Aura', 'transparencia', 'contraste', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            'El texto de todos los temas pasa a degradarse desde el nodo raíz en 0,3 segundos: el texto y los controles de la página de Ajustes, el asistente de configuración inicial, la interfaz principal, los pop-ups, la mini y la bola flotante cambian al mismo ritmo, sin «medio compás de retraso» ni mezclas instantáneas; la animación no se simplifica y sigue sujeta al interruptor de tres niveles.',
            'El botón «⬇ Ir al final» se oculta al instante si se pulsa durante el fundido de entrada, sin dejar la estela de una tarjeta semitransparente clavada en el borde superior del cuadro de entrada; del todo visible, ya no se ve borroso.',
            'Página de configuración inicial: con una configuración de modelo usable ya existente, se puede cerrar directamente; sin modelo usable, sigue avisando y vuelve al paso del modelo. La regla de Esc y del botón de cerrar es la misma y pulsar la máscara sigue sin cerrar por error.',
            'El tema Liquid Aura pasa a un soporte oscuro opaco y el texto de la lista de chats, la página de Ajustes, la mini, los pop-ups y el panel de la bola flotante es legible; junto al nombre del tema se anota «(con bug, pendiente de arreglar)».',
            'Firma de esta versión: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3034',
      title: 'v3.0.34 sonidos por defecto, corrección de búsqueda, adaptación de temas y compatibilidad de mascotas',
      kw: ['Lingyin', 'sonido de aviso', 'sonido por defecto', 'tema por defecto', 'Beta', 'cursor dinámico', 'búsquedas recientes', 'repliegue de candidatos', 'menú contextual', 'vidrio esmerilado', 'WCAG', 'sonido de error', 'GIF', 'APNG', 'SVG', 'idleClip', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**El sonido por defecto es «Lingyin»**: el tema de efectos de sonido incluido en el paquete pasa a llamarse «Lingyin», se fija como predeterminado de fábrica y se activa por defecto; los ajustes ya guardados de los usuarios veteranos no se sobrescriben. «Lingyin» solo cubre error / clic / aviso de mensaje; los sonidos de pop-up / pop-up de la mini / envío de mensaje siguen con el clásico por defecto.',
            '**El título del cursor dinámico lleva (Beta)**: el ajuste «Cursor dinámico de Canvas» añade en los diez idiomas el sufijo « (Beta)», sin traducir; la función en sí no cambia.',
            '**Corrección de la búsqueda de Ajustes**: tras pulsar una entrada de «Búsquedas recientes», el panel de candidatos se muestra con estabilidad y ya no «asoma y se repliega» — el cierre retardado de 150 ms al perder foco ahora se puede cancelar con el foco y con la pulsación en una entrada del historial.',
            '**Adaptación de temas de la mascota**: en las 14 temas, el menú contextual, la burbuja y el nombre siguen la paleta del tema; el fondo en modo vidrio esmerilado mezcla el color del panel del tema al 92 % para garantizar la opacidad, el texto cumple WCAG AA y se conserva la cadena de colores de énfasis del aura.',
            '**Sonido de error completado**: el pop-up de error del modelo también reproduce el sonido de error, igual que el pop-up global de error y el error boundary; el pop-up de confirmación ya no reproduce el sonido de pop-up (eliminado en v3.0.40).',
            '**Compatibilidad de mascotas reforzada**: GIF / APNG anotados «bucle continuo, sin pausa / control de fotogramas», SVG anotado «scripts desactivados, normalmente estático»; GLB acepta un `idleClip` opcional para fijar con precisión el tramo de animación de reposo. Desde v3.0.36: secuencia de fotogramas, FBX / OBJ / DAE / USDZ, máquina de estados multi-animación y crossfade, motion activo de Live2D, clip propio de VRM y sandbox de scripts de terceros apagada por defecto con autorización personaje a personaje; `.blend` y demás siguen sin soporte, con aviso claro.',
            '**Infraestructura de arrastre sin cambios en esta ronda**: los tres sistemas de arrastre, las instalaciones compartidas de base, la jerarquía de ventanas y el arbitraje del cursor quedan tal cual.',
            'Firma de esta versión: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3035',
      title: 'v3.0.35 corrección de búsqueda y menú de la bola flotante, refuerzo del cursor único, sonidos Lingyin completos',
      kw: ['búsquedas recientes', 'Enter', 'repliegue de candidatos', 'bola flotante', 'menú contextual', 'pegado al borde', 'cursor doble', 'copia antigua', 'Lingyin', 'sonidos', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**Búsquedas recientes estables**: tras pulsar una palabra del historial, el panel de candidatos ya no se repliega al instante y Enter salta; la causa raíz era que el mousedown de la entrada histórica burbujeaba y disparaba el cierre por clic externo del panel recién montado.',
            '**El menú contextual de la bola no tapa la bola**: el menú esquiva a la vez la ventana de la bola y la del panel; si la bola está pegada al borde, sale preferentemente al lado opuesto y, cuando todas las posiciones se solapan, elige la de menor solape con la bola.',
            '**Cursor doble posible tras importar una copia antigua**: la inicialización de la compuerta del lado del render se refuerza y las fuentes de glifos dibujables de esta ventana entran como condición de supresión nativa; la infraestructura compartida de arbitraje del cursor único no cambia. Pendiente de verificar en GUI real.',
            '**Lingyin cubre todos los sonidos**: se completan los tres sonidos de material propio del usuario — envío de mensaje / aviso de pop-up / pop-up de la mini — y ya cubre las 6 clases (8 archivos mp3).',
            'Firma de esta versión: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3036',
      title: 'v3.0.36 arrastre pegado al dedo, corrección del cursor doble de la bola flotante y mejora de compatibilidad de mascotas',
      kw: ['retardo de arrastre', 'muelle', 'amortiguación crítica', 'bola flotante', 'cursor doble', 'color de peligro', 'contraste', 'mascota', 'secuencia de fotogramas', 'sprite sheet', 'FBX', 'OBJ', 'DAE', 'USDZ', 'GLB', 'máquina de estados', 'crossfade', 'Live2D', 'motion', 'VRM', 'clip', 'sandbox de scripts', 'pet.js', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**Cursor doble del hover de la bola flotante corregido**: solo en el lado de la ventana de la bola, la liberación de la GATE va emparejada con el estado interactivo; la ventana principal / mini / mascota y el arbitraje compartido del cursor quedan a cero cambios.',
            '**Arrastre pegado al dedo y riesgos latentes**: el muelle de la mascota pasa a amortiguación crítica (K=1800 / C=80); la barra de título recupera el mouseup perdido como red de seguridad; el imán de la mini al borde se fusiona con la escritura del arrastre.',
            '**Color de peligro AA**: nuevo `--color-danger-ink` específico para texto y las 14 temas alcanzan ≥4,5:1 en el texto de peligro.',
            '**Compatibilidad de mascotas reforzada**: secuencia de fotogramas / sprite sheets; FBX / OBJ / DAE / USDZ; GLB con máquina de estados multi-animación + crossfade; motion activo de Live2D; clip propio de VRM; `pet.js` no se ejecuta por defecto: tras autorizarlo personaje a personaje corre en un sandbox aislado, con mensajes en lista blanca que impulsan expresiones / burbujas, sin llamadas externas ni acceso a las APIs del software.',
            'Firma de esta versión: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3037',
      title: 'v3.0.37 cierre de corrección de la puerta de verificación',
      kw: ['puerta de verificación', 'bola flotante', 'cursor doble', 'falso rojo', 'área de trabajo limpia', 'Qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            '**Corrección de la puerta de verificación**: el script de verificación del cursor doble de la bola flotante pasa a comprobar la existencia de la corrección y la consistencia de la zona fuera de la ventana de la bola, y tras la publicación ya no da falso rojo con el área de trabajo limpia; cero cambios en el código de producto.',
            'Firma de esta versión: Qianfang.',
          ],
        },
      ],
    },
    {
      id: 'guide-v3070',
      title: 'v3.0.70 Arrastre más estable, animaciones de cierre en las superposiciones y reintento automático ante cortes de red',
      kw: ['arrastrar', 'salto', 'tirones', 'captura del puntero', 'buscar mensajes', 'evento aleatorio', 'tutorial', 'importación rápida', 'animación de cierre', 'red', 'reintento', 'ECONNRESET'],
      body: [
        {
          type: 'ul',
          items: [
            '**Arrastre más estable (sin saltos al arrastrar rápido)**: arrastrar la barra de título de la ventana principal/miniatura ahora usa captura del puntero a nivel de sistema. Durante un arrastre rápido, el flujo de eventos ya no se interrumpe cuando el cursor sale brevemente de los límites de la ventana: la ventana sigue al cursor todo el trayecto, sin congelarse ni saltar. La sensación de arrastre (seguimiento 1:1, sin latencia añadida) y el doble clic para maximizar/restaurar no cambian.',
            '**Animaciones de cierre añadidas a las superposiciones (búsqueda de mensajes, eventos aleatorios, etc.)**: el panel «Buscar mensajes» de la ventana principal, el cuadro de evento aleatorio, el tutorial, la superposición de importación rápida de archivos arrastrados y la pista de arrastre de copia/restauración ahora reproducen una animación de cierre lineal de unos 160 ms antes de desaparecer, simétrica a su aparición; todas están sujetas al control maestro de animación (tres modos) y al multiplicador de velocidad.',
            '**Reintento automático ante cortes de red**: cuando una solicitud al modelo falla antes de recibir respuesta por un error de red transitorio (p. ej. ECONNRESET, conexión cortada), se reintenta automáticamente hasta 2 veces (con unos 0,6 s / 1,2 s de intervalo); los eventos aleatorios y los mensajes proactivos ya no fallan por un solo tropiezo. Una vez recibida la respuesta nunca se repite la petición, y la interrupción del usuario o el tiempo de espera agotado no generan reintentos.',
          ],
        },
      ],
    },
  ],
};
