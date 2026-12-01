# Contenido y licencias

## Código

Todo el código de este repositorio está bajo licencia [MIT](../LICENSE).

## Reglas (SRD 5.2)

Vtt-4all usa el System Reference Document 5.2 (SRD 5.2), obtenido a través de [Open5e](https://open5e.com) ([open5e-api](https://github.com/open5e/open5e-api)).

El SRD es el libro de reglas base de Vtt-4all y vive en `content/books/srd-2024/`, en el [formato de libros](formato-libros.md): `content/` tiene clases, subclases, especies, trasfondos, dotes, conjuros, objetos, criaturas y estados, en inglés. Las clases, subclases, especies y trasfondos se mantienen a mano; el resto sale de Open5e. El servidor lo lee de ahí, sin conectarse a internet. Para regenerarlo cuando Open5e publique correcciones:

```bash
npm run srd:import
```

### Versión en español

`content/books/srd-2024/i18n/es/` contiene la traducción al español, que se muestra cuando la interfaz está en español. Lo que no está traducido aparece en inglés.

- Conjuros, objetos, criaturas y dotes: [traducción comunitaria del SRD 5.2.1](https://github.com/foundryvtt-sinregistrar/translate-dnd5e-sdr2-es) de BSMasacre, bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). La adaptamos al formato de Vtt-4all: quitamos las notas propias de Foundry y completamos con los valores del SRD en inglés (CD, daño, áreas) las partes que Foundry calcula al vuelo.
- Estados y algunos términos (propiedades de armas, alineamientos, sentidos): traducción del proyecto Vtt-4all.

Para regenerarla:

```bash
npm run srd:import-es
```

Cubre 339/339 conjuros, 331/331 criaturas, 17/17 dotes, 15/15 estados y 803/963 objetos (faltan sobre todo variantes de armas mágicas). En las criaturas, unas 230 de 1318 acciones y rasgos siguen en inglés porque dependen de datos que la traducción no incluye.

> This work includes material from the System Reference Document 5.2 ("SRD 5.2") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

Antes de publicar el release que empaquete el SRD, hay que comprobar que este texto de atribución coincida con el que exige la versión publicada del SRD 5.2.

## Qué no va en el repositorio

- Contenido de libros que no sean el SRD (Player's Handbook, Monster Manual, suplementos, etc.).
- JSON exportados de Foundry o Forge con contenido de pago, por ejemplo los importados con Plutonium o 5etools.
- Imágenes, íconos o logos de terceros, incluidos los íconos de Foundry y la marca D&D.

Cada usuario puede importar sus propios datos a **su** servidor. Eso queda en la carpeta `data/`, que no se sube a Git.

## Marcas

Vtt-4all no está afiliado ni respaldado por Wizards of the Coast, Foundry Gaming LLC ni The Forge. "Dungeons & Dragons" y "D&D" son marcas de Wizards of the Coast y no se usan en el nombre ni en el diseño del proyecto.
