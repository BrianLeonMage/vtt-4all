# Formato de libros de reglas (v1)

> **Estado:** implementado. Los esquemas viven en `packages/shared/src/book.ts`, la resolución de reglas
> en `packages/shared/src/rules.ts` y la biblioteca del servidor en `apps/server/src/library.ts`.
> Hay un ejemplo en [`ejemplos/libro-ejemplo.json`](ejemplos/libro-ejemplo.json).
>
> **¿Quieres escribir un libro?** La referencia campo por campo está en [guia-libros.md](guia-libros.md).
> Este documento explica el diseño y las decisiones.
> Pendiente: importar libros en `.zip` (por ahora solo el archivo `.json` único).

## Idea

Al crear una partida, el GM elige **bajo qué reglas** se juega: un **sistema** y uno o más **libros**.
Hoy solo existe el sistema D&D 5e (2024) con el libro SRD 5.2, pero cualquiera debe poder importar a
**su** servidor libros propios: conjuros, subclases, objetos, criaturas… o un libro de reglas completo.

## Conceptos

| Concepto | Qué es | ¿Se importa? |
|---|---|---|
| **Sistema** | El motor de reglas, en código: qué es una característica, cómo se calculan los PV, la competencia, los espacios de conjuro, las tiradas de ataque. También define **qué tipos de contenido** acepta y con qué campos. Ejemplo: `dnd5e-2024`. | No. Es código del proyecto. |
| **Libro** | Un paquete de **datos** para un sistema: clases, subclases, especies, trasfondos, dotes, conjuros, objetos, criaturas y estados. No lleva código. | Sí. |
| **Libro base** | Un libro completo: trae todo lo necesario para crear un personaje (al menos una clase, una especie y un trasfondo). Ejemplo: `srd-2024`. | Sí. |
| **Suplemento** | Un libro que agrega contenido y **depende** de otro (`requires`). Ejemplo: un libro casero con 4 subclases nuevas. | Sí. |
| **Reglas de la partida** | Lo que elige el GM: un sistema, un libro base y los suplementos que quiera, en orden. | — |

La regla práctica: **si el código tiene que entender un campo para calcular algo, ese campo lo define
el sistema**. El libro solo rellena valores. Lo que el código no entiende va como texto (`desc`).

### Lo que queda en el sistema `dnd5e-2024` (código)

- Características (FUE…CAR), habilidades y a qué característica van, escuelas de magia, tipos de daño, tamaños.
- Fórmulas: bono de competencia, PV con promedio, CA según armadura, CD y ataque de conjuro.
- Progresiones de lanzador: `full`, `half`, `pact` (tabla de espacios en código; el libro solo dice cuál usa cada clase).
- Competencia con armas por categoría: `martial`, `simple`, `simple+finesse-light`, `simple+light`.
- Generación de características: conjunto estándar y compra por puntos.

### Lo que pasa a ser contenido del libro SRD 5.2

Vive en `content/books/srd-2024/` con la estructura de carpetas del `.zip`. Clases, subclases,
especies y trasfondos (`content/classes.json`, etc.) se mantienen a mano; conjuros, objetos, criaturas,
dotes y estados los genera `npm run srd:import` desde Open5e, y la traducción `npm run srd:import-es`.

## Claves y referencias

- Cada entrada tiene una **clave** única dentro de su libro y de su colección: minúsculas, números y guiones (`fire-bolt`, `oath-of-glory`).
- Para referirse a algo de **otro** libro se antepone el id del libro: `srd-2024:wizard`. Sin prefijo, la referencia es al mismo libro.
- Una referencia solo puede apuntar al mismo libro o a libros de su `requires` (directos o indirectos).
- Las hojas de personaje guardan referencias completas (`srd-2024:fireball`). Las que hoy no tienen prefijo (`fireball`) se leen como `srd-2024:…`, así que los personajes actuales siguen funcionando.

## Estructura del archivo

Un libro es **un solo archivo JSON** (cómodo para homebrew chico) o un **.zip** con la misma
información repartida en carpetas (para libros grandes o con imágenes). El servidor convierte los dos
al mismo modelo.

### Archivo único

```json
{
  "format": 1,
  "book": { "...": "manifiesto, ver abajo" },
  "content": {
    "classes": [], "subclasses": [], "species": [], "backgrounds": [],
    "feats": [], "spells": [], "items": [], "creatures": [], "conditions": []
  },
  "i18n": {
    "en": { "spells": { "fire-bolt": { "name": "Fire Bolt", "desc": "…" } } }
  }
}
```

Todas las colecciones son opcionales.

### Zip

```
mi-libro.zip
├── book.json                 manifiesto (con "format": 1)
├── content/
│   ├── classes.json          una lista por colección
│   ├── subclasses.json
│   └── …
├── i18n/
│   └── en/
│       └── spells.json       traducción: { clave: { campos traducidos } }
└── images/                   opcional: retratos, tokens, ilustraciones
```

## Manifiesto (`book`)

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `id` | texto | sí | Único en el servidor. Minúsculas, números y guiones. Ejemplo: `srd-2024`. |
| `name` | texto | sí | En el idioma del libro. |
| `version` | texto | sí | Versión semántica (`1.2.0`). Permite actualizar un libro ya importado. |
| `system` | texto | sí | Sistema para el que está hecho: `dnd5e-2024`. |
| `systemVersion` | texto | no | Versión mínima del sistema que necesita (por si el sistema agrega campos). |
| `kind` | `base` o `supplement` | sí | |
| `requires` | lista de ids | no | Libros de los que depende. Un suplemento necesita al menos uno. |
| `language` | `es` o `en` | sí | Idioma del contenido de `content`. |
| `description` | texto | no | |
| `authors` | lista de textos | no | |
| `license` | texto | no | Ejemplo: `CC-BY-4.0`. Se muestra al elegir el libro. |
| `attribution` | texto | no | Texto de atribución que exige la licencia; se muestra en el compendio. |
| `url` | texto | no | Página del libro. |

## Idiomas

Igual que hoy: el contenido está en el idioma del libro (`language`) y cada traducción es una **capa**
con solo los campos traducidos (`i18n.<idioma>.<colección>.<clave>`). Lo que falta en una traducción se
muestra en el idioma original. Los textos que el código no traduce (números, dados, claves) no van en
la capa.

## Colecciones del sistema `dnd5e-2024`

Los esquemas exactos están en `packages/shared/src/book.ts`. Resumen:

### `classes`

| Campo | Notas |
|---|---|
| `key`, `name`, `desc` | |
| `hitDie` | 6, 8, 10 o 12 |
| `primary` | características principales (para sugerencias del cuestionario) |
| `saves` | dos características |
| `skillChoices`, `skillOptions` | cuántas habilidades elige y de cuáles (`null` = cualquiera) |
| `weaponProficiency` | `martial`, `simple`, `simple+finesse-light` o `simple+light` |
| `armorProficiency` | `light`, `medium`, `heavy`, `shields` |
| `spellcasting` | `null` o `{ ability, progression: full/half/pact, cantrips }` |
| `subclassLevel` | nivel en que se elige subclase (3 en 2024) |
| `styles` | estilos de juego para el cuestionario |
| `features` | rasgos por nivel: `{ level, name, desc }` |

### `subclasses`

| Campo | Notas |
|---|---|
| `key`, `name`, `desc` | |
| `class` | referencia a la clase (`srd-2024:wizard` si es de otro libro) |
| `features` | rasgos por nivel |
| `alwaysPrepared` | conjuros siempre preparados por nivel: `{ level, spells: [refs] }` (Dominio de la Vida, Juramento de Devoción…) |
| `spellListAdditions` | conjuros que se suman a la lista de su clase (Patrón Infernal) |

Esto es lo que resuelve la pregunta de las subclases: un suplemento casero agrega subclases para las
clases del SRD con `"class": "srd-2024:wizard"`, sin tocar el SRD.

### `species`

`key`, `name`, `desc`, `sizes` (`small`, `medium`…), `speed`, `traits` (`{ name, desc }`).

### `backgrounds`

`key`, `name`, `desc`, `abilities` (tres), `skills` (dos), `tools`, `equipment` (texto),
`feat` (referencia a una dote) y, si la dote lo necesita, `featOptions.spellList` (la clase cuya
lista usa Iniciado en la magia).

### `feats`, `spells`, `items`, `creatures`, `conditions`

Los mismos campos que el compendio actual (`CompendiumSpell`, `CompendiumItem`, etc. en
`packages/shared/src/compendium.ts`). En los conjuros, `classes` pasa a ser una lista de
**referencias** a clases, de modo que un libro puede agregar un conjuro a la lista del mago del SRD
(`"classes": ["srd-2024:wizard"]`) o al de una clase propia.

## Cómo se usa

1. **Libros del servidor.** Los que vienen con Vtt-4all están en `content/books/<id>/` (el SRD 5.2) y
   no se pueden borrar ni reemplazar. Los importados se guardan en la base de datos del servidor
   (tabla `books`, dentro de `data/`, que no se sube a Git).
2. **Importar** (página *Libros de reglas*, `POST /api/books`). **Cualquier usuario** puede importar un
   libro y queda disponible para todo el servidor. El servidor valida el formato, las dependencias y las
   referencias a otros libros, y responde con todos los problemas juntos. Importar un `id` que ya existe
   lo **actualiza** (solo quien lo importó o un administrador). Hay una sola versión de cada libro: las
   partidas y personajes usan siempre la última, así que al actualizar conviene no quitar claves.
3. **Borrar.** Solo quien lo importó o un administrador, y solo si ninguna partida, personaje ni otro
   libro lo usa.
4. **Crear partida.** El GM elige libro base y suplementos. La partida guarda `system` y `books`. Después
   el GM puede **agregar** suplementos (panel del GM), pero **no quitar** libros.
5. **Compendio de la partida.** El bestiario y las criaturas usan los libros de la partida; la hoja, el
   cuestionario y los conjuros usan los libros del personaje. Las claves no chocan entre libros porque
   cada referencia lleva su libro (`srd-2024:fireball`, `mi-libro:fireball`).
6. **Personajes.** Las reglas se eligen en el primer paso del cuestionario, quedan en la ficha
   (`rules`) y **no se pueden cambiar**. Un personaje solo puede unirse a una partida del mismo sistema
   que tenga todos sus libros (con sus dependencias).
7. **Datos anteriores.** Los personajes y partidas creados antes de los libros usan `srd-2024`, y sus
   referencias sin libro (`fighter`, `fireball`) se leen como `srd-2024:…`.

## Fuera de la v1

- **Efectos mecánicos de los rasgos** (por ejemplo, que Furia sume daño sola). En la v1 los rasgos son texto; los cálculos siguen saliendo de los campos que entiende el sistema.
- **Parches** sobre entradas de otro libro (cambiar un campo de una clase del SRD sin reemplazarla entera).
- **Otros sistemas** (por ejemplo, 5e 2014 u otro juego). El formato ya los separa con `system`, pero cada sistema nuevo es código.
- Compartir libros entre servidores desde la app.

## Fuera de la v1 (además de lo anterior)

- Importar `.zip` con imágenes.
- Guardar varias versiones de un libro y que cada partida elija cuál usa.
- Libros privados (visibles solo para las partidas de quien los importó).
