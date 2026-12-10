# LumiPlot
Registro de iluminación DMX: plano, patch y memorias de consola.

## Empezar
1. Extrae todos los archivos de este ZIP en una carpeta.
2. Abre `index.html` en un navegador moderno (Chrome o Edge recomendado). Para mayor fiabilidad del almacenamiento, sirve la carpeta por HTTP local: `python -m http.server 8000` y abre `http://localhost:8000/`.
3. Explora el proyecto de demostración o pulsa + junto al selector de proyectos.
4. Agrega las luces con sus modos, canales, direcciones, grupo y orientación. Arrástralas en el plano. Selecciona una o varias y ajusta sus canales. Guarda cada combinación como escena; puedes anotar el banco/escena de la consola y el fade/hold.
5. Usa Patch DMX para verificar direcciones y exportar CSV. Exporta JSON para respaldar y compartir; importar crea copias independientes.

## Ensayar con la DMX-384B

1. Abre **Ensayo en vivo**. La primera vez aparece una práctica con ocho luminarias, tres escenas y un chase. Si tienes un proyecto anterior, puedes activar la consola en ese montaje o abrir la práctica desde el aviso.
2. **SCAN** selecciona una o varias luces. El escenario también permite pulsar una luminaria. Los 16 faders controlan el canal del mismo número en los equipos seleccionados. Para enfocar una cabeza móvil usa su selección individual y prueba Pan y Tilt. **BLACKOUT** apaga la salida visual hasta que vuelvas a pulsarlo.
3. Para grabar un preset pulsa **PROGRAM**, ajusta el montaje, pulsa **MIDI/ADD**, selecciona el banco y pulsa **SCENE 1–8**. Sal con **PROGRAM**. Cada memoria también aparece en **Escenas y cues**, donde puedes darle nombre.
4. Para encadenar posiciones en **PROGRAM**, elige un **CHASE**, pulsa una escena guardada y luego **MIDI/ADD** por cada paso. Sal con **PROGRAM** y pulsa **AUTO** con el chase seleccionado. **SPEED** regula el intervalo entre pasos y **FADE TIME** la duración de la transición. En manual, AUTO recorre el banco si no hay un chase seleccionado.
5. En **Asistente de escena** puedes pedir «azul al 60% con móviles al centro», revisar los valores y aplicarlos al escenario. **Cómo usar la mesa** muestra los pasos de operación durante el ensayo.
6. Para reproducir el montaje en físico, edita cada luminaria con el orden de canales del modo DMX de su manual. **Patch DMX → Autoasignar universo** reserva un bloque por equipo en U1. **Guía DMX-384B → Memoria para grabar** muestra el cableado y los valores por fader de la escena elegida y permite imprimirlos.

## Montaje Musicala (predeterminado)
Dos árboles. Orden en la consola: SCAN 1 PAR Izq (A001), SCAN 2 Big Dipper Izq (A017), SCAN 3 cabeza móvil LM70 (d033, 14CH), SCAN 4 Big Dipper Der (A049), SCAN 5 PAR Der (A065). Se puede cambiar en Guía DMX-384B con el selector de SCAN. Los PAR son de 6 canales: Dimmer, Rojo, Verde, Azul, Estrobo, Cambio de color.
- Banco 1 · CHASE 1: momento bajo. Banco 2 · CHASE 2: mucha luz. Bancos 3–4 · CHASE 3: rave de 16 pasos (CHASE 4 = sin estrobo). Banco 5: looks fijos. Banco 6 · CHASE 5: respiración. Banco 7 · CHASE 6: ola Musicala. Banco 8: móvil protagonista. Banco 9: ambientes. Banco 10: ping-pong (ejercicio).
- Colores tomados del manual de marca Musicala 2026 (Bach, Mozart, Beethoven, Vivaldi, Brahms).
- Guía DMX-384B: glosario, mapa de bancos y tutorial paso a paso para programar cada chase en la consola real.
- No hay límite de 8 escenas: son 30 bancos × 8 = 240 escenas, y un chase puede combinar pasos de varios bancos.
- Los colores están en `musicalaPalette` (live.js).

## Cabeza móvil LM70 (14CH)
- Canal 6 es Dimmer/Estrobo por rangos: 0–7 apagado, 8–134 intensidad, 135–239 estrobo, 240–255 fijo. El simulador lo respeta.
- Pan 540°, Tilt 270°. Canal 14 = Reset (150–255 reinicia): nunca grabarlo en una escena; la app avisa si una escena lo tiene alto.
- Guía DMX-384B → Fichas técnicas: tabla de los 16 faders con rangos, colores rápidos, registro de macros de color, botón de reinicio con confirmación y diagnóstico.
- Guía DMX-384B → Generador de movimientos: barrido horizontal/vertical, círculo, ocho, diagonal, cuadrado, zigzag y punto fijo, con centro, amplitud, pasos, color, intensidad, velocidad de motor y sentido; crea las escenas y el chase.
- La app no envía DMX: es simulador y guía para programar la consola. Para controlar luces directo haría falta una interfaz USB-DMX.

## Publicación
Es una web estática, sin dependencias. Publica los archivos de esta carpeta en GitHub Pages, Firebase Hosting o similar. Con HTTPS o localhost, el service worker permite abrir la app sin conexión después de una primera carga; la instalación como PWA depende del navegador. Cada navegador/origen conserva sus propios datos. No hay sincronización en nube.

## Alcance
- Hasta 64 universos en el registro; 512 canales por universo, valores 0–255.
- Los perfiles incluidos son ejemplos genéricos, NO mapas de canales certificados para una marca/modelo. Consulta el manual de cada luminaria.
- La visualización representa aproximadamente RGB/RGBW y dimmer; Pan y Tilt cambian de forma esquemática el ángulo y el alcance del haz dibujado. No simula gobos, estrobo, óptica, fotometría ni trayectorias reales. Los canales de estos efectos sí se pueden registrar.
- La lista de cues permite recorrer las escenas manualmente. En Ensayo en vivo los controles SPEED y FADE TIME gobiernan la reproducción simulada. Las memorias y el orden de los chases se incluyen en el respaldo JSON.
- No hay salida USB/Art-Net/sACN/DMX, lectura de consolas ni modificación de dispositivos. El blackout es únicamente visual y no cambia los valores guardados.
- Una escena guarda valores de las luminarias del proyecto, no una copia del plano. Cambiar/eliminar luminarias modifica la estructura de todas las escenas; respalda antes de cambios de patch. Al editar canales, se conservan los valores cuyos nombres coinciden.
- La configuración se guarda en localStorage. Si limpias los datos del navegador, puedes perder los proyectos. Exporta regularmente.
