# Emplazamiento de la Torre Albarrana de Maluenda

La portada presenta la ortofoto del PNOA y el perímetro de la parcela catastral. El botón **Abrir visita BIM** abre la estación «Sala de entrada» de GROUNDSTATE. El botón **Emplazamiento** de GROUNDSTATE regresa al mapa.

La portada pública permite pegar el enlace privado de GROUNDSTATE. Si se llega desde el caso abierto, la portada retira la clave del fragmento antes de montar el visor Leia y la conserva en memoria hasta abrir la visita. La clave queda fuera de la configuración, del visor del mapa y del almacenamiento del navegador. Si se recarga la portada, se puede volver a introducir el enlace.

## Fuentes de la cartografía

- Ortofoto [PNOA Máxima Actualidad](https://pnoa.ign.es/web/portal/pnoa-imagen/ortofotos-pnoa-maxima-actualidad), servida por WMTS del IGN, capa `OI.OrthoimageCoverage`, matriz `GoogleMapsCompatible`. Atribución CC BY 4.0 scne.es.
- Perímetro de la parcela 50160A00900053, [WFS INSPIRE de la Dirección General del Catastro](https://www.idee.es/csw-codsi-idee/srv/api/records/ES_SDGC_CP_WFS), CC BY 4.0. El GeoJSON se derivó del GML en ETRS89 / UTM 30N, EPSG:25830, transformado a coordenadas geográficas en orden longitud, latitud. El encuadre se centra en el punto de referencia de la parcela.

La ortofoto corresponde al mosaico que sirve el IGN al consultar el mapa. La vista presenta el emplazamiento. La geometría de la torre se consulta en el modelo BIM.

## Compilación de Leia

El subdirectorio `leia/` contiene la distribución estática derivada de [Leia en fb6d500](https://github.com/leia-project/viewer/tree/fb6d500099e956850444776002d5abb7de8efa34). La adaptación fija la configuración del mapa, limita las variables copiadas al navegador y excluye el módulo de historias con GDAL del paquete de esta vista. Se distribuyen las licencias de Leia y Cesium junto a la compilación.

Para regenerar el paquete, obtener ese commit en una carpeta aparte y aplicar `leia-adaptacion.patch` al árbol original. Instalar las dependencias bloqueadas con Node 22 y `npm ci --ignore-scripts`. Definir `APP_URL` como `https://apuitox04.github.io/consulta-patrimonio/emplazamiento/leia` y `CONFIG_URL` como `/consulta-patrimonio/emplazamiento/config.json`. Compilar con `npm run build --adapter=static`. La distribución usa `index.html`, `favicon.ico`, `_app/` y `Cesium/` de `build/`; se acompaña de los avisos de licencia. En el HTML de la distribución, aplicar el título y la descripción de GROUNDSTATE para el mapa de Maluenda. Para probarlo en otro servidor, servir el repositorio bajo la ruta base `/consulta-patrimonio/`.
