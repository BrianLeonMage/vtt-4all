# Guía para crear libros de reglas

Esta guía explica, campo por campo, cómo escribir un libro de reglas para Vtt-4all: qué va en cada
colección, qué valores acepta cada campo y qué usa la app para calcular. Para el porqué del diseño
(sistemas, libros base, suplementos, decisiones) ver [formato-libros.md](formato-libros.md).

- Ejemplo completo y válido: [`ejemplos/libro-ejemplo.json`](ejemplos/libro-ejemplo.json).
- Libro base real (el SRD 5.2): [`content/books/srd-2024`](../content/books/srd-2024).
- Esquemas exactos (la fuente de verdad si esta guía y el código no coinciden): `packages/shared/src/book.ts`.

## Índice

1. [Antes de empezar](#antes-de-empezar)
2. [El archivo](#el-archivo)
3. [Manifiesto (`book`)](#manifiesto-book)
4. [Claves y referencias](#claves-y-referencias)
5. [Valores fijos del sistema](#valores-fijos-del-sistema)
6. [Clases (`classes`)](#clases-classes)
7. [Subclases (`subclasses`)](#subclases-subclasses)
8. [Especies (`species`)](#especies-species)
9. [Trasfondos (`backgrounds`)](#trasfondos-backgrounds)
10. [Dotes (`feats`)](#dotes-feats)
11. [Conjuros (`spells`)](#conjuros-spells)
12. [Objetos (`items`)](#objetos-items)
13. [Criaturas (`creatures`)](#criaturas-creatures)
14. [Estados (`conditions`)](#estados-conditions)
15. [Traducciones (`i18n`)](#traducciones-i18n)
16. [Importar y actualizar](#importar-y-actualizar)
17. [Errores comunes](#errores-comunes)

## Antes de empezar

Decide qué tipo de libro vas a hacer:

- **Suplemento** (lo más común): agrega contenido a otro libro, por ejemplo unas subclases, conjuros
  u objetos caseros para usar con el SRD. Declara de qué libro depende en `requires`.
- **Libro base**: unas reglas completas con las que se pueden crear personajes desde cero. Tiene que
  traer al menos una clase, una especie y un trasfondo.

Tres reglas que conviene tener presentes desde el principio:

1. **La app solo calcula con los campos que entiende.** Todo lo demás (rasgos, descripciones,
   beneficios) es texto que se muestra tal cual. Un rasgo como "Furia" se lee en la hoja, pero no suma
   daño solo.
2. **Algunos valores van siempre en inglés**, aunque el libro esté en español: tipos de daño,
   propiedades de armas, escuelas de magia y otros identificadores. Están en
   [Valores fijos del sistema](#valores-fijos-del-sistema).
3. **No incluyas contenido con derechos de autor** si vas a compartir el libro (por ejemplo, texto del
   Player's Handbook). Ver [contenido-y-licencias.md](contenido-y-licencias.md). Cada servidor puede
   importar lo que su dueño tenga derecho a usar.

## El archivo

Un libro es un archivo **JSON** con esta forma. Todas las colecciones de `content` son opcionales:
pon solo las que tu libro trae.

```json
{
  "format": 1,
  "book": { "id": "mi-libro", "name": "Mi libro", "version": "1.0.0", "system": "dnd5e-2024",
            "kind": "supplement", "requires": ["srd-2024"], "language": "es" },
  "content": {
    "classes": [],
    "subclasses": [],
    "species": [],
    "backgrounds": [],
    "feats": [],
    "spells": [],
    "items": [],
    "creatures": [],
    "conditions": []
  },
  "i18n": {}
}
```

- `format` es siempre `1` (la versión del formato, no la de tu libro).
- El archivo puede pesar hasta 30 MB.
- Los libros que vienen con Vtt-4all se guardan en carpetas, con la misma información repartida:
  `book.json` (manifiesto con `format`), `content/<colección>.json` (una lista por colección) e
  `i18n/<idioma>/<colección>.json`. Por ahora la app importa solo el archivo `.json` único.

## Manifiesto (`book`)

| Campo | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `id` | texto | sí | Identificador único en el servidor. Minúsculas, números y guiones: `faros-y-tormentas`. No se puede cambiar después: es lo que guardan partidas y personajes. |
| `name` | texto (1–120) | sí | Nombre que se muestra, en el idioma del libro. |
| `version` | `X.Y.Z` | sí | Versión de tu libro, por ejemplo `1.2.0`. Súbela al publicar cambios. |
| `system` | `dnd5e-2024` | sí | Sistema de reglas. Por ahora solo existe este. |
| `systemVersion` | `X.Y.Z` | no | Versión mínima del sistema que necesitas. Déjalo vacío. |
| `kind` | `base` o `supplement` | sí | Ver [Antes de empezar](#antes-de-empezar). |
| `requires` | lista de ids | no* | Libros de los que depende, por ejemplo `["srd-2024"]`. *Un suplemento necesita al menos uno. No puede incluirse a sí mismo. |
| `language` | `es` o `en` | sí | Idioma en el que está escrito `content`. |
| `description` | texto (hasta 4000) | no | Se muestra en la página de libros. |
| `authors` | lista de textos | no | |
| `license` | texto | no | Por ejemplo `CC-BY-4.0`. Se muestra en la página de libros. |
| `attribution` | texto | no | Texto de atribución que exija la licencia. |
| `url` | URL | no | Página del libro. |

## Claves y referencias

Cada entrada de cada colección tiene una **clave** (`key`):

- Minúsculas, números y guiones; sin espacios ni acentos: `rayo-del-faro`, `dominio-del-faro`.
- Única **dentro de su colección** en tu libro (puede haber un conjuro y un objeto con la misma clave).
- No la cambies al actualizar el libro: los personajes y partidas guardan la clave, no el nombre.

Para apuntar a otra entrada se usa una **referencia**:

| Escribes | Apunta a |
|---|---|
| `wizard` | la entrada `wizard` de **tu mismo libro** |
| `srd-2024:wizard` | la entrada `wizard` del libro `srd-2024` |

Solo puedes referirte a tu propio libro o a libros que estén en tu `requires` (o en los `requires` de
esos). Qué colección se busca depende del campo: `class` de una subclase busca en `classes`,
`spells` busca en `spells`, etc.

Claves del SRD que se usan a menudo:

- Clases: `barbarian`, `bard`, `cleric`, `druid`, `fighter`, `monk`, `paladin`, `ranger`, `rogue`, `sorcerer`, `warlock`, `wizard`.
- Especies: `dragonborn`, `dwarf`, `elf`, `gnome`, `goliath`, `halfling`, `human`, `orc`, `tiefling`.
- Trasfondos: `acolyte`, `criminal`, `sage`, `soldier`.
- Dotes de origen: `alert`, `magic-initiate`, `savage-attacker`, `skilled`.
- Conjuros y objetos: la clave es el nombre en inglés en minúsculas con guiones (`fireball`, `cure-wounds`, `longsword`, `chain-mail`). Para buscarla, abre `content/books/srd-2024/content/spells.json` o `items.json`.

## Valores fijos del sistema

Estos valores los entiende el código y **no se traducen**: escríbelos siempre así.

| Qué | Valores |
|---|---|
| Características | `str`, `dex`, `con`, `int`, `wis`, `cha` |
| Habilidades | `acrobatics`, `animalHandling`, `arcana`, `athletics`, `deception`, `history`, `insight`, `intimidation`, `investigation`, `medicine`, `nature`, `perception`, `performance`, `persuasion`, `religion`, `sleightOfHand`, `stealth`, `survival` |
| Escuelas de magia | `abjuration`, `conjuration`, `divination`, `enchantment`, `evocation`, `illusion`, `necromancy`, `transmutation` |
| Tipos de daño | `acid`, `bludgeoning`, `cold`, `fire`, `force`, `lightning`, `necrotic`, `piercing`, `poison`, `psychic`, `radiant`, `slashing`, `thunder` |
| Competencia con armas | `martial` (sencillas y marciales), `simple` (sencillas), `simple+finesse-light` (sencillas y marciales sutiles o ligeras), `simple+light` (sencillas y marciales ligeras) |
| Competencia con armaduras | `light`, `medium`, `heavy`, `shields` |
| Progresión de lanzador | `full`, `half`, `pact` (ver [Clases](#clases-classes)) |
| Estilos de juego | `melee`, `ranged`, `magic`, `support`, `stealth` |
| Tamaños | personajes: `tiny`, `small`, `medium`, `large`; criaturas además `huge`, `gargantuan` |

**Dados.** Donde un campo pide dados (`damage`), escribe una fórmula de tirada: `1d8`, `2d6+3`, `8d6`.

## Clases (`classes`)

```json
{
  "key": "guardian-del-faro",
  "name": "Guardián del faro",
  "desc": "Vigilantes de la costa que combinan acero y luz.",
  "hitDie": 10,
  "primary": ["str", "wis"],
  "saves": ["str", "wis"],
  "skillChoices": 2,
  "skillOptions": ["athletics", "insight", "perception", "survival"],
  "weaponProficiency": "martial",
  "armorProficiency": ["light", "medium", "shields"],
  "spellcasting": { "ability": "wis", "progression": "half", "cantrips": false },
  "subclassLevel": 3,
  "styles": ["melee", "support"],
  "features": [
    { "level": 1, "name": "Linterna", "desc": "Llevas una luz que no se apaga…" },
    { "level": 5, "name": "Ataque extra", "desc": "Atacas dos veces…" }
  ]
}
```

| Campo | Tipo | Obligatorio | Qué hace en la app |
|---|---|---|---|
| `key`, `name` | | sí | |
| `desc` | texto | no | Descripción. |
| `hitDie` | 6, 8, 10 o 12 | sí | Dado de golpe. PV: el dado completo a nivel 1 y, en cada nivel siguiente, la mitad + 1; cada nivel suma la CON (mínimo 1 PV por nivel). |
| `primary` | 1 a 3 características | sí | El cuestionario reparte el conjunto estándar empezando por estas. |
| `saves` | 2 características | sí | Salvaciones con competencia. |
| `skillChoices` | número 0–18 | sí | Cuántas habilidades elige el jugador. |
| `skillOptions` | lista de habilidades o `null` | sí | Entre cuáles elige. `null` = cualquiera. |
| `weaponProficiency` | ver tabla de valores | sí | Decide si el personaje suma la competencia al atacar con cada arma. |
| `armorProficiency` | lista | no | Informativo por ahora. |
| `spellcasting` | objeto o `null` | no | `null` si la clase no lanza conjuros. |
| `spellcasting.ability` | característica | | CD y ataque de conjuro. |
| `spellcasting.progression` | `full`, `half`, `pact` | | Nivel de conjuro más alto según el nivel: **full** = la mitad del nivel redondeando arriba (hasta 9); **half** = un cuarto del nivel redondeando arriba (hasta 5); **pact** = como full hasta 5, y 6–9 a los niveles 11, 13, 15 y 17. Los jugadores solo ven en el compendio los conjuros de su lista hasta ese nivel. |
| `spellcasting.cantrips` | sí/no | | Si la clase aprende trucos de su lista. |
| `subclassLevel` | 1–20 | no (3) | Desde qué nivel se elige subclase. |
| `styles` | lista de estilos | no | El cuestionario sugiere la clase a quien elige esos estilos. |
| `features` | lista de rasgos | no | `{ level, name, desc }`. La hoja muestra los alcanzados según el nivel. Son texto. |

**La lista de conjuros de la clase** no se escribe aquí: cada conjuro dice a qué clases pertenece
(ver [Conjuros](#conjuros-spells)). Para una clase nueva, pon su referencia en el campo `classes` de
tus conjuros. Para darle conjuros del SRD, usa `spellListAdditions` en una subclase o crea conjuros
propios.

## Subclases (`subclasses`)

```json
{
  "key": "dominio-del-faro",
  "name": "Dominio del Faro",
  "desc": "Clérigos que guían a los perdidos.",
  "class": "srd-2024:cleric",
  "features": [{ "level": 3, "name": "Luz que guía", "desc": "…" }],
  "alwaysPrepared": [
    { "level": 3, "spells": ["srd-2024:light", "srd-2024:guiding-bolt"] },
    { "level": 5, "spells": ["srd-2024:daylight"] }
  ],
  "spellListAdditions": ["rayo-del-faro"]
}
```

| Campo | Tipo | Obligatorio | Qué hace en la app |
|---|---|---|---|
| `key`, `name` | | sí | |
| `desc` | texto | no | |
| `class` | referencia a clase | sí | La subclase aparece para esa clase cuando el personaje llega a su `subclassLevel`. |
| `features` | lista de rasgos | no | Se muestran en la hoja según el nivel. |
| `alwaysPrepared` | lista de `{ level, spells }` | no | Conjuros siempre preparados desde ese nivel de personaje. Se guarda y se valida, pero la app todavía no los agrega solos a la hoja. |
| `spellListAdditions` | referencias a conjuros | no | Se suman a la lista de la clase **para quien tenga esta subclase**, con el mismo límite de nivel de conjuro. |

## Especies (`species`)

```json
{
  "key": "triton-costero",
  "name": "Tritón costero",
  "desc": "…",
  "sizes": ["medium"],
  "speed": 30,
  "traits": [{ "name": "Anfibio", "desc": "Respiras aire y agua." }]
}
```

| Campo | Tipo | Obligatorio | Qué hace en la app |
|---|---|---|---|
| `key`, `name` | | sí | |
| `desc` | texto | no | |
| `sizes` | lista de tamaños (al menos uno) | sí | Si hay más de uno, el jugador elige en el cuestionario. |
| `speed` | número 0–120 (pies) | sí | Velocidad de la hoja. |
| `traits` | lista de `{ name, desc }` | no | Texto. |

## Trasfondos (`backgrounds`)

```json
{
  "key": "farero",
  "name": "Farero",
  "desc": "Cuidaste un faro en una costa peligrosa.",
  "abilities": ["con", "wis", "cha"],
  "skills": ["perception", "survival"],
  "tools": "Herramientas de navegante",
  "equipment": "Lámpara, aceite, cuerda, 10 po.",
  "feat": "srd-2024:magic-initiate",
  "featOptions": { "spellList": "srd-2024:cleric" }
}
```

| Campo | Tipo | Obligatorio | Qué hace en la app |
|---|---|---|---|
| `key`, `name` | | sí | |
| `desc` | texto | no | |
| `abilities` | 3 características | sí | Las que el trasfondo puede aumentar (+2/+1 o +1/+1/+1). |
| `skills` | 2 habilidades | sí | Competencias del trasfondo. El jugador no puede volver a elegirlas como habilidades de clase. |
| `tools` | texto | no | Informativo. |
| `equipment` | texto | no | Informativo. |
| `feat` | referencia a dote o `null` | no | Dote de origen; la hoja muestra su nombre. |
| `featOptions.spellList` | referencia a clase | no | Si la dote da conjuros de una lista (como Iniciado en la magia), el personaje ve en el compendio los **trucos y conjuros de nivel 1** de esa clase, aunque la suya no lance conjuros. |

## Dotes (`feats`)

```json
{
  "key": "vigia",
  "name": "Vigía",
  "type": "Origin",
  "prerequisite": "",
  "desc": "Pasaste noches enteras mirando el horizonte.",
  "benefits": [{ "name": "Ojo atento", "desc": "Tienes Ventaja en las pruebas de Percepción para ver a lo lejos." }]
}
```

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `key`, `name` | | sí | |
| `type` | texto | sí | Tipo de dote. El SRD usa `Origin`, `General`, `Fighting Style`, `Epic Boon`. |
| `prerequisite` | texto | no | Por ejemplo `Level 4+`. |
| `desc` | texto | no | |
| `benefits` | lista de `{ name, desc }` | no | Texto. |

## Conjuros (`spells`)

```json
{
  "key": "rayo-del-faro",
  "name": "Rayo del faro",
  "level": 1,
  "school": "evocation",
  "castingTime": "1 acción",
  "ritual": false,
  "concentration": false,
  "range": "120 pies",
  "components": { "v": true, "s": true, "m": false, "material": null },
  "duration": "Instantáneo",
  "classes": ["srd-2024:cleric", "srd-2024:paladin"],
  "desc": "Un haz de luz golpea a una criatura. Haz un ataque de conjuro a distancia…",
  "higherLevel": "El daño aumenta 1d8 por cada nivel de espacio por encima de 1.",
  "attack": true,
  "save": null,
  "damage": "2d8",
  "damageTypes": ["radiant"],
  "castingOptions": [
    { "slotLevel": 2, "damage": "3d8", "targets": 1 },
    { "slotLevel": 3, "damage": "4d8", "targets": 1 }
  ]
}
```

| Campo | Tipo | Obligatorio | Qué hace en la app |
|---|---|---|---|
| `key`, `name` | | sí | |
| `level` | 0–9 | sí | 0 = truco. |
| `school` | escuela (en inglés) | sí | |
| `castingTime`, `range`, `duration` | texto (hasta 300) | sí | Se muestran tal cual. |
| `ritual`, `concentration` | sí/no | no | Se muestran como R y C. |
| `components` | `{ v, s, m, material }` | sí | `material` es el texto del componente material, o `null`. |
| `classes` | referencias a clases | sí | **Define la lista de conjuros de cada clase.** Un conjuro con `srd-2024:wizard` aparece para los magos del SRD. |
| `desc` | texto | no | |
| `higherLevel` | texto o `null` | no | "A niveles superiores". |
| `attack` | sí/no | no | Si es `true`, el conjuro aparece como opción en el menú **Atacar** del mapa (si el personaje lo tiene en su hoja): se tira el ataque contra la CA del objetivo y, si impacta y tiene `damage`, el daño. |
| `save` | característica o `null` | no | Salvación que pide. Informativo por ahora (los conjuros de salvación no se tiran solos). |
| `damage` | dados o `null` | no | Daño base. |
| `damageTypes` | tipos de daño (en inglés) | no | El primero se usa para resistencias, inmunidades y vulnerabilidades del objetivo. |
| `castingOptions` | lista | no | Daño escalado. Con `slotLevel`: daño al lanzarlo con un espacio de ese nivel. Con `characterLevel` (trucos): daño desde ese nivel de personaje. `targets` es informativo. |

## Objetos (`items`)

```json
{
  "key": "lanza-de-arpon",
  "name": "Lanza de arpón",
  "kind": "weapon",
  "category": "weapon",
  "cost": 5,
  "weight": 3,
  "desc": "Una lanza con garfio para cazar en el mar.",
  "rarity": null,
  "attunement": null,
  "weapon": {
    "damage": "1d8",
    "damageType": "piercing",
    "simple": false,
    "range": 20,
    "longRange": 60,
    "properties": ["Thrown (Range 20/60)", "Versatile (1d10)"]
  },
  "armor": null
}
```

| Campo | Tipo | Obligatorio | Qué hace en la app |
|---|---|---|---|
| `key`, `name` | | sí | Ver la nota del bonus mágico abajo. |
| `kind` | `gear`, `weapon`, `armor`, `magic` | sí | Filtro del buscador del inventario. |
| `category` | texto | sí | Por ejemplo `weapon`, `armor`, `potion`, `wand`, `wondrous-item`, `adventuring-gear`, `ammunition`. Las del SRD tienen traducción en la interfaz. |
| `cost` | número (po) | sí | |
| `weight` | número (libras) | sí | Suma al peso cargado del inventario. |
| `desc` | texto | no | |
| `rarity` | texto o `null` | no | `common`, `uncommon`, `rare`, `very-rare`, `legendary`, `artifact`. |
| `attunement` | texto o `null` | no | Requisito de sintonía, o `null`. |
| `weapon` | objeto o `null` | no | Si es un arma. Al equiparla aparece como opción de ataque. |
| `weapon.damage` | dados | | Daño base; la app suma el modificador de característica. |
| `weapon.damageType` | tipo de daño (en inglés) | | |
| `weapon.simple` | sí/no | | `true` = arma sencilla; `false` = marcial. Junto con la competencia de la clase decide si se suma la competencia. |
| `weapon.range`, `weapon.longRange` | pies o `null` | | Alcance a distancia. |
| `weapon.properties` | lista de textos | | **Se leen por cómo empiezan, en inglés:** `Finesse` (usa la mejor de FUE y DES), `Light`, `Thrown` (arrojadiza, usa FUE), `Ammunition` (a distancia, usa DES). Lo que va entre paréntesis es libre. Las demás propiedades son informativas. |
| `armor` | objeto o `null` | no | Si es armadura o escudo. Equipada calcula la CA. |
| `armor.acBase` | 0–30 | | CA base de la armadura, o lo que suma el escudo. |
| `armor.addDex` | sí/no | | Si suma la DES. |
| `armor.dexCap` | 0–10 o `null` | | Máximo de DES que suma (2 en las medianas), o `null` sin límite. |
| `armor.stealthDisadvantage`, `armor.strength` | | | Informativos. |

Dos reglas que hoy salen del **nombre** del objeto:

- **Bonus mágico:** si el nombre lleva `+1`, `+2` o `+3` (por ejemplo `Lanza de arpón +1`), las armas
  suman ese bonus al ataque y al daño, y las armaduras a la CA.
- **Escudos:** un objeto con `armor` cuenta como escudo (se suma a la armadura en vez de reemplazarla)
  solo si su nombre contiene la palabra inglesa `shield` y su `acBase` es 3 o menos. En un libro en
  español, un "Escudo de coral" se tomaría como armadura. Mientras no haya un campo propio para esto,
  ponle un nombre en inglés en el contenido (`"language": "en"`) y el nombre en español en la
  traducción, o escribe `Escudo (shield) de coral`.

## Criaturas (`creatures`)

```json
{
  "key": "sirena-de-niebla",
  "name": "Sirena de niebla",
  "size": "medium",
  "type": "fey",
  "alignment": "chaotic neutral",
  "armorClass": 13,
  "armorDetail": "",
  "hitPoints": 33,
  "hitDice": "6d8 + 6",
  "initiative": 3,
  "speed": { "walk": 10, "swim": 40 },
  "abilities": { "str": 10, "dex": 16, "con": 12, "int": 11, "wis": 12, "cha": 17 },
  "saves": { "cha": 5 },
  "skills": { "deception": 5 },
  "senses": "Darkvision 60 ft.",
  "passivePerception": 11,
  "languages": "Common, Sylvan",
  "challenge": "2",
  "vulnerabilities": "",
  "resistances": "cold",
  "immunities": "",
  "conditionImmunities": "",
  "traits": [{ "name": "Anfibia", "desc": "Respira aire y agua." }],
  "actions": [
    {
      "name": "Garras",
      "desc": "Ataque cuerpo a cuerpo: +5, alcance 5 pies. 8 (2d4 + 3) de daño cortante.",
      "type": "ACTION",
      "legendaryCost": null,
      "attack": {
        "toHit": 5, "damage": "2d4+3", "damageType": "slashing",
        "extraDamage": null, "extraDamageType": null,
        "reach": 5, "range": null, "longRange": null
      }
    }
  ]
}
```

| Campo | Tipo | Obligatorio | Qué hace en la app |
|---|---|---|---|
| `key`, `name` | | sí | |
| `size` | tamaño (en inglés) | sí | Tamaño del token al ponerla en el mapa: `tiny` ½, `small`/`medium` 1, `large` 2, `huge` 3, `gargantuan` 4. |
| `type`, `alignment` | texto | `type` sí | `type` es un filtro del bestiario (`beast`, `undead`, `fey`…). |
| `armorClass` | 0–40 | sí | Se compara con las tiradas de ataque. |
| `armorDetail` | texto | no | Por ejemplo `natural armor`. |
| `hitPoints` | número ≥ 1 | sí | PV del token. |
| `hitDice`, `initiative` | | no | Informativos. |
| `speed` | `{ walk, fly, swim, climb, burrow, hover }` | sí | Pies; `hover` es `true`/`false`. |
| `abilities` | las 6 características | sí | Puntuaciones. |
| `saves`, `skills` | `{ clave: bono }` | no | Solo las que tienen competencia. Las habilidades usan los ids del sistema. |
| `senses`, `languages` | texto | no | |
| `passivePerception` | número o `null` | no | |
| `challenge` | texto | sí | `"1/4"`, `"2"`, `"10"`. |
| `vulnerabilities`, `resistances`, `immunities` | texto | no | **Tipos de daño en inglés separados por comas** (`"cold, fire"`): la app los usa al aplicar daño (doble, mitad, cero). |
| `conditionImmunities` | texto | no | Informativo. |
| `traits` | lista de `{ name, desc }` | no | Texto. |
| `actions` | lista de acciones | no | Ver abajo. |

**Acciones:**

| Campo | Notas |
|---|---|
| `name`, `desc` | Texto. |
| `type` | `ACTION`, `BONUS_ACTION`, `REACTION` o `LEGENDARY_ACTION`: agrupa las acciones en la ficha. |
| `legendaryCost` | Costo en acciones legendarias, o `null`. |
| `attack` | Si la acción es un ataque, el GM puede usarla desde el menú **Atacar**. `null` u omitido si no lo es. |
| `attack.toHit` | Bono al ataque. |
| `attack.damage`, `attack.damageType` | Daño (dados) y tipo (en inglés). |
| `attack.extraDamage`, `attack.extraDamageType` | Daño adicional, o `null`. |
| `attack.reach`, `attack.range`, `attack.longRange` | Pies, o `null`. |

## Estados (`conditions`)

```json
{ "key": "empapado", "name": "Empapado", "desc": "Tienes Desventaja en las pruebas para encender fuego." }
```

`key`, `name` (obligatorios) y `desc`. Son texto.

## Traducciones (`i18n`)

El contenido de `content` está en el idioma de `book.language`. Para ofrecerlo en otro idioma, agrega
una **capa de traducción**: por idioma, por colección y por clave, **solo los campos que cambian**.

```json
"i18n": {
  "en": {
    "subclasses": { "dominio-del-faro": { "name": "Lighthouse Domain", "desc": "Clerics who guide the lost." } },
    "spells": { "rayo-del-faro": { "name": "Lighthouse Beam", "castingTime": "1 action", "range": "120 feet" } }
  }
}
```

- Lo que no está traducido se muestra en el idioma original.
- Un campo traducido reemplaza al original completo. En listas (`features`, `traits`, `actions`,
  `benefits`), traduce la lista entera, con todos sus elementos.
- **No traduzcas** claves, referencias, números, dados ni los [valores fijos del
  sistema](#valores-fijos-del-sistema): la app no los reconocería.
- Al buscar en el compendio también se encuentra cada entrada por su nombre en los otros idiomas.

## Importar y actualizar

1. Entra a **Libros de reglas** (enlace junto a "Partidas" en la página de inicio).
2. **Elegir archivo…** y selecciona tu `.json`.
3. Si hay problemas, la app muestra todos juntos, con la ruta del campo, por ejemplo
   `content.spells.3.school: Invalid enum value`. El número es la posición en la lista, contando desde 0.
4. Si está bien, el libro queda disponible para todo el servidor: al crear una partida o un
   personaje aparece como libro base o como suplemento.

Para **actualizar**, sube el archivo de nuevo con el mismo `id` (y una `version` mayor). Solo puede
hacerlo quien lo importó, o un administrador. Todas las partidas y personajes pasan a usar la versión
nueva, así que:

- **No quites ni renombres claves** que ya estén en uso: los personajes que las usen mostrarán un
  aviso de contenido faltante.
- Cambiar nombres, descripciones y valores sí es seguro.

Un libro importado solo se puede **borrar** si ninguna partida, personaje ni otro libro lo usa.

## Errores comunes

| Mensaje | Causa y solución |
|---|---|
| `Usa minúsculas, números y guiones` | Una clave o `id` tiene mayúsculas, espacios, tildes o `ñ`. Usa `farero`, no `Farero` ni `fareró`. |
| `Clave repetida: …` | Dos entradas de la misma colección tienen la misma clave. |
| `…: no existe en classes` (u otra colección) | Una referencia sin prefijo apunta a algo que no está en tu libro. Si es del SRD, escribe `srd-2024:…`. |
| `…: el libro X no está en "requires"` | Usas una referencia `X:…` pero no declaraste `X` en `requires`. |
| `… no existe en srd-2024` | La clave no está en ese libro. Revisa cómo está escrita en sus archivos. |
| `Falta el libro X en este servidor` | Tu libro depende de otro que no se importó todavía. Importa primero ese. |
| `Un suplemento depende de al menos un libro` | `kind` es `supplement` y `requires` está vacío. |
| `Un libro base necesita al menos una entrada en …` | Un libro base sin clases, especies o trasfondos. Si solo agregas contenido, usa `supplement`. |
| `Invalid enum value` | Un valor fijo mal escrito o traducido (por ejemplo `"school": "evocación"` en vez de `"evocation"`). |
| `… es un libro de Vtt-4all y no se puede reemplazar` | Usaste el `id` de un libro que viene con la app (`srd-2024`). Elige otro. |
| `Ya hay un libro X de otra persona` | Otro usuario ya importó un libro con ese `id`. Elige otro. |
| `El archivo no es un JSON válido` | Falta una coma, sobra una coma al final o hay comillas mal cerradas. Pásalo por un validador de JSON. |

Si el daño no se ajusta a resistencias, un arma no usa DES o un escudo no suma a la armadura, revisa
que los tipos de daño, las propiedades y el nombre sigan las reglas de [Objetos](#objetos-items) y
[Valores fijos del sistema](#valores-fijos-del-sistema).
