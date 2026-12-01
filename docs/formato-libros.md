# Formato de libros de reglas (borrador v1)

> **Estado:** propuesta para discutir. Nada de esto está conectado todavía: los esquemas viven en
> `packages/shared/src/book.ts` y hay un ejemplo en [`ejemplos/libro-ejemplo.json`](ejemplos/libro-ejemplo.json).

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

Todo lo que hoy está fijo en `packages/shared/src/srd.ts` además de `content/srd-2024/`:
`CLASSES`, `SPECIES`, `BACKGROUNDS`, `SUBCLASSES` y la lista de Iniciado en la magia por trasfondo.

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

1. **Libros del servidor.** Los que vienen con Vtt-4all están en `content/books/<id>/` (el SRD 5.2).
   Los importados se guardan en `data/books/<id>/`, que no se sube a Git, igual que hoy.
2. **Importar.** Se sube el `.json` o el `.zip`. El servidor valida el formato y las referencias y
   responde con todos los problemas juntos (clave repetida, referencia a un libro que no está, campo
   inválido). Si el `id` ya existe con otra versión, ofrece actualizarlo.
3. **Crear partida.** El GM elige sistema → libro base → suplementos. Las reglas de la partida se
   guardan en la partida (`system` y `books`, en orden).
4. **Compendio de la partida.** El compendio, el cuestionario y los ataques usan solo los libros de la
   partida. Si dos libros traen la misma clave en la misma colección, gana el que va **después** en la
   lista (así un suplemento puede corregir una entrada).
5. **Personajes.** Cada personaje guarda el sistema y los libros con los que se creó. Solo puede
   unirse a partidas del mismo sistema; si usa algo de un libro que la partida no tiene, se avisa al GM.

## Fuera de la v1

- **Efectos mecánicos de los rasgos** (por ejemplo, que Furia sume daño sola). En la v1 los rasgos son texto; los cálculos siguen saliendo de los campos que entiende el sistema.
- **Parches** sobre entradas de otro libro (cambiar un campo de una clase del SRD sin reemplazarla entera).
- **Otros sistemas** (por ejemplo, 5e 2014 u otro juego). El formato ya los separa con `system`, pero cada sistema nuevo es código.
- Compartir libros entre servidores desde la app.

## Preguntas abiertas

1. **¿Quién importa libros?** ¿Solo el administrador del servidor (el primer usuario), o cualquier GM? Si es cualquier GM, ¿lo ve todo el servidor o solo sus partidas?
2. **¿Los personajes pertenecen a unas reglas?** Hoy se crean fuera de las partidas. Opciones: elegir las reglas al crear el personaje, o crearlo desde la partida con las reglas de esa partida.
3. **¿Se pueden cambiar los libros de una partida ya empezada?** Agregar suplementos parece seguro; quitar uno puede dejar personajes con conjuros o subclases que ya no existen.
4. **Versiones.** Al actualizar un libro, ¿las partidas usan siempre la última versión o se quedan con la que tenían?
