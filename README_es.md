# NEXORA Games — Guía para desarrolladores

## ¿Qué es NEXORA?

NEXORA es una plataforma para descubrir, presentar y distribuir videojuegos. Los juegos se publican en repositorios de GitHub y el cliente de NEXORA utiliza sus metadatos para mostrar la información del juego, descargar el paquete completo y ejecutarlo. Por tanto, el repositorio del juego es la fuente de su versión distribuible, no solo una página informativa o un enlace a un ejecutable independiente.


## Bienvenido

NEXORA acepta juegos creados individualmente, por equipos, con ayuda de IA o generados íntegramente mediante IA. **NEXORA mantiene una postura neutral respecto a los juegos creados con inteligencia artificial.** No rechazamos un juego por el mero hecho de haber utilizado un asistente de IA. Todos los proyectos deben cumplir los mismos requisitos: funcionar, estar completos, describir sus características con honestidad y respetar la legislación aplicable y las normas de contenido y seguridad de NEXORA.

## La idea principal

El repositorio debe contener el juego completo, no solamente un archivo ejecutable. Un juego de Windows puede necesitar DLL, carpetas de datos, bibliotecas del motor, texturas, audio, configuraciones y otros recursos junto al EXE. Un juego web puede necesitar HTML, JavaScript, hojas de estilo, recursos, un Service Worker y archivos de bloqueo de dependencias. NEXORA debe descargar el paquete completo, conservar su estructura de carpetas y ejecutar el punto de entrada indicado.

## Contenido obligatorio del repositorio

En la raíz del repositorio:

- `nexora_metadata.json` — manifiesto legible por máquinas y obligatorio.
- `README.md` — descripción del proyecto, controles, requisitos y créditos (recomendado).
- El paquete completo del juego, con todas las dependencias y recursos necesarios.

Para un juego web/PWA, incluye archivos no vacíos `index.html`, `sw.js`, `manifest.json` y `package-lock.json` si el proyecto utiliza npm. Mantén `package-lock.json` en Git y sincronizado con `package.json`. No crees archivos vacíos o ficticios solo para cumplir una lista. Estos archivos web no son obligatorios para juegos nativos que no utilicen una interfaz web.

## Metadatos

Crea `nexora_metadata.json` en la raíz del repositorio. Los campos obligatorios y un ejemplo completo están en [vibecode.md](vibecode.md). Las rutas deben ser relativas a la raíz, usar barras diagonales y apuntar a archivos existentes. El manifiesto debe describir el juego, la versión, el desarrollador, la estructura del paquete, el ejecutable, el directorio de trabajo, la plataforma y las imágenes.

## Imágenes

Incluye:
- Una portada vertical con proporción 3:4.
- Una portada horizontal con proporción 16:9.
- Al menos una captura de pantalla del juego en 16:9; se recomiendan tres o más.

Las imágenes deben ser legibles y representar el juego real. Guárdalas en el repositorio y referencia sus rutas relativas en los metadatos.

## IA y «vibe coding»

Si una IA escribe o modifica el juego, debe conocer el contrato de empaquetado de NEXORA. Entrégale el documento completo [vibecode.md](vibecode.md), no solo un resumen. Pídele que inspeccione el repositorio, conserve su arquitectura, implemente el juego, actualice los metadatos y ejecute las comprobaciones. La IA no debe inventar rutas, afirmar que una compilación terminó correctamente sin ejecutarla, omitir dependencias ni sustituir una implementación real por marcadores provisionales.

## Descarga y ejecución

NEXORA descarga el paquete completo o el archivo de la versión, no solamente el EXE. La aplicación conserva las rutas relativas y ejecuta el archivo indicado en `launch.executable` desde `launch.working_directory`. Todas las rutas deben permanecer dentro de la carpeta de instalación. El juego no debe depender de rutas privadas ni credenciales del ordenador del desarrollador.

## Seguridad

- No publiques secretos, tokens, claves privadas, contraseñas, credenciales de firma ni datos personales.
- No utilices rutas de escape como `../` en los metadatos.
- No descargues ni ejecutes scripts externos ocultos sin explicarlo claramente y obtener el consentimiento del usuario.
- Incluye avisos y licencias de componentes de terceros cuando corresponda.
- No incluyas malware, ladrones de credenciales, mineros ocultos ni mecanismos de persistencia encubiertos.
- Declara honestamente el acceso a la red, los lanzadores externos y los requisitos adicionales de ejecución.

## Antes de publicar

1. Clona el repositorio en una carpeta limpia.
2. Comprueba que existen todas las rutas de los metadatos.
3. Realiza una compilación limpia si es necesaria.
4. Ejecuta el juego desde el directorio de trabajo declarado.
5. Comprueba que se cargan todos los recursos y dependencias.
6. Prueba el paquete completo, no solo la carpeta local del desarrollador.
7. Actualiza la versión y los metadatos con cada nueva publicación.

Consulta [vibecode.md](vibecode.md) para ver las instrucciones detalladas y la plantilla completa.
