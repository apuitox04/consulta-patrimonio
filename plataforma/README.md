# GROUNDSTATE

Plataforma estática para revisar modelos de distintos trabajos con sus fotografías de campo. Funciona en GitHub Pages o en un servidor HTTP local. Cada proyecto conserva sus vistas y observaciones. El GLB debe ser autocontenido y compatible con el cargador glTF 2.0 incluido. La cámara usa las coordenadas de la escena glTF, con Y hacia arriba.

## Consultar la entrega

El enlace completo abre el proyecto en su vista general. **Sección** abre la sección desplazable. Las piezas cortadas se muestran rellenas con un tono uniforme: mientras hay un corte, sus caras interiores se dibujan en ese tono. El plano de corte puede ser uno de los dos verticales o el horizontal, se desplaza con **Profundidad** y **Invertir** conserva el lado contrario. Cuando el proyecto contiene plantas documentadas, el selector corta el modelo 1,20 m por encima de la cara superior del pavimento de referencia y lo encuadra en planta. Se trata de una altura de consulta. Se recupera la vista general al desactivar **Sección**.

**Iniciar visita** abre la primera estación del proyecto y las flechas de la barra recorren las demás en el orden en que figuran en `views`. El contador y el pie de la ventana indican la estación actual y el total. Con la escena activa, las teclas ← y → cambian de estación. En cada estación, **Ver fotografía** abre la fotografía de campo asociada junto al modelo. El botón de reproducción recorre las estaciones solo, una cada siete segundos, y se detiene en la última o al cambiar de vista a mano. El paso de una estación a otra se hace con un desplazamiento breve de la cámara, que se omite cuando el sistema pide reducir el movimiento.

En Maluenda, **Tramo bajo el mirador** abre la ficha BIM de E06 con su fotografía y el plano de desarrollo de la escalera. Las fichas también recuperan las fotos disponibles cuyo nombre figura entre sus fuentes. **Documentos** da acceso a los PDF publicados con el proyecto. La **Nube de puntos RGB** se carga bajo demanda en su propio marco local y puede descargarse como PLY binario, en metros y con el eje Z vertical. **Compartir vista** conserva el encuadre, planta o profundidad del corte y pieza seleccionada. El explorador permite buscar piezas y abrir las observaciones. Las casillas controlan la visibilidad de los sistemas del modelo y el contador inferior indica cuántos elementos quedan visibles. **Compartir vista** conserva también los sistemas ocultos. La cuadrícula opcional es una guía visual de navegación.

La portada, las plantas y los vínculos documentales se declaran en `proyecto.json`. Las claves opcionales se ilustran a continuación. Los códigos son los del campo `registro_patrimonial.code` de la pieza en el GLB. El valor de `cover` es el nombre de una vista con foto. Para abrir con una cámara guardada se puede indicar su nombre en `tour.openingView`. Al omitirla, el encuadre se calcula a partir de los límites del modelo.

```json
{
  "documents": [{"title":"Sección longitudinal", "file":"planos/seccion.pdf"}],
  "tour": {
    "cover":"Acceso",
    "sectionDepth":70,
    "levels":[{"code":"F01", "title":"Planta primera"}],
    "featured":[{"code":"E01", "title":"Escalera", "view":"Acceso", "document":"planos/seccion.pdf"}]
  }
}
```

## Emplazamiento de Maluenda

Con el caso abierto, **Emplazamiento** lleva a la ortofoto y a la parcela catastral. **Abrir visita BIM** regresa a la estación «Sala de entrada». Consulta las fuentes cartográficas y el procedimiento de publicación en [Emplazamiento](../emplazamiento/README.md).

## Portada y marca

Un enlace compartido abre primero la portada del proyecto: nombre, fotografía de portada, número de estaciones y documentos y el avance de la descarga. Al terminar ofrece **Explorar el modelo** e **Iniciar visita**. Los enlaces que ya llevan una vista o una observación entran directamente en ella.

`proyecto.json` admite dos claves opcionales para la presentación. `summary` es un texto breve que se muestra en la portada. `brand` muestra el nombre y el logotipo opcional del proyecto junto a la marca de GROUNDSTATE. El logotipo puede ser PNG, JPEG o WebP y se toma de la carpeta del proyecto.

```json
{ "summary": "Levantamiento y modelo del edificio.", "brand": {"name": "Estudio", "logo": "marca/logo.png"} }
```

## Herramientas

La barra lateral de la escena agrupa las herramientas; al pasar el cursor se muestra su nombre y **Ayuda y atajos** reúne los gestos y las teclas.

**Medir** tiene tres modos. *Distancia* marca dos puntos sobre el modelo y da la distancia, su componente horizontal y el desnivel. *Ángulo* marca un extremo, el vértice y el otro extremo. *Área* marca los vértices de un contorno y da su área y su perímetro; si los vértices no son coplanarios, el área es la de su proyección sobre el plano medio. Las unidades son las de la escena glTF, en metros. Toda lectura se toma sobre la geometría del modelo. El punto se ajusta a un vértice del triángulo pulsado cuando queda a menos de 14 píxeles del cursor, y la lectura lo indica; no hay ajuste a aristas. Junto a cada extremo se indica la pieza señalada y la condición documental de su posición, que es el respaldo que tiene esa lectura. La medición no se guarda en las observaciones ni en los enlaces. Se termina con × o con Escape.

**Colorear y filtrar**, en el explorador, colorea el modelo según la condición que el registro declara para la presencia visible, la posición, la forma o el espesor, o según el nivel, la clase IFC o el sistema de cada pieza. La leyenda da el número de piezas de cada valor y cada fila oculta o muestra esas piezas. Las propiedades usan una paleta de doce colores; a partir del decimotercer valor las piezas quedan en gris. **Compartir vista** y las observaciones conservan la propiedad elegida, pero no las filas ocultas.

**Anotar un punto del modelo** fija una observación a un punto de la superficie. Cada anotación queda señalada con un marcador numerado; al pulsarlo se recupera la vista guardada y se muestra el texto. Las anotaciones se guardan, exportan, importan y comparten como el resto de las observaciones, y el enlace compartido muestra su marcador.

**Ocultar**, junto a la pieza seleccionada, la retira de la escena hasta pulsar **Mostrar piezas ocultas** en el pie. **Iluminación** gira la luz principal y ajusta su intensidad para leer relieves. Ni las piezas ocultas ni la iluminación se guardan en los enlaces.

**Proyección** ofrece la planta y cuatro alzados en proyección paralela, además de la perspectiva. Planta y alzados se orientan según la dirección dominante de los paramentos verticales del modelo, calculada a partir de su geometría, y no según los ejes del archivo. Los alzados se numeran por cuartos de vuelta y no llevan nombre de fachada. Combinados con **Sección** dan la planta o la sección dibujada. **Compartir vista** y las observaciones conservan la proyección.

**Ver a través del modelo** deja las piezas como un velo translúcido y mantiene la pieza seleccionada con su material, para situarla en el conjunto. No se guarda en los enlaces.

**Giro automático** hace girar el modelo despacio alrededor de su centro hasta que se toca la escena. **Ocultar la interfaz** deja solo el modelo, para presentar o capturar; se vuelve con Escape, con H o con el botón de la esquina. **Inventario en CSV**, al pie del explorador, descarga la lista de piezas con su código, nivel, clase IFC, sistema, GUID y las condiciones documentales declaradas, separada por punto y coma.

**Restablecer la escena**, al pie del explorador, vuelve a la vista general con los materiales del modelo, todas las piezas visibles y la luz por defecto. La primera vez que se abre un modelo en un navegador se muestra una pista con los gestos básicos.

**Guardar imagen de la vista** descarga un PNG del encuadre actual sobre fondo blanco.

## Abrir un trabajo

Abre **Proyectos → Abrir modelo GLB** para inspeccionar un archivo. Arrastra sobre la escena para girar y usa la rueda o el gesto de pinza para acercarte. Los proyectos importados permanecen en el navegador y se pueden volver a abrir desde **Proyectos**. Borrar los datos del sitio también elimina esa biblioteca local.

Para asociar fotografías y puntos de vista, coloca `proyecto.json`, el GLB y las fotografías en una carpeta y usa **Importar carpeta de proyecto**. Las rutas del ejemplo son relativas a la carpeta elegida. Las coordenadas son ilustrativas.

```json
{
  "version": 1,
  "name": "Sala de levantamiento",
  "model": "sala.glb",
  "views": [
    {
      "name": "Acceso",
      "eye": [1.0, 1.6, 2.0],
      "target": [1.0, 1.6, 0.0],
      "fov": 55,
      "mode": "eye",
      "photo": "campo/acceso.jpg",
      "caption": "Acceso desde el patio",
      "source": "Fotografía de campo. Encuadre aproximado."
    }
  ]
}
```

`note` es un texto opcional que se muestra al llegar a la estación. `eye` sitúa la cámara y `target` fija su dirección inicial. `fov` es el campo visual vertical en grados. Con `eye` como modo de navegación se puede girar la cabeza y desplazarse en horizontal mediante **Avanzar** y **− Paso**. El desplazamiento es libre y no incluye colisiones ni seguimiento automático de peldaños. Usa `orbit` para girar alrededor del objetivo. El punto de vista se conserva al abrir la fotografía. Para recorrer varios niveles se definen estaciones a las alturas documentadas de cada planta.

## Revisar y compartir observaciones

Elige la vista y ajusta la cámara. **Observaciones → Guardar con este encuadre** registra el texto, la cámara y la referencia fotográfica activa. Al pulsar una observación se recupera ese encuadre. **Exportar observaciones** descarga un JSON que otro revisor puede importar desde ese mismo panel. La aplicación comprueba la huella SHA‑256 del GLB de origen y omite observaciones ya incorporadas. Cuando los dos proyectos definen la misma estación por nombre, se recupera también el vínculo a su fotografía. Los comentarios se comparten mediante ese archivo. No se envían a GitHub. **Informe para imprimir** compone una página con cada observación, su fecha y una imagen de la vista guardada, y abre el diálogo de impresión del navegador para imprimirla o guardarla como PDF.

### Revisar una pieza y devolver el hallazgo al autor

Con ratón, el nombre de la pieza aparece al pasar el cursor. Pulsa una pieza en la escena para seleccionarla; un clic fuera del modelo quita la selección y una doble pulsación sobre un punto lo convierte en el centro del giro y acerca la cámara. Junto a la pieza seleccionada, **Aislar** la muestra sola y **Ver todo** recupera el edificio. Pulsa ese nombre para consultar las propiedades que figuran en el modelo, incluido el GUID IFC cuando exista. Cuando la pieza trae un `registro_patrimonial`, la ficha muestra la presencia visible, la posición, la forma y el espesor con la condición documental que el registro declara para cada atributo, su desglose por zonas y los registros de origen. Las condiciones se leen del modelo; el visor no las calcula ni las interpreta como clases de precisión. **Buscar pieza** permite localizar un elemento interior por nombre, nivel o identificador y verlo aislado. **Sección**, en el selector de vistas, abre un corte desplazable.

Con la pieza seleccionada, **Anotar** guarda el comentario, la pieza y el encuadre. Para los proyectos abiertos por enlace, **Observaciones → Compartir** genera una dirección que recupera el comentario, la selección, el plano de corte y la fotografía activa en otro navegador. El enlace contiene una copia de esa observación y la clave del proyecto en el fragmento. Entrégalo sólo a quienes deban acceder al modelo. Los cambios posteriores requieren compartir un enlace nuevo. Los proyectos importados localmente conservan el intercambio mediante JSON.

## Proyectos compartidos por enlace

Los archivos cifrados que se descargan quedan guardados en el navegador. En una visita posterior se usan de inmediato y solo se comprueba con el servidor que no hayan cambiado; si cambiaron, se descartan y se vuelven a descargar. La ficha del proyecto se pide siempre a la red cuando hay conexión.

Añadir `&modo=sencillo` a la dirección abre la **vista sencilla**, pensada para quien no es técnico: la misma consulta sin identificadores IFC, registros de origen, inventario ni herramientas de color y filtro. Se cambia de una vista a otra desde **Ayuda y atajos**. En el teléfono, la barra lateral muestra las herramientas principales y el botón de los tres puntos despliega el resto.

La dirección `?p=<proyecto>#<clave>` abre un caso cifrado. El navegador descifra sus archivos en memoria. La clave se distribuye en el enlace de revisión. El repositorio público sólo contiene los activos cifrados del caso. Para el desarrollo local, sirve la raíz del repositorio con `python -m http.server 8000` y abre `http://localhost:8000/plataforma/`.

Para preparar otro proyecto compartido, utiliza Python y la biblioteca `cryptography`. Desde la raíz del repositorio ejecuta, por ejemplo:

```powershell
python plataforma/herramientas/preparar_caso.py "D:/Trabajos/Sala" sala
```

El comando lee la carpeta de origen y crea `plataforma/casos/sala/` con los archivos cifrados. Imprime el enlace completo una sola vez. Guárdalo fuera del repositorio y envíalo por un canal privado a los revisores. Publica en GitHub únicamente la carpeta cifrada. El enlace funciona cuando GitHub Pages despliega el cambio. Si ya existe el código de proyecto, el comando se detiene para proteger la edición anterior.

La ficha del proyecto separa las estaciones y las fuentes de los controles de navegación. En Maluenda se reutiliza el modelo publicado para el TFM. La variante GLB descargable aplica transparencia al material de vidrio claro de la presentación para poder ver la escalera detrás del panel. Esta decisión de representación conserva la geometría y las propiedades de los elementos. Las vistas comparativas son aproximadas. El contraste visual por sí solo no establece desviaciones métricas.

Un material metálico pulido y sin textura (metalicidad 1 y rugosidad de hasta 0,05) se trata como espejo plano. El visor calcula la reflexión en cada cara plana que ocupe al menos una décima parte de la superficie de la pieza. Sin ese paso el panel se dibujaría en negro, porque glTF no describe lo que refleja. La reflexión se obtiene del propio modelo y no modifica el GLB ni sus propiedades.

Three.js, OrbitControls, GLTFLoader y Reflector se distribuyen con su licencia MIT en `vendor/LICENSE`. La plataforma se sirve sin servicios de pago ni llamadas a modelos de IA.
