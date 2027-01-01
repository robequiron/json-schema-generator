# @robequiron/json-schema-generator

Librería Angular 15 para crear un [JSON Schema 2020-12](https://json-schema.org/draft/2020-12) de forma visual:
las propiedades se dibujan en un mapa de nodos, se configuran en un formulario y el esquema se genera al momento.

Este repositorio contiene la librería, un showcase (una aplicación de ejemplo que la usa) y una aplicación de escritorio
para Mac y Windows hecha con ese showcase.

## Instalación

La librería todavía no está publicada en npm. Para usarla en otra aplicación, compílala y empaquétala:

```bash
npm install
npm run build
npm pack ./dist/json-schema-generator
```

El último comando crea `robequiron-json-schema-generator-0.1.0.tgz`. En la otra aplicación:

```bash
npm install /ruta/a/robequiron-json-schema-generator-0.1.0.tgz primeng@15.4.1 primeicons@6
```

Necesita Angular 15 (desde la 15.2.1) con `@angular/forms`, `@angular/animations` y `@angular/router`, que PrimeNG exige
aunque la aplicación no tenga rutas. `@robequiron/json-map` y `@robequiron/json-viewer` se instalan con ella.

Los inputs son de PrimeNG, así que la aplicación tiene que cargar un tema y los iconos en `styles` de `angular.json`. El
aspecto está ajustado para `lara-light-blue`:

```json
"styles": [
  "node_modules/primeicons/primeicons.css",
  "node_modules/primeng/resources/themes/lara-light-blue/theme.css",
  "node_modules/primeng/resources/primeng.min.css"
]
```

## Uso

```ts
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { JsonSchemaGeneratorModule } from '@robequiron/json-schema-generator';

@NgModule({
  imports: [BrowserAnimationsModule, JsonSchemaGeneratorModule]
})
export class AppModule {}
```

```ts
import { JsgField, JsgRule, JsgSchema } from '@robequiron/json-schema-generator';

export class MiComponente {
  fields: JsgField[] = [];
  rules: JsgRule[] = [];
  definitions: JsgField[] = [];
  schema?: JsgSchema;
}
```

```html
<jsg-json-schema-generator
  [(fields)]="fields"
  [(rules)]="rules"
  [(definitions)]="definitions"
  (schemaChange)="schema = $event"></jsg-json-schema-generator>
```

El generador ocupa el alto de su contenedor, con un mínimo de 480 px.

Se pueden poner varios generadores en la misma página: cada uno tiene sus propias propiedades.

### Inputs

| Input | Tipo | Por defecto | Qué hace |
| --- | --- | --- | --- |
| `fields` | `JsgField[] \| null` | `[]` | Propiedades que se editan. Al recibir un array distinto, lo carga y quita la selección |
| `rules` | `JsgRule[] \| null` | `[]` | [Reglas](#reglas-allof-anyof-y-oneof) entre las propiedades de la raíz. Las de cada objeto van dentro de su propiedad, en `rules` |
| `definitions` | `JsgField[] \| null` | `[]` | [Definiciones reutilizables](#definiciones-reutilizables-defs-y-ref), que salen en `$defs` |
| `definitionFiles` | `JsgDefinitionFile[] \| null` | `[]` | Otros ficheros, con su `name` y los nombres de sus `definitions`, que se pueden elegir en una referencia |
| `definitionUses` | `JsgDefinitionUse[] \| null` | `[]` | Quién usa las definiciones de este esquema en otros ficheros: `{ file, definition, users }`. Se enseña en la definición, se cuenta en el mapa y no deja borrarla. Se obtiene con `findExternalUsers` |
| `ui` | `JsgUiValues \| null` | `{}` | Valores de [`x-ui`](#propiedades-personalizadas-x-ui) de la raíz del esquema. Los de cada campo van dentro de su propiedad, en `ui` |
| `rootKeywords` | `JsgKeywords \| null` | `{}` | Palabras clave de la raíz que el generador no edita, como `$id`, y los límites de la raíz, que sí se editan: `additionalProperties`, `minProperties`, `maxProperties` y `propertyNames`. Salen tal cual en el esquema |
| `todo` | `string \| null` | `''` | Lo [pendiente](#pendientes) del esquema en general. Lo de cada campo va dentro de su propiedad, en `todo` |
| `uiProperties` | `JsgUiProperty[] \| null` | `[]` | [Propiedades personalizadas](#propiedades-personalizadas-x-ui) que se pueden configurar en la raíz y en cada campo |
| `showHidden` | `boolean` | `true` | El mapa enseña lo [oculto en el formulario](#mapa-de-propiedades). Con `false` lo quita del mapa, pero no del esquema |
| `schemaView` | `'full' \| 'half' \| 'hidden'` | `'hidden'` | Cuánto ocupa el JSON Schema: todo el alto, la mitad o solo su barra. Con `[(schemaView)]` la aplicación puede recordarlo |
| `darkMode` | `boolean` | `false` | Usa los colores del [modo oscuro](#modo-oscuro) |

### Outputs

| Output | Valor | Cuándo |
| --- | --- | --- |
| `fieldsChange` | `JsgField[]` | En cada cambio del usuario: todas las propiedades, en un array nuevo |
| `rulesChange` | `JsgRule[]` | Cuando el usuario cambia una regla de la raíz o elimina una propiedad que usan |
| `definitionsChange` | `JsgField[]` | Cuando el usuario cambia una definición o lo que hay dentro |
| `definitionOpen` | `JsgDefinitionLocation` | Al pulsar **Editar la definición** en una referencia a otro de los `definitionFiles`: `{ file, definition }`. La aplicación decide cómo abrirlo |
| `uiChange` | `JsgUiValues` | Cuando el usuario cambia el `x-ui` de la raíz |
| `rootKeywordsChange` | `JsgKeywords` | Cuando el usuario cambia los límites de la raíz: otras propiedades, mínimo y máximo, o cómo son los nombres |
| `todoChange` | `string` | Cuando el usuario cambia lo pendiente del esquema en general |
| `schemaChange` | `JsgSchema` | En cada cambio del usuario: el JSON Schema completo |
| `schemaViewChange` | `'full' \| 'half' \| 'hidden'` | Cuando cambia lo que ocupa el JSON Schema |
| `schemaKeySelect` | `void` | Al pulsar una clave del JSON Schema, que selecciona su campo en el mapa. Sirve para quitar lo que se haya puesto [encima del mapa](#contenido-propio-encima-del-mapa) |

- `fieldsChange`, `rulesChange`, `definitionsChange`, `uiChange`, `rootKeywordsChange` y `schemaChange` no se emiten al cargar `fields`, `rules`, `definitions`, `ui` o `rootKeywords`. Para tener el esquema de unas propiedades sin que el usuario las edite, usa
  `buildJsonSchema(fields, rules, ui, rootKeywords, definitions)`.
- Si la aplicación devuelve a `fields` lo que recibe, tiene que ser el mismo array, como hace `[(fields)]`. Con una
  copia, el generador lo toma por una carga nueva y quita la selección.
- Para seguir editando otro día, guarda lo que llega en `fieldsChange`, `rulesChange`, `definitionsChange` y `uiChange`, y
  pásalo después en `fields`, `rules`, `definitions` y `ui`. También puedes guardar solo el esquema y [volver a abrirlo](#abrir-un-esquema-existente).
- Al cargar otras propiedades, cambia también `rules`, `definitions` y `ui`: las reglas y las referencias apuntan por `id`.

El componente tiene además los métodos `selectDefinition(nombre)` y `selectField(id)`, para llevar a una definición o a un campo después de abrir su fichero. Con `selectField(null)` se va a la raíz.

### Funciones y tipos

| Exportado | Qué es |
| --- | --- |
| `parseJsonSchema(schema)` | Lo contrario: convierte un JSON Schema en un `JsgDocument`. Lanza un error, con su explicación, si no se puede editar |
| `keepOriginalStyle(schema, original)` | Ordena un esquema como el original del que viene, para que al guardar solo cambie lo editado |
| `findExternalUsers(document, file)` | Campos de un documento que usan definiciones de otro fichero: un `Map` del nombre de cada definición a las rutas de los campos |
| `renameExternalReferences(document, file, newNames)` | El documento con las referencias a otro fichero cambiadas, cuando sus definiciones cambian de nombre. `newNames` es un `Map` del nombre anterior al nuevo |
| `listTodos(document)` | Lo [pendiente](#pendientes) de un documento: `{ fieldId, path, isInDefinitions, text }` de cada nota |
| `buildTodos(document)` | Lo pendiente, para guardarlo aparte del esquema (`JsgTodoNotes`) |
| `applyTodos(document, notes)` | El documento con lo pendiente que se guardó. Lanza un error si no tiene la forma de `JsgTodoNotes` |
| `findOmissions(fields, rules?, definitions?)` | Frases que explican lo que está en el editor y no sale en el esquema: nombres repetidos, reglas incompletas y referencias sin definición |
| `JsgDocument` | Lo que se edita de un esquema: `fields`, `rules`, `ui`, `definitions`, `rootKeywords` y `todo` |
| `JsgKeywords` | Palabras clave con sus valores, sin interpretar |
| `buildJsonSchema(fields, rules?, ui?, rootKeywords?, definitions?)` | Convierte las propiedades, y lo demás de la raíz si lo hay, en su JSON Schema, sin necesidad del componente |
| `JsgField` | Una propiedad: `id`, `name`, `type`, `required`, `description`, `children`, `rules`, `ui` y las opciones de su tipo |
| `JsgFieldType` | Tipos de una propiedad, incluidos `oneOf` para varios, `allOf` para una combinación y `ref` para usar una definición |
| `JsgItemType` | Tipos de los elementos de un `array` |
| `JsgExtraProperties` | Propiedades sin definir que admite un objeto: `none`, `string`, `number`, `integer` o `boolean` |
| `JsgRule` | Una regla: `JsgConditionRule` o `JsgGroupRule` |
| `JsgConditionRule` | Regla según el valor de otra propiedad: `id`, `fieldId`, `operator`, `values`, `requiredIds`, `forbiddenIds`, `elseRequiredIds` y `onlyAllowedIds` (obligatorias y prohibidas si no se cumple; opcionales) y `comment` |
| `JsgGroupRule` | Regla de «al menos una» o «exactamente una»: `kind` (`'anyOf'` u `'oneOf'`), `id`, `fieldIds` y `comment` |
| `JsgRuleOperator` | Comparaciones de una regla: `is`, `isNot`, `isOneOf` e `isNotOneOf` |
| `JsgValue` | Valor de una regla o de un `enum`: texto, número o booleano |
| `JsgUiProperty` | Configuración de una propiedad de `x-ui`. Usa los tipos `JsgUiControl` y `JsgUiOption` |
| `JsgUiValues` | Valores de `x-ui` de un campo o de la raíz, por nombre |
| `JsgSchema` | JSON Schema generado |

El `id` de cada `JsgField` tiene que ser único, contando también las definiciones. No aparece en el esquema.

### Abrir un esquema existente

```ts
const { fields, rules, ui, definitions, rootKeywords } = parseJsonSchema(JSON.parse(texto));
```

Esos cinco valores se pasan a los inputs del mismo nombre. No se pierde nada del esquema:

- Un campo que el editor no sabe representar, como un `type` con varios tipos, sale con el tipo **otro (JSON)** y se edita a mano.
- Las palabras clave sueltas que no conoce, como `const`, y las reglas con otra forma se conservan tal cual. El detalle dice cuáles son.
- Se abren los esquemas cuya raíz es un objeto y los que solo tienen definiciones (`$defs`). Los demás se rechazan con un aviso.

Al guardar, `keepOriginalStyle(esquema, original)` mantiene el orden de las claves del original.

### Estilos

Los colores y las medidas son los de json-map. El tipo de letra de los paneles es el de la aplicación, y el azul principal
es el del tema de PrimeNG (`--primary-color`). La vista previa usa además las variables `--jv-*` de
`@robequiron/json-viewer`.

### Modo oscuro

Con `[darkMode]="true"` el mapa, los paneles, los avisos y el JSON Schema se ven en oscuro. Los campos los dibuja PrimeNG, así que la
aplicación tiene que cargar además uno de sus temas oscuros, como `lara-dark-blue`, en lugar del claro. El showcase lo hace en
`projects/showcase/src/app/theme.utils.ts`: `angular.json` compila los dos temas y se carga el que toca.

Los colores son variables CSS (`--jsg-surface`, `--jsg-text`, `--jsg-border`…) y están todos en `_theme.scss`.

### Contenido propio junto al JSON Schema

Lo que se ponga dentro del componente con `jsgBottomStart` sale en el panel de abajo, a la izquierda del JSON Schema. Si no se pone
nada, no ocupa sitio. El showcase lo usa para la lista de archivos:

```html
<jsg-json-schema-generator #generator [(fields)]="fields">
  <app-file-panel
    jsgBottomStart
    [isOpen]="generator.schemaView !== 'hidden'"
    (panelToggle)="generator.toggleSchema()"></app-file-panel>
</jsg-json-schema-generator>
```

Con el panel cerrado solo se ve su barra, de unos 34 píxeles: el contenido debe empezar por su título, y el resto queda oculto.

### Contenido propio encima del mapa

Lo que se ponga con `jsgMap` tapa el mapa de propiedades, que conserva debajo su posición y su zoom. Si no se pone nada, no tapa
nada. El showcase lo usa para el mapa de los ficheros:

```html
<jsg-json-schema-generator [(fields)]="fields" (schemaKeySelect)="isFileMapOpen = false">
  <app-file-map *ngIf="isFileMapOpen" jsgMap (mapClose)="isFileMapOpen = false"></app-file-map>
</jsg-json-schema-generator>
```

## Funciones

A la izquierda está el mapa, con el JSON Schema en un desplegable en la parte inferior. A la derecha, un panel con el
detalle, las propiedades `x-ui` y las reglas. Si el generador mide 800 px de ancho o menos, ese panel se coloca debajo.

Todos los desplegables tienen un filtro: se escribe parte del texto de una opción, sin distinguir mayúsculas ni tildes.

El borde del panel se arrastra para cambiar su ancho, y un doble clic vuelve al inicial (380 px).

### Mapa de propiedades

Usa [`@robequiron/json-map`](https://www.npmjs.com/package/@robequiron/json-map). El nodo azul es el esquema completo, cada
propiedad es un nodo y su tipo aparece en la línea. Un asterisco indica que es requerida.

Las definiciones, y el nodo **Definiciones** del que cuelgan, son verdes. Las propiedades son blancas, también las de dentro de una
definición.

Los campos de tipo **referencia ($ref)** son de color azul claro, también los que llevan la `$ref` escrita a mano. Un array de referencias es
blanco, porque la referencia son sus elementos, y una definición que es una referencia sigue verde. Si una referencia está rota
o es obsoleta se ve en rojo; si está oculta, en marrón, y si depende de una regla, en azul claro con su rombo.

Lo que está marcado como **Obsoleto** (`deprecated`), sea una propiedad o una definición, sale en rojo y tachado, y su línea dice
«obsoleto». Al seleccionarlo, el panel también lo dice. Lo que tiene un error sale en rojo sin tachar, con su línea también en rojo.
Si algo obsoleto tiene además un error, manda el color del error, y si depende de una regla se ve en rojo, con su rombo.

Lo que está oculto en el formulario sale en marrón, y su línea dice «oculto». Es lo que tiene marcada una propiedad `x-ui` con
`marksHidden` ([explicación](#propiedades-personalizadas-x-ui)), que en el showcase es **Oculto en el formulario**. También vale para
las definiciones. Los campos de dentro de un objeto oculto no cambian de color. Si además es obsoleto o tiene un error, se ve en
rojo, y si depende de una regla se ve en marrón, con su rombo.

Con `[showHidden]="false"` se quita del mapa lo oculto, con todo lo que cuelga de ello. Sigue en el esquema, y arrastrar los demás
no lo descoloca. El campo seleccionado, y los que lo contienen, se ven hasta que se selecciona otro. La lupa no encuentra lo que no está en el mapa.

Un nodo morado con un rombo (**◆**) depende de alguna [regla](#reglas-allof-anyof-y-oneof) de su objeto. Al pasar el ratón se lee qué
regla es y cómo queda la propiedad. Al seleccionarlo, el panel dice lo mismo, y **Ver las reglas** lleva a ellas. No se marcan
la propiedad de la condición ni las reglas que no salen en el esquema. Si el nodo tiene un error se ve en rojo, con su rombo.

| Acción | Cómo |
| --- | --- |
| Añadir una propiedad en la raíz | Botón **Añadir propiedad** del panel, o el **+** del nodo azul |
| Añadir una definición | Botón **Añadir definición** del panel, o el **+** del nodo **Definiciones** |
| Crear propiedades a partir de una clase | Botón **Importar TypeScript** del panel ([explicación](#importar-desde-typescript)) |
| Convertir una propiedad en definición | Botón del enlace, al lado del **+** de su nodo ([explicación](#convertir-una-propiedad-en-definición)) |
| Añadir una propiedad hija | **+** que sale al pasar el ratón por un `object` o un `array` de `object`, o **Añadir hija** en el detalle |
| Añadir una parte a una combinación | **+** de su nodo, o **Añadir parte** en el detalle |
| Añadir un tipo a un campo de varios tipos | **+** de su nodo o del de una opción, o **Añadir tipo** en el detalle |
| Añadir una propiedad al lado de otra | **+** que sale al pasar el ratón por un nodo de otro tipo |
| Seleccionar una propiedad para editarla | Pulsar su nodo, o su clave en el [JSON Schema](#json-schema-vista-previa) |
| Cambiar el orden | Arrastrar un nodo arriba o abajo entre los de su nivel. Una línea azul señala dónde quedará. **Esc** cancela. Cerca del borde, el mapa se desplaza solo |
| Eliminar una propiedad y todas sus hijas | Botón **Eliminar** del detalle; no pide confirmación |
| Plegar o desplegar una rama | Círculo **−** o **+** a la derecha del nodo |
| Ver solo una rama | Botón **→** que sale debajo de un nodo con hijas; **⌂** vuelve al mapa completo |
| Buscar por nombre | Botón de la lupa, arriba a la derecha; **Enter** y **Mayús + Enter** recorren los resultados |
| Moverse y hacer zoom | Arrastrar el fondo y girar la rueda del ratón, o los botones **−** y **+** de arriba a la izquierda |

- Una propiedad nueva es de tipo `string`, no es requerida, queda seleccionada y el mapa se mueve si hace falta para verla.
- Se llama `nuevoCampo` o, si ese nombre ya existe en su nivel, `nuevoCampo2`, `nuevoCampo3`…
- Se puede anidar a cualquier profundidad.
- Si dos propiedades del mismo nivel se llaman igual, sus nodos se ven en rojo y el detalle lo avisa: en el esquema solo
  sale la última.
- Un objeto con una regla que ha dejado de valer también se ve en rojo.
- Al editar se conservan la posición, el zoom y las ramas plegadas.

### Detalle del campo

Edita la propiedad seleccionada. Los cambios se aplican al escribir, sin botón de guardar.

| Opción | Tipos | En el esquema |
| --- | --- | --- |
| Nombre | Todos | Clave dentro de `properties` |
| Tipo | Todos | `type`: `string`, `number`, `integer`, `boolean`, `object` o `array`. Con **varios tipos**, `oneOf` ([explicación](#varios-tipos-oneof)). Con **combinación**, `allOf` ([explicación](#combinación-allof)). Con **referencia**, `$ref` ([explicación](#definiciones-reutilizables-defs-y-ref)). Con **otro (JSON)**, el esquema se escribe a mano |
| Requerido | Todos | Añade el nombre al `required` de su objeto padre |
| Título | Todos | `title` |
| Descripción | Todos | `description` |
| Valores permitidos (enum) | `string`, `number`, `integer` | `enum`. Se escribe cada valor y se pulsa **Enter**; en un número se descarta lo que no lo sea |
| Valor por defecto | Todos | `default`, con el tipo del campo. En un `object` o un `array` se escribe en JSON |
| Longitud mínima | `string` | `minLength` |
| Longitud máxima | `string` | `maxLength` |
| Patrón (regex) | `string` | `pattern` |
| Formato | `string` | `format`: se elige de la lista de JSON Schema 2020-12 (`email`, `date`, `uri`, `uuid`…) |
| Mínimo | `number`, `integer` | `minimum` |
| Máximo | `number`, `integer` | `maximum` |
| Tipo de elemento | `array` | `type` de `items`: `string`, `number`, `integer`, `boolean` u `object`. Con **varios tipos**, `items.oneOf` ([explicación](#elementos-de-varios-tipos)). Con **referencia**, una definición. Con **otro (JSON)**, `items` se escribe a mano. Con **según la posición**, `prefixItems` ([explicación](#elementos-según-la-posición-prefixitems)) |
| Valores preconfigurados de los elementos | `array` de `string`, `number` o `integer` | Los que se ofrecen para cada elemento. Con **Admitir también valores nuevos** son sugerencias: `examples` de `items`. Sin marcarlo, solo valen esos: `enum` de `items` |
| Más elementos | `array` según la posición | `items`: los elementos que van después de los definidos. Se admite cualquiera (no sale), ninguno (`false`) o solo los de un tipo (`{ "type": … }`) |
| Mínimo y máximo de elementos | `array` | `minItems` y `maxItems` |
| Sin elementos repetidos | `array` | `uniqueItems` |
| Otras propiedades | Raíz, `object`, `array` de `object` | `additionalProperties`: se admite cualquiera (no sale), ninguna (`false`) o solo las de un tipo (`{ "type": … }`) |
| Mínimo y máximo de propiedades | Raíz, `object`, `array` de `object` | `minProperties` y `maxProperties` |
| Patrón y longitud de los nombres de propiedad | Raíz, `object`, `array` de `object` | `propertyNames`, con `pattern`, `minLength` y `maxLength` |

Para poner estos límites en la raíz, pulsa el nodo azul: el panel enseña las opciones del esquema completo.

`propertyNames` se aplica a todos los nombres, también a los de las propiedades definidas. Si alguna no lo cumple, el panel
avisa y dice cuál. También avisa si el patrón no es una expresión regular correcta. Un `propertyNames` cargado con otras
palabras clave, como `enum`, no se edita en el panel, pero se conserva.

Las menos usadas están en **Más opciones**, que se despliega pulsando su título. Encogida, dice cuántas hay en uso:

| Opción | Tipos | En el esquema |
| --- | --- | --- |
| Mayor que y menor que | `number`, `integer` | `exclusiveMinimum` y `exclusiveMaximum` |
| Múltiplo de | `number`, `integer` | `multipleOf` |
| Texto de ejemplo que se muestra en el JSON Schema | Todos menos `boolean` | `examples`. En un `object` o un `array` se escribe una lista JSON |
| Solo lectura, solo escritura y obsoleto | Todos | `readOnly`, `writeOnly` y `deprecated` |
| Identificador | Todos | `x-identifier`: el campo distingue a cada elemento de un array de objetos |

- Las opciones vacías no aparecen en el esquema. Un `0` sí cuenta como valor.
- Al cambiar el tipo, el esquema solo incluye las opciones del tipo nuevo, y se borran el valor por defecto y los ejemplos.
- En un `array` de `object`, las opciones de propiedades se aplican a cada elemento.
- Si el valor por defecto o los ejemplos no valen, se avisa y se mantiene el último valor correcto.
- Una cantidad negativa o con decimales no sale en el esquema, ni un múltiplo que no sea mayor que 0.
- `format` es informativo: cada validador decide si lo comprueba. En Ajv hace falta el paquete `ajv-formats`.
- El título, el valor por defecto, los ejemplos y las marcas tampoco cambian qué datos son válidos.
- `x-identifier` no es de JSON Schema: lo usa `@robequiron/json-viewer`, en versiones posteriores a la 1.5.1. Avisa si el valor
  se repite en el mismo array, y no deja cambiarlo en todos los elementos a la vez. Fuera de un array no hace nada.

### Combinación (allOf)

Junta varias partes en un mismo campo, y el valor tiene que cumplirlas todas. Sirve sobre todo para sumar definiciones: un
objeto con las propiedades de `FhirpathConf` y además `prefix` y `suffix`, sin copiarlas. En **Tipo** se elige
**combinación (allOf)**, y cada parte cuelga del campo en el mapa. Vale también para una definición:

```json
"FhirpathConfTexto": {
  "allOf": [
    { "$ref": "#/$defs/FhirpathConf" },
    { "$ref": "#/$defs/PrefixSuffix" }
  ]
}
```

- Una parte puede ser de cualquier tipo. Las nuevas son una **referencia**, a falta de elegir la definición.
- Al elegir el tipo, un objeto con propiedades, una referencia o un JSON escrito a mano se conservan como primera parte.
- Las propiedades de las partes quedan al mismo nivel: en los datos no se nota que vienen de sitios distintos.
- Si una parte tiene **No se admiten** en **Otras propiedades**, rechaza las de las demás y ningún valor es válido.
- El nombre de una parte es opcional y sale como `title`.
- Una definición no se puede usar a sí misma como parte.
- Un `allOf` con reglas (`if`) no es una combinación: son las [reglas](#reglas-allof-anyof-y-oneof) del objeto. Y si está al
  lado de `type` o de `properties`, se conserva sin editarlo.
- En los datos, el campo tiene `type: 'allOf'` y sus partes están en `children`.

### Varios tipos (oneOf)

Un mismo campo puede admitir, por ejemplo, un texto, un objeto o una lista. En **Tipo** se elige **varios tipos (oneOf)**, y
cada tipo que admite es una opción que cuelga del campo en el mapa. Una opción se edita como cualquier campo: un `string`
con sus límites, un `object` con sus propiedades y sus reglas, un `array` con sus elementos.

```json
"avisos": {
  "oneOf": [
    { "type": "string", "format": "email", "title": "Un email" },
    { "type": "array", "items": { "type": "string" }, "title": "Varios" },
    { "type": "object", "properties": { "nombre": { "type": "string" } }, "title": "Persona" }
  ]
}
```

- Al elegir varios tipos, lo que tenía el campo pasa a ser su primera opción y se añade otra. El nombre, la descripción,
  si es requerido, las marcas y el `x-ui` se quedan en el campo.
- Al volver a un solo tipo, el campo recupera lo que tenía la opción de ese tipo, y las demás se borran.
- El nombre de una opción es opcional y sale como `title`. Un formulario puede usarlo en el selector de tipo.
- Un valor tiene que encajar en una sola opción. Si hay dos del mismo tipo, o una `number` y otra `integer`, se avisa.
- El valor por defecto y los ejemplos del campo se escriben en JSON: un texto lleva comillas.
- En la condición de una regla, de un campo de varios tipos solo se mira si **tiene valor** o **no tiene valor**.
- En los datos, el campo tiene `type: 'oneOf'` y sus opciones están en `children`.

#### Elementos de varios tipos

Los elementos de un `array` también pueden ser de varios tipos: en **Tipo de elemento** se elige **varios tipos (oneOf)**. Las
opciones cuelgan del `array` en el mapa. Por ejemplo, una lista en la que cada elemento es un objeto o una lista de objetos:

```json
"acciones": {
  "type": "array",
  "items": {
    "oneOf": [
      { "type": "object", "properties": { "name": { "type": "string" } }, "title": "Acción" },
      { "type": "array", "items": { "type": "object", "properties": { "name": { "type": "string" } } }, "title": "Grupo" }
    ]
  }
}
```

- Lo que tenían los elementos pasa a ser la primera opción y se añade otra. Al volver a un solo tipo, se recupera la suya.
- En los datos, el campo tiene `itemType: 'oneOf'` y las opciones de sus elementos están en `children`.

#### Elementos según la posición (prefixItems)

Una lista también puede decir cómo es cada elemento según su sitio, lo que se suele llamar tupla. En **Tipo de elemento** se
elige **según la posición (prefixItems)**. Por ejemplo, una lista con un nombre y después una cantidad, y nada más:

```json
"linea": {
  "type": "array",
  "prefixItems": [
    { "type": "string", "title": "Nombre" },
    { "type": "integer", "title": "Cantidad" }
  ],
  "items": false,
  "minItems": 2
}
```

- Cada posición cuelga del `array` en el mapa. Se añaden con **Añadir posición** y se ordenan arrastrándolas.
- Lo que tenían los elementos pasa a ser la primera posición y se añade otra.
- El nombre de una posición es opcional y sale como `title`.
- `prefixItems` no obliga a que estén todas: para eso se usa **Mínimo de elementos**.
- Es de JSON Schema 2020-12. En un esquema con un `$schema` anterior, los validadores no lo tienen en cuenta.
- En los datos, el campo tiene `itemType: 'tuple'`, sus posiciones están en `children` y los demás elementos, en `extraItems`.

### Definiciones reutilizables ($defs y $ref)

Una definición es un esquema con nombre que se escribe una vez y se usa en varios campos. Las definiciones cuelgan del nodo
**Definiciones** del mapa, que aparece al añadir la primera, y se editan como cualquier campo. Para usar una, se elige el
tipo **referencia ($ref)** en un campo, en una opción o en los elementos de un `array`, y después la definición.

```json
"properties": {
  "movil": { "$ref": "#/$defs/telefono" },
  "otros": { "type": "array", "items": { "$ref": "#/$defs/telefono" } }
},
"$defs": {
  "telefono": { "type": "string", "pattern": "^\\+[0-9]{8,15}$" }
}
```

- Al cambiar el nombre de una definición, los campos que la usan la siguen.
- El detalle de una definición dice qué campos la usan. Mientras la use alguno, no se puede eliminar.
- **Editar la definición**, en un campo que la usa, pasa a su formulario.
- Una definición puede usar otras, o a sí misma dentro de una propiedad, por ejemplo en un árbol.
- También se pueden elegir las definiciones de los ficheros que indique la aplicación en `definitionFiles`. Salen con el nombre
  del fichero al lado, por ejemplo **icono · utils.json**, y generan `utils.json#/$defs/icono`. Si el fichero no tiene esa definición, se avisa.
- Con **Escribir la dirección…** se pone a mano la de cualquier otro sitio. No se comprueba que exista.
- Una referencia sin definición no sale en el esquema: el campo admite cualquier valor, y se avisa.
- Si solo hay definiciones, el esquema no lleva `type` ni `properties`: es un fichero para usarlas desde otros.
- En los datos, un campo así tiene `type: 'ref'` y el `id` de la definición en `definitionId`, o la dirección en `reference`.

#### Convertir una propiedad en definición

El botón del enlace, que sale al pasar el ratón por un nodo, avisa del cambio y, si se confirma, pasa la propiedad a las definiciones con todo lo que tiene:
tipo, límites, título, descripción, `x-ui`, propiedades y reglas. En su sitio queda una referencia con su nombre y si es
requerida, y se abre la definición para poder cambiarle el nombre.

- También vale para una opción de un campo de varios tipos. La opción conserva su nombre, y la definición lo toma sin
  espacios ni acentos: «Nuevo Campo» es `nuevoCampo`. Si el nombre ya existe, se añade un número.
- No sale en una definición, en un campo que ya es una referencia, ni en una propiedad cuyo valor compara una regla.

### Propiedades personalizadas (x-ui)

Cada campo, y también la raíz, puede llevar en el esquema un objeto `x-ui` con datos que no son de JSON Schema y que no afectan a la validación;
por ejemplo, para que otra aplicación sepa cómo pintarlo. La librería no trae ninguna propiedad: las define la aplicación
en `uiProperties`, y el panel muestra un control para cada una debajo del detalle. Sin nada
seleccionado se editan las de la raíz; para volver a ella, pulsa el nodo azul.

La sección se encoge y se expande pulsando su título. Empieza desplegada y se queda como la dejes al pasar de un campo a
otro.

```ts
uiProperties: JsgUiProperty[] = [
  { name: 'placeholder', control: 'text', label: 'Texto de ejemplo' },
  { name: 'order', control: 'number', label: 'Orden' },
  {
    name: 'control',
    control: 'select',
    label: 'Control especial',
    options: [{ label: 'Texto largo', value: 'textarea' }],
    fieldTypes: ['string']
  }
];
```

```html
<jsg-json-schema-generator [(fields)]="fields" [uiProperties]="uiProperties"></jsg-json-schema-generator>
```

Con un texto de ejemplo y un orden, el campo sale así:

```json
"codigo": {
  "type": "string",
  "x-ui": { "placeholder": "PED-001", "order": 1 }
}
```

| Opción de `JsgUiProperty` | Qué es |
| --- | --- |
| `name` | Clave dentro de `x-ui`. No se puede repetir |
| `control` | Control para editarla (tabla siguiente) |
| `label` | Título del control. Si falta, se usa `name` |
| `help` | Explicación que sale debajo del control |
| `placeholder` | Texto de ejemplo del control vacío |
| `options` | Solo para `select`: lista de `{ label, value }` |
| `suggestionsFrom` | Solo para `text`: nombre de otra propiedad de `x-ui`, la del objeto en el que está el campo. Sus claves se ofrecen en un desplegable con filtro, junto con los valores que ya usan los demás campos del objeto, y se puede escribir otro |
| `marksHidden` | Solo para `boolean`: los campos que la tienen marcada están ocultos en el formulario, y en el mapa salen en marrón |
| `fieldTypes` | Tipos de campo en los que sale. Si falta, en todos |

| `control` | Cómo se edita | Valor que guarda |
| --- | --- | --- |
| `text`, `textarea` | Texto de una línea o de varias | Texto |
| `number` | Número | Número |
| `boolean` | Casilla | `true`; sin marcar no se guarda |
| `select` | Desplegable con `options` | El `value` elegido: texto, número o booleano |
| `icon` | Desplegable con todos los iconos de PrimeIcons, cada uno con su dibujo y su nombre, y con filtro. También se puede escribir otra clase. El elegido se ve a la izquierda | Las clases del icono, por ejemplo `pi pi-cog` |
| `list` | Se escribe cada valor y se pulsa **Enter** | Lista de textos |
| `json` | JSON escrito a mano, para objetos y listas de cualquier tipo | Ese JSON. Si no es válido, avisa y mantiene el último correcto. Para quitarlo, se deja vacío o `null` |

- Los valores de un campo están en `ui`, dentro de su `JsgField`, así que se guardan y se cargan con `fields`. Los de la
  raíz van aparte, en `[(ui)]`.
- En la raíz salen las propiedades que valen para un `object`.
- En el showcase, **Sección** (`group`) tiene `suggestionsFrom: 'groups'`: ofrece las **Secciones del formulario** definidas en el
  objeto que contiene el campo, que es la raíz solo para los campos del primer nivel. En una combinación se juntan las de sus partes.
- El control `icon` vale para cualquier propiedad, se llame como se llame. En el showcase lo usa **Icono** (`icon`). La página
  tiene que cargar `primeicons.css`; con las clases de otra fuente de iconos, el dibujo sale si la página también la carga.
- Un control vacío no aparece en el esquema. Un `0` sí cuenta como valor.
- Al cambiar el tipo de un campo se borran sus valores que no son para el tipo nuevo, según `fieldTypes`.
- Los valores que no están en `uiProperties` no se ven en el panel, pero se conservan y salen en el esquema.
- Ajv, en su modo estricto, rechaza las palabras que no conoce. Para validar con él, usa `ajv.addVocabulary(['x-ui', 'x-identifier'])`.

### Pendientes

Al final del panel hay un campo, **Pendiente (to-do)**, para apuntar lo que falta por hacer en una propiedad, en una definición o,
sin nada seleccionado, en todo el esquema. Es solo una nota y **no sale en el esquema**.

- En el mapa, la línea de esa propiedad dice «pendiente», y al pasar el ratón por su nodo se lee la nota.
- En el showcase, **Ver > Pendientes (to-do)…** reúne las de todos los ficheros abiertos. Al pulsar una se abre el formulario de
  su propiedad, aunque esté en otro fichero.
- La aplicación de escritorio las guarda, con **Guardar**, en un fichero junto al esquema: las de `pedido.json` van en
  `pedido.todo.json`, y se cargan al abrir `pedido.json`. Así se pueden subir al repositorio. Si solo han cambiado las notas, el
  esquema no se toca. Al quitar la última, el fichero se queda en `{}`; no se borra.
- En el navegador se guardan en el `localStorage`, por el nombre del fichero: dos esquemas que se llamen igual comparten las suyas.

```json
{
  "#": "Revisar con el equipo",
  "#/properties/cliente/properties/telefono": "Falta el patrón",
  "#/$defs/direccion": "¿Hace falta el país?"
}
```

Cada nota va con el sitio del esquema (JSON Pointer) al que se refiere. Si ese sitio ya no existe, porque el esquema se cambió con
otro programa, la nota pasa a la del esquema para que no se pierda.

Para usarlas en otra aplicación: están en `todo`, dentro de cada `JsgField`, y la del esquema, en `[(todo)]`. `buildTodos(document)`
las saca para guardarlas, `applyTodos(document, notas)` las vuelve a poner y `listTodos(document)` hace la lista. Para ir a un
campo está el método `selectField(id)` del componente.

### Reglas (allOf, anyOf y oneOf)

Cada objeto puede tener varias reglas entre sus propiedades, y se aplican todas. Se editan debajo del detalle, al
seleccionar un `object` o un `array` de `object`. Sin nada seleccionado se editan las de la raíz, en **Reglas del
esquema**. Al añadir una regla se elige su tipo, y al cambiarlo se conserva la nota (y las propiedades, entre `anyOf` y `oneOf`):

- **Según el valor de otra propiedad:** condicional, con `if`, `then` y `else` dentro de `allOf`.
- **Al menos una obligatoria (anyOf):** hay que poner como mínimo una de varias propiedades.
- **Exactamente una obligatoria (oneOf):** hay que poner una de varias propiedades, y solo una.

Cada regla se ve contraída en una línea, con su tipo y sus propiedades, por ejemplo «Al menos una obligatoria: url, evento».
Al pulsarla se expande para editarla; una regla nueva sale ya expandida. El título dice cuántas hay y, si hay más de una,
**Contraer todas** o **Expandir todas** las cambia a la vez. Un triángulo señala las que no salen en el esquema.

#### Según el valor de otra propiedad

La regla decide, según el valor de una propiedad, si otras del mismo objeto son obligatorias o están prohibidas, y qué pasa
cuando no se cumple la condición. Se pueden usar varios efectos en la misma regla.

| Parte | Qué se elige | En el esquema |
| --- | --- | --- |
| Si | Una propiedad `string`, `number`, `integer` o `boolean`, y si **es**, **no es**, **es uno de** o **no es uno de** los valores | `if`, con `const` o `enum`; dentro de `not` si se niega |
| Si, sin comparar | Una propiedad de cualquier tipo, también una referencia o de varios tipos, y si **tiene valor** o **no tiene valor** | `if` con `required`; dentro de `not` si se niega |
| Si se cumple: **Obligatorias** | Propiedades que hay que poner | `required` dentro de `then` |
| Si se cumple: **Prohibidas** | Propiedades que no se pueden poner | `false` en `properties`, dentro de `then` |
| Si no se cumple: **Obligatorias** | Propiedades que hay que poner | `required` dentro de `else` |
| Si no se cumple: **Prohibidas** | Propiedades que solo se permiten cuando se cumple | `false` en `properties`, dentro de `else` |
| Nota | Texto libre, opcional | `$comment` |

Por ejemplo, «si `entrega` es `DOMICILIO`, `direccion` es obligatoria» genera:

```json
"allOf": [
  {
    "$comment": "direccion obligatoria en DOMICILIO",
    "if": {
      "properties": { "entrega": { "const": "DOMICILIO" } },
      "required": ["entrega"]
    },
    "then": { "required": ["direccion"] }
  }
]
```

- Debajo de los efectos, una tabla resume cómo queda cada propiedad si se cumple la condición y si no.
- Una propiedad puede estar en los dos casos: por ejemplo, prohibida si se cumple y obligatoria si no. Lo que no puede es ser
  obligatoria y prohibida en el mismo caso, ni estar prohibida en los dos.
- Si la propiedad de la condición tiene valores permitidos o es `boolean`, el valor se elige de una lista. Si no, se escribe.
- **tiene valor** significa que la propiedad está en el JSON, aunque sea un texto vacío. Con una propiedad que no es un texto, un
  número ni un `boolean` es lo único que se puede elegir. Por ejemplo, «si `externo` tiene valor, `ruta` es obligatoria» genera
  `"if": { "required": ["externo"] }, "then": { "required": ["ruta"] }`.
- Cuando falta la propiedad de la condición, **es** y **es uno de** no se cumplen; **no es** y **no es uno de**, sí.
- Al renombrar una propiedad, sus reglas usan el nombre nuevo.
- Al eliminar una propiedad se quita de los efectos de las reglas, y se borran las que se quedan sin ninguno. Si era la de
  la condición, la regla se conserva con un aviso para que elijas otra.
- Una regla que no se puede generar no sale en el esquema y explica el motivo: en amarillo si está a medio rellenar, y en
  rojo si ha dejado de valer o se contradice, por ejemplo al prohibir una propiedad marcada como requerida.

#### Al menos una (anyOf) y exactamente una (oneOf)

Se eligen dos o más propiedades. Con `anyOf` hay que poner al menos una; con `oneOf`, una y solo una. Con `url` y `event` genera:

```json
"anyOf": [
  { "required": ["url"] },
  { "required": ["event"] }
]
```

- «Exactamente una» genera lo mismo dentro de `oneOf`.
- Un objeto solo admite un `anyOf` y un `oneOf` directos. Si tiene varias reglas del mismo tipo, o la regla lleva nota, van dentro de
  `allOf`.
- Si una de las propiedades ya es requerida, la regla no tiene sentido: no sale en el esquema y se avisa en rojo.

### JSON Schema (vista previa)

Muestra el esquema generado, en solo lectura, y se actualiza con cada cambio. Está en un desplegable debajo del mapa, que
empieza oculto:

| Icono de la barra | Qué hace |
| --- | --- |
| Rectángulo relleno | El JSON Schema ocupa todo el alto y tapa el mapa |
| Relleno hasta la mitad | Mitad para el mapa y mitad para el JSON Schema |
| Relleno solo abajo | Lo oculta: solo queda la barra |

Pulsar el título **JSON Schema** lo oculta, o lo abre con el último tamaño que tuvo.

Usa
[`@robequiron/json-viewer`](https://www.npmjs.com/package/@robequiron/json-viewer), que permite:

| Acción | Cómo |
| --- | --- |
| Editar una propiedad | Pulsar su clave: el detalle pasa a su formulario y queda seleccionada en el mapa. También vale una clave de dentro, como `maxLength`, o su nombre en una regla. Las claves de la raíz, como `$schema`, quitan la selección |
| Plegar y desplegar bloques | Flecha de cada bloque; al empezar está todo desplegado |
| Buscar claves y valores | Botón de la lupa; **Enter** y **Mayús + Enter** recorren los resultados, **Esc** cierra |
| Ir a una línea | Botón junto a la lupa, o **Ctrl/⌘ + G** con el foco en el visor |
| Copiar un valor o su ruta | Botones que aparecen al pasar el ratón por una línea; en la primera, copia el esquema completo |

## Ejemplo

Con una propiedad `codigo` (`string`, requerida, longitud máxima 10) y otra `lineas` (`array` de `object`) con una
hija `cantidad` (`integer`, mínimo 1), se genera:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "codigo": {
      "type": "string",
      "maxLength": 10
    },
    "lineas": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "cantidad": {
            "type": "integer",
            "minimum": 1
          }
        }
      }
    }
  },
  "required": [
    "codigo"
  ]
}
```

## Limitaciones actuales

- No se comprueba que las opciones sean coherentes: por ejemplo, un mínimo mayor que el máximo, un ejemplo que no cumple los límites o un patrón no válido.
- Una regla condicional tiene una sola condición y compara valores exactos: no hay «mayor que» ni condiciones combinadas con «y» u «o».
- `allOf` y `anyOf` solo se editan como reglas. Las demás palabras clave que no conoce se conservan, pero no se editan.
- Al cambiar el nombre de una definición no se cambian las `$ref` escritas a mano dentro de un JSON de su mismo fichero.
- Solo se editan las definiciones de `$defs` de la raíz.
- Los usos de una definición en otros ficheros solo se cuentan, y solo se actualizan al renombrarla, si están abiertos. Al abrir un campo cuya definición ya no existe se avisa.
- Al guardar un fichero con otro nombre no se cambian las referencias que los demás tienen a él.
- La lupa del mapa no busca en la descripción ni en el tipo de las definiciones, de las referencias, de lo obsoleto ni de lo oculto, solo en su nombre.
- El fichero de una referencia se reconoce por su nombre, sin la carpeta ni el `$id`.
- No se abren esquemas cuya raíz no es un objeto, salvo los que solo tienen `$defs`.
- `x-ui` no se puede poner en el `items` de un array.
- Para un array de arrays se elige **varios tipos (oneOf)** en los elementos y se deja solo la opción `array`.
- No hay controles para el tipo `null` ni un valor fijo (`const`): se escriben a mano con el tipo **otro (JSON)**.
- La raíz no tiene título, descripción ni las demás opciones de un `object`.
- El generador no guarda nada por sí mismo: la aplicación decide dónde guardar lo que recibe en `fieldsChange`, `rulesChange`, `definitionsChange` y `uiChange`.
- Los textos solo están en español.
- Solo se ha probado con Angular 15.
- No se puede crear un esquema a partir de un JSON de ejemplo.
- Al arrastrar, una propiedad no se puede pasar a otro objeto.
- Las propiedades cuyo nombre es un número entero, como `10`, salen siempre las primeras en el esquema: JavaScript las ordena así.

## Showcase

```bash
npm install
npm start
```

Queda en <http://localhost:4200>, con un pedido de ejemplo ya cargado, que incluye reglas de varios tipos, una definición y propiedades `x-ui` de ejemplo con
todos los controles. Arriba a la izquierda hay una **barra de menús**, la misma que en la demo de json-map, en el navegador y en la aplicación de escritorio:

| Menú | Opciones |
| --- | --- |
| **Archivo** | [Nuevo, cargar y guardar](#menú-archivo) y **Cargar ejemplo** (abre el pedido de ejemplo como un fichero nuevo). Se pone en rojo si hay cambios sin guardar |
| **Editar** | **Añadir propiedad** (en la raíz) y **Añadir definición** |
| **Ver** | Cuánto ocupa el panel de abajo, con los archivos y el JSON Schema: **todo el alto**, **mitad** u **oculto**; **Mostrar lo oculto en el formulario**, que lo enseña o lo quita del mapa; **Pendientes (to-do)…**, con lo que falta por hacer en los ficheros abiertos ([explicación](#pendientes)), y **Modo oscuro**. El tamaño del panel, lo oculto y el modo oscuro se recuerdan en el `localStorage` para la próxima vez |
| **Ayuda** | **Ayuda** (el [manual de ayuda](#manual-de-ayuda)) y **Acerca de** (la versión, que es la de `electron/package.json`, y el autor) |

Al pulsar un menú se abre; con uno abierto, pasar el ratón por otro lo abre, como en una aplicación de escritorio. Cada opción enseña su atajo. El modelo está en `projects/showcase/src/app/models/showcase-menu.model.ts` y las opciones en el getter `menus` de `app.component.ts`.

Abajo a la izquierda, al lado del JSON Schema, el panel **Archivos** tiene los ficheros abiertos, señala los que tienen cambios sin guardar y sirve para pasar de uno a otro. Arriba tiene un filtro por nombre, y con Enter se abre el primero de la lista. Su título abre y cierra el panel de abajo. Cerrado, enseña el nombre del que se está editando, con un ● si tiene cambios sin guardar. Está en `projects/showcase/src/app/file-panel/`.

El icono de la barra de **Archivos** cambia el mapa de las propiedades por el **mapa de los ficheros** abiertos. De **Archivos** cuelgan los que no usa ningún otro y, de cada uno, los ficheros de los que usa definiciones. En la línea se lee la definición, o cuántas son; al pasar el ratón por el fichero salen todas. Uno que usan varios sale en cada uno, pero lo que usa él solo se dibuja una vez.

Se vuelve al mapa de las propiedades al pulsar un fichero (en el mapa o en la lista), con **Volver a las propiedades**, con el mismo icono, al pulsar una clave del JSON Schema o al editar algo. Está en `projects/showcase/src/app/file-map/`.

Las propiedades `x-ui` del showcase son las que entiende Widget Generator. Están en
`projects/showcase/src/app/ui-properties.example.ts`: para añadir otra, se pone un bloque más en esa lista.
No está `label`, porque hace lo mismo que el **Título** del campo. Al abrir un fichero, el
showcase pasa cada etiqueta al título y la quita de `x-ui`; si había las dos, se queda el texto de la etiqueta, que es el
que enseña Widget Generator. El fichero sale «sin guardar» y solo cambia al guardarlo.

### Importar desde TypeScript

Crea las propiedades a partir de una clase, una interfaz o un `type`. Se abre con **Importar TypeScript**, en el panel, o con
**Editar > Importar desde TypeScript…** en el showcase. Al pegar el código se activan los selectores **Clase que se importa** y
**Dónde se añade**, y sale un resumen de lo que se va a añadir.

| En TypeScript | En el esquema |
| --- | --- |
| `string`, `number`, `boolean`, `Date` | Su tipo. `Date` es un `string` con formato `date-time` |
| `campo?`, `campo: string \| null` o un valor inicial | No es requerido. El resto, sí |
| Valor inicial (`cantidad = 1`) | Valor por defecto |
| `T[]`, `Array<T>`, `Set<T>` | `array` |
| `enum` o unión de valores (`'a' \| 'b'`) | Valores permitidos |
| Unión de tipos (`string \| number`) | Campo de varios tipos |
| `Record<string, number>` | `object` que solo admite valores de ese tipo |
| `Partial`, `Required`, `Pick`, `Omit` y `extends` | Las propiedades que resultan |
| Otra clase del texto | Una definición, y una referencia a ella |
| Clase con el nombre de una definición que ya existe | Una referencia a esa definición |
| Clase que no está en el texto | Un `object` provisional |
| `any`, `unknown` o un tipo que no se puede traducir | Esquema a mano, que admite cualquier valor |
| Comentario `/** … */` y `@deprecated` | Descripción y obsoleto |

- **Objetos provisionales:** al seleccionar uno, un aviso dice qué clase falta y **Completar con TypeScript** abre el cuadro para
  pegarla. Si hay varios del mismo tipo, se completan todos. En el esquema llevan un `$comment` hasta entonces, así que se
  reconocen también al volver a abrir el fichero.
- Lo privado, lo protegido, lo estático, los métodos, los `get` y las funciones no se importan.
- Una propiedad que ya existe no se cambia. No hay ningún botón para deshacer la importación.
- Si una clase hereda de otra que no está en el texto, se avisa de que faltan sus propiedades.
- El lector es el compilador de TypeScript (3,3 MB, 0,7 MB comprimido). Va en un fichero aparte que se carga al abrir el cuadro.
  La aplicación que use la librería necesita `typescript` instalado, y al compilar salen tres avisos de ese paquete
  (`perf_hooks` y «Critical dependency») que no afectan al funcionamiento. Con `"allowedCommonJsDependencies": ["typescript"]` en
  `angular.json` se evita otro más.

### Manual de ayuda

Es un cuadro de diálogo con un índice y una sección para cada parte de la aplicación. Para ampliarlo:

- El texto está en `projects/showcase/src/app/help-manual/help-sections.ts`. Cada sección tiene bloques, y un bloque puede llevar
  título, texto, pasos numerados, una imagen y una lista. Lo que va entre `**` sale en negrita.
- Las imágenes van en `projects/showcase/src/assets/help/`, y en el bloque se pone el nombre del fichero y su pie.
  Una captura de una pantalla Retina necesita además `width`, con la mitad de su ancho.

### Varios ficheros abiertos

- Cada fichero nuevo o cargado se añade al panel **Archivos**, sin cerrar los que había. **Cargar JSON…** permite elegir varios a la vez.
- En el panel **Archivos**, la **✕** de cada fichero lo cierra: lo quita de la lista y del `localStorage`, y no borra nada del ordenador. Si
  tiene cambios sin guardar, se muestra y se pregunta antes. La lista sigue abierta para cerrar otros, y al cerrar el último
  queda un esquema vacío.
- Las definiciones de los demás ficheros abiertos se pueden elegir en una referencia. **Editar la definición** pasa a su
  fichero y la selecciona.
- Cada definición dice en cuántos sitios se usa y en cuáles, contando todos los ficheros abiertos. En el mapa sale el número al
  lado de su tipo. Mientras se use en alguno, no se puede eliminar.
- Al cambiar el nombre de una definición se cambian también las referencias a ella de los demás ficheros abiertos. Esos ficheros
  quedan sin guardar, y un aviso dice cuáles son. Mientras el nombre está vacío o es el de otra definición, se quedan con el
  anterior.
- Los ficheros abiertos, con sus cambios sin guardar, se recuerdan en el `localStorage` y siguen ahí al volver a entrar. Si el
  navegador no puede recordarlos, se avisa.
- Eso no escribe en los ficheros del ordenador: para eso hay que **Guardar** cada uno.
- Cargar un fichero que ya está abierto lo actualiza con lo que hay en el disco; si tiene cambios sin guardar, pregunta antes. En
  el navegador se reconoce por el nombre.
- Dos pestañas del navegador comparten lo recordado, y se queda lo de la última en la que se ha cambiado algo.

### Menú Archivo

El JSON es el JSON Schema que se está editando.

| Opción | Atajo | En la aplicación de escritorio | En el navegador |
| --- | --- | --- | --- |
| **Nuevo JSON** | Ctrl/⌘ + N | Añade un esquema vacío | Igual, sin atajo |
| **Cargar ejemplo** | — | Abre el pedido de ejemplo como un fichero nuevo | Igual |
| **Cargar JSON…** | Ctrl/⌘ + O | Elige uno o varios ficheros y los abre | Igual |
| **Guardar** | Ctrl/⌘ + S | Escribe en el fichero abierto. Si es nuevo, pregunta dónde | Lo descarga |
| **Guardar como…** | Ctrl/⌘ + Mayús + S | Pregunta dónde y sigue con ese fichero | Lo descarga |
| **Cerrar fichero** | Ctrl/⌘ + Mayús + W | Cierra el que se está editando y lo quita del panel **Archivos**. No borra nada del ordenador | Igual, sin atajo |

- Los atajos los recoge la propia página, también en la aplicación de escritorio, cuyo menú nativo ya solo tiene Edición, Ver y Ventana (y Salir en Windows y Linux).
- Con cambios sin guardar, pregunta antes de cerrar el fichero. En la aplicación de escritorio se puede guardar, no guardar o cancelar.
- Al cerrar la ventana no pregunta, porque los cambios se recuerdan.
- No detecta si otro programa ha cambiado el fichero: al guardar, se queda lo del generador.
- Lo [pendiente](#pendientes) se guarda a la vez, en un fichero aparte (`.todo.json`). Si solo ha cambiado eso, el esquema no se escribe ni se descarga.
- Al guardar se conservan el orden de las claves, la sangría y lo que el generador no conoce. Los saltos de línea dentro de una lista corta sí pueden cambiar.
- Si algo del editor no va a salir en el fichero (un nombre repetido, una regla incompleta o una referencia sin definición), avisa antes de guardar.
- Si un fichero no se puede abrir o guardar, sale el motivo y lo que se estaba editando no cambia.

## Aplicación de escritorio

El mismo showcase, como aplicación de Electron. No necesita conexión ni servidor.

| Comando | Qué hace |
| --- | --- |
| `npm run electron:start` | Compila el showcase y lo abre en una ventana de escritorio |
| `npm run electron:dist` | Crea los `.dmg` para Mac con Intel (`x64`) y con Apple Silicon (`arm64`); solo se puede hacer en un Mac |
| `npm run electron:dist:win` | Crea el instalador y la versión portable para Windows (`x64`); también funciona desde un Mac |

Los ficheros quedan en `release/`. La primera vez se descarga Electron.

No están firmados con un certificado, así que al abrirlos en otro ordenador Mac y Windows avisan de que el desarrollador no
es de confianza.

El icono está en `electron/icons/`: `icon.icns` para Mac, `icon.ico` para Windows y `icon.png` para el Dock con
`electron:start`. Se han sacado de los tres `.svg` de esa carpeta; `icon-small.svg` es la versión con menos trazos para 16, 24 y
32 px. El de la web es `projects/showcase/src/assets/favicon.ico`.

En Mac, `electron:start` abre una copia de Electron con el nombre y el icono de la aplicación, para que el Dock no ponga
«Electron». La hace `scripts/electron-start.js` la primera vez y la guarda en `node_modules/.cache/electron-app`.

## Desarrollo

| Comando | Qué hace |
| --- | --- |
| `npm start` | Showcase en desarrollo, con recarga al guardar también al cambiar la librería |
| `npm run build` | Compila la librería en `dist/json-schema-generator`, con este README |
| `npm run build:showcase` | Compila el showcase en `dist/showcase` |
| `npm test` | Tests de la librería en Chrome; se repiten al guardar |
| `npm run test:ci` | Los mismos tests, una vez y sin abrir ventana |

| Ruta | Contenido |
| --- | --- |
| `projects/json-schema-generator/src/public-api.ts` | Lo que exporta la librería |
| `projects/json-schema-generator/src/lib/components/` | Generador, mapa, detalle, propiedades `x-ui`, reglas y vista previa |
| `projects/json-schema-generator/src/lib/services/schema-store.service.ts` | Estado de cada generador: propiedades, reglas y selección |
| `projects/json-schema-generator/src/lib/utils/` | Conversión a JSON Schema y desde él, y operaciones sobre el árbol |
| `projects/json-schema-generator/src/lib/models/` | Interfaces |
| `projects/showcase/` | Aplicación de ejemplo |
| `electron/` | Aplicación de escritorio: ventana y ficheros (`main.js`), menú nativo mínimo (`menu.js`) y puente con la página (`preload.js`); el showcase compilado se copia en `electron/showcase` |
| `electron-builder.json` | Configuración de los instaladores |
