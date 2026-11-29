# Contenido y licencias

## Código

Todo el código de este repositorio está bajo licencia [MIT](../LICENSE).

## Reglas (SRD 5.2)

Vtt-4all usa el System Reference Document 5.2 (SRD 5.2), obtenido a través de [Open5e](https://open5e.com) ([open5e-api](https://github.com/open5e/open5e-api)).

El contenido vive en `content/srd-2024/` (conjuros, objetos, criaturas, dotes y condiciones), en inglés. El servidor lo lee de ahí, sin conectarse a internet. Para regenerarlo cuando Open5e publique correcciones:

```bash
npm run srd:import
```

Las traducciones al español llegarán más adelante.

> This work includes material from the System Reference Document 5.2 ("SRD 5.2") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

Antes de publicar el release que empaquete el SRD, hay que comprobar que este texto de atribución coincida con el que exige la versión publicada del SRD 5.2.

## Qué no va en el repositorio

- Contenido de libros que no sean el SRD (Player's Handbook, Monster Manual, suplementos, etc.).
- JSON exportados de Foundry o Forge con contenido de pago, por ejemplo los importados con Plutonium o 5etools.
- Imágenes, íconos o logos de terceros, incluidos los íconos de Foundry y la marca D&D.

Cada usuario puede importar sus propios datos a **su** servidor. Eso queda en la carpeta `data/`, que no se sube a Git.

## Marcas

Vtt-4all no está afiliado ni respaldado por Wizards of the Coast, Foundry Gaming LLC ni The Forge. "Dungeons & Dragons" y "D&D" son marcas de Wizards of the Coast y no se usan en el nombre ni en el diseño del proyecto.
