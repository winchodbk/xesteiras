# Xesteiras

Gestión tranquila de una cabaña de caballos salvajes en el monte Xesteiras (Cuntis, Pontevedra), con un todoterreno para recorrerlo. Angular 22, TypeScript y Three.js, con la misma arquitectura que [Capivalle](https://github.com/winchodbk/capivalle): sin servidor y sin un solo archivo de imagen, modelo o sonido.

El relieve, las pistas y lo que crece en cada sitio (pinar, eucalipto, toxo, helecho, rozas y prados) son los de verdad: 2,6 × 2,6 km entre el curro (42°41'21.5"N 8°34'26.6"W) y la cumbre, a 715 m, con su radar meteorológico.

## Empezar

```bash
npm run setup        # instala dependencias (usa Node 24 aunque el global sea más antiguo)
npm start            # http://localhost:4200
npm run build:pages  # build estático en dist/xesteiras/browser, válido en cualquier subruta
```

## Controles

| Acción | Teclado y ratón | Móvil |
| --- | --- | --- |
| Conducir | Palanca de la pantalla, WASD o flechas, o mantener el ratón hacia donde ir | Palanca de la pantalla |
| Andar | Lo mismo | Palanca, o dejar el dedo puesto |
| Freno de mano | Espacio | |
| Gritar en el arreo | Espacio | Botón «¡Eeeh!» |
| Ficha de un caballo | Clic encima | Tocarlo |
| Siguiente jornada | N | Botón grande |
| Manadas, mapa, cuaderno | G, T, C | Botones |
| Volver a la pista, claxon, sonido | R, H, M | Mapa; botón de la nota |
| Calidad gráfica: baja, media o alta | Botón de las barras, o en la portada | Igual |
| Zoom | Rueda | Pellizcar |

## Cómo se juega

El tiempo solo pasa con **Siguiente jornada**: 8 por estación, 32 al año. Los caballos pastan, paren y se apañan solos; asomarse evita sorpresas.

- **Ronda**: pasar con el coche junto a los globos; los hitos naranjas del minimapa son los tramos de valla sin revisar. Tensa las vallas, enseña cómo están y descubre a los potros. Es opcional.
- **Toxo**: los caballos lo ramonean, más cuanta menos hierba hay. Se ve menguar en cada parcela y rebrota en primavera.
- **Fuga**: si una valla floja cede, hay que pagar el arreglo y se pierde la jornada.
- **Madera**: seis rodales. El primer día del otoño viene el maderista y ofrece por los maduros, con precios que cambian cada año. Si aceptas, su cuadrilla los corta y eliges qué replantar; si no, siguen creciendo.
- **A Rapa**: la quinta jornada del verano. Se arrea a los caballos al curro, se cobran las entradas y se decide qué vender.
- **Feria**: sangre nueva cada estación, mejor cuanta más fama.

## Decisiones por defecto

Todo está en `data/` y `core/`, con nombre propio, para poder afinarlo.

**Calendario**
- Partos: primavera, jornadas 2 a 7. Monta: verano 1. A Rapa: verano 5, porque el curro de Xesteiras es el segundo fin de semana de agosto.
- Se cría desde los 2 años. Una yegua en buen estado queda preñada cerca del 90 % de las veces; menos si pasa de 14 años. No cría si no hay macho para ella: hace falta uno adulto por cada 20 yeguas. Con más, ayudan al que manda los mejores adultos de su manada, y a cada yegua le toca el menos pariente.
- Los potros salen mitad machos, mitad hembras.

**Estrellas y genética**
- Cada caballo tiene una *casta* de 0 a 100. Estrellas: 2 desde 30, 3 desde 50, 4 desde 68 y 5 desde 84.
- El potro sale con la media de sus padres + 3, más suerte (desviación de unos 9 puntos), más o menos según las carnes de la madre.
- La capa sale de siete genes; el potro recibe uno del padre y otro de la madre por cada gen. Solo se guarda quiénes son sus padres, sin árbol genealógico.
- Consanguinidad: 25 % padre e hija o hermanos, 12,5 % medio hermanos, 0 los demás. Se avisa desde el 10 %. Un potro al 25 % pierde unos 22 puntos de casta, nace más débil y vale un 20 % menos.

**Precios**
- Base: potro 130 €, de un año 180 €, macho 210 €, yegua 240 €. Por estrellas: ×0,6, ×1, ×1,6, ×2,7 y ×4,5. Por capa: de ×1 (castaño) a ×3,4 (perla). También cuentan carnes, edad y fama (+1 % por punto, hasta +40 %).
- En la Rapa se cobra el precio entero; el tratante paga el 75 % cualquier día; la feria vende a un 130 %.

**A Rapa**
- La fiesta se cobra solo por entradas, a 2 €. Público: 35, más 10 por punto de fama, más 5 por caballo en el curro, con extra por capas raras y buenas estrellas. Si no entran todos, viene hasta un 40 % menos.
- Da unos 260 € el primer año y unos 2.200 € el décimo.
- Los que entran salen rapados y desparasitados. Los que no entran no se pueden vender ese día. Si prefieres no arrear, los vecinos juntan entre el 55 y el 75 %.

**Cuidados**
- Desparasitar cada 16 jornadas (dos veces al año, y la Rapa cuenta si entra al menos el 60 %): 8 € por caballo.
- Hierba seca: 3 € por caballo y jornada. Cada parcela mantiene 10 caballos: hierba para 8,5 (un 30 % más en primavera, un 40 % menos en invierno) y toxo para 4 más si está entero.
- Toxo: cada caballo come de 0,05 puntos por jornada en primavera a 0,2 en invierno; rebrota de 3 a 0,5, más cuanto más comido está. Con 10 caballos se queda a la mitad; con 14 o más se acaba.

**Extraviados**
- Cada 13 a 21 jornadas un vecino ve un caballo suelto fuera del cierre y queda por allí cuatro jornadas. El mapa señala la zona, no el sitio; cerca hay huellas y se oye relinchar.
- Con el coche encima se espanta. Se baja a pie y se arrea hasta un portillo, en el tramo de valla más cercano. A la tercera espantada se pierde hasta el día siguiente.
- Las fugas usan el mismo arreo: si los traes tú, se paga solo la valla y no se pierde la jornada; si no, los vecinos cobran por cabeza y se va el día.
- Con marca ajena se devuelve (gratificación y fama) o se queda uno con él (en la Rapa, 65 % de que lo reclamen, con multa). Sin marca es sangre nueva; a veces trae capa rara, mucha casta o viene preñada.

**Vallas**
- Con las cinco parcelas queda el cierre original, calcado de un croquis: los dos cortafuegos que se cruzan junto al curro, la pista de Mourigade y seis pasos canadienses. Al suroeste hay un risco que nunca llevó valla: no se revisa ni cede.
- Cada parcela es una sección de ese cierre. Lo que aún no se ha cercado se separa con alambradas provisionales, que se quitan al cercar lo de detrás.
- Lo calcula `python3 tools/bake-fences.py`, con los pasos donde una pista cruza la valla: hay que volver a lanzarlo si cambian las pistas.
- Pierden entre 1 y 5 puntos por jornada, más con lluvia, en invierno, con sobrepasto o con machos de más. Por debajo de 45 pueden ceder.
- Pasar cerca suma 9 puntos; reforzar cuesta 0,90 € por punto; la fuga, 90 € más 20 € por caballo y la jornada entera. Si no llega el dinero, se queda a deber.

**Madera**

| | Se corta a los | Vale | Cada año de más | Plantar |
| --- | --- | --- | --- | --- |
| Eucalipto | 3 años | 260 € | +8 %, hasta 3 años | 25 € |
| Pino | 5 años | 520 € | +10 %, hasta 5 años | 40 € |
| Carballo | 9 años | 1.250 € | +12 %, hasta 10 años | 80 € |

- El maderista paga entre un 20 % menos y un 25 % más, distinto para cada madera y cada año, y espera todo el otoño.

**Ampliaciones**: 700, 1.500, 2.800 y 4.500 €. Cada parcela es la querencia de una manada con su macho. Cuidando la cabaña, se llega a cercar todo hacia el año 9.

## Estructura

```
src/app/
  core/     Partida y reglas, sin Three.js ni interfaz
    game-state.service.ts    Fuente única de verdad (señales) y guardado
    rules.ts                 Lo que pasa cada jornada, precios, vallas, Rapa y avisos: funciones puras sobre la partida
    genetics.ts              Casta, capas, parentesco y cría
    persistence.service.ts   Único sitio que toca localStorage
    audio, detail, toast     Música y efectos sintetizados, calidad gráfica y avisos (*.service.ts)
  data/     Contenido: calendario, mapa, capas, nombres, hitos, relief.ts (relieve y pistas), cover.ts (lo que cubre el suelo) y fences.ts (cierres, generado)
  engine/   Three.js
    game.service.ts          Une partida y motor: modos, gestos y paso de jornada
    drive.ts                 Física del todoterreno
    herds.ts                 Manadas autónomas
    roundup.ts, grove.ts     Arreo y rodales de madera
    terrain.ts, ground.ts    Alturas, pistas y zonas; malla y pintura del suelo
    flora.ts, weather.ts     Plantas y obstáculos; lluvia, nieve, niebla y polvo
    models/                  Geometrías procedurales
  pages/    Portada y juego (el juego se carga aparte, con Three.js)
  ui/       Marcador, mapa, manadas, cuidados, feria, Rapa y cuaderno
```

**Partidas guardadas**: los campos nuevos se rellenan solos (`repair` en `game-state.service.ts`). Si cambia el significado de uno que ya existe, sube `SAVE_VERSION`.

## Publicar

Cada push a `master` o `main` compila y publica con `.github/workflows/pages.yml`.

## Datos del mapa

- Relieve: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), con datos de EU-DEM y SRTM.
- Cubierta del suelo y casas: calcadas a mano de la ortofoto [PNOA](https://pnoa.ign.es), © Instituto Geográfico Nacional, CC BY 4.0. Dentro de los cercados se mezclan además claros de pasto.
- Nombres: nomenclátor y mapa topográfico del [IGN](https://www.ign.es), CC BY 4.0.
- Pistas: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL. Dentro del cierre se han quitado las sendas por las que no pasa un coche.
