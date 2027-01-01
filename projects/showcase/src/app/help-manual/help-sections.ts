import { HelpSection } from '../models/help-section.model';

/** Contenido del manual de ayuda. Para ampliarlo se añade una sección, o un bloque a una que ya existe. */
export const HELP_SECTIONS: HelpSection[] = [
  {
    id: 'primeros-pasos',
    title: 'Primeros pasos',
    blocks: [
      {
        text:
          'Con esta aplicación se crea un JSON Schema sin escribirlo a mano: se dibuja en el mapa y se rellena ' +
          'en un formulario.',
        image: { file: 'pantalla.png', caption: 'El mapa a la izquierda, el detalle a la derecha y, abajo, los archivos y el JSON Schema.', width: 1300 },
      },
      {
        heading: 'Crear un esquema',
        steps: [
          'Elige **Archivo > Nuevo JSON**.',
          'Pulsa **Añadir propiedad**. La propiedad nueva sale en el mapa, ya seleccionada.',
          'Escribe su nombre y elige su tipo en el panel de la derecha. Los cambios se aplican al escribir.',
          'Repite con el resto de propiedades.',
          'Elige **Archivo > Guardar**.',
        ],
        notes: ['Para ver uno ya hecho, pulsa **Cargar ejemplo**.'],
      },
    ],
  },
  {
    id: 'importar-typescript',
    title: 'Importar desde TypeScript',
    blocks: [
      {
        text: 'Si ya tienes una clase o una interfaz en TypeScript, pega su código y se crean todas sus propiedades.',
        steps: [
          'Pulsa **Importar TypeScript** en el panel de la derecha, o elige **Editar > Importar desde TypeScript…**',
          'Pega el código. Puedes pegar varias clases a la vez.',
          'Al pegarlo se activan los dos selectores: **Clase que se importa**, por si hay varias, y **Dónde se añade**.',
          'Revisa el resumen de lo que se va a crear.',
          'Pulsa **Importar**.',
        ],
        image: { file: 'typescript-importar.png', caption: 'Con el código ya pegado: los selectores y el resumen de lo que se va a añadir.' },
      },
      {
        heading: 'Clases que están en otro fichero',
        text:
          'Si una propiedad usa una clase que no has pegado, se crea como un **object** provisional. Al seleccionarla, ' +
          'un aviso dice qué clase falta.',
        steps: ['Selecciona la propiedad en el mapa.', 'Pulsa **Completar con TypeScript**.', 'Pega la clase que falta e impórtala.'],
        image: { file: 'typescript-provisional.png', caption: 'Falta pegar la clase Cliente.' },
        notes: ['Si hay varias propiedades pendientes de la misma clase, se completan todas a la vez.'],
      },
      {
        heading: 'Cómo se convierte',
        notes: [
          'Lo opcional (**?**), lo que admite **null** y lo que tiene un valor inicial no es requerido. El resto, sí.',
          'Las otras clases que pegues a la vez pasan a **Definiciones**.',
          'Un **enum** pasa a valores permitidos.',
          'El comentario de una propiedad pasa a su descripción.',
          'Los métodos y lo privado no se importan.',
          'Las propiedades que ya existen no se cambian.',
        ],
      },
    ],
  },
  {
    id: 'ficheros',
    title: 'Ficheros',
    blocks: [
      {
        text:
          'Puedes tener varios ficheros abiertos. Están abajo a la izquierda, en el panel **Archivos**: pulsa uno para ' +
          'editarlo. También señala los que están **sin guardar**. Si hay muchos, escribe parte del nombre para filtrarlos.',
        notes: [
          'Pulsa el título **Archivos** para abrir o cerrar el panel de abajo.',
          'Con el panel cerrado se ve el nombre del que estás editando. Un **●** al lado indica que está sin guardar.',
        ],
      },
      {
        heading: 'Mapa de los ficheros',
        text: 'Enseña los ficheros abiertos y cuáles usa cada uno, en el sitio del mapa de las propiedades.',
        image: { file: 'mapa-ficheros.png', caption: 'De cada fichero cuelgan los que tienen las definiciones que usa.', width: 914 },
        steps: [
          'Pulsa el icono del mapa, en la barra de **Archivos**.',
          'Pulsa un fichero para ver sus propiedades. Para seguir con el que tenías, pulsa **Volver a las propiedades**.',
        ],
        notes: [
          'En la línea se lee la definición que se usa, o cuántas son. Al pasar el ratón por el fichero salen todas.',
          'También se vuelve a las propiedades al pulsar una clave del JSON Schema o al editar algo.',
          'Un fichero que usan varios sale varias veces, pero lo que usa él se dibuja solo una vez.',
        ],
      },
      {
        heading: 'Menú Archivo',
        notes: [
          '**Nuevo JSON** añade un esquema vacío.',
          '**Cargar JSON…** abre uno o varios ficheros.',
          '**Guardar** escribe en el fichero en la aplicación de escritorio. En el navegador, lo descarga.',
          '**Guardar como…** guarda una copia y sigue con ella. En el navegador, descarga el fichero.',
          '**Cerrar fichero** cierra el que estás editando.',
        ],
      },
      {
        heading: 'Cerrar un fichero',
        steps: ['Abre el panel **Archivos**, abajo a la izquierda.', 'Pulsa la **✕** del que quieras quitar.'],
        notes: [
          'Se quita de la lista y de los que se recuerdan. El fichero del ordenador no se borra.',
          'Si tiene cambios sin guardar, se muestra ese fichero y se pregunta antes de cerrarlo.',
          'Al cerrar el último, queda un esquema vacío.',
        ],
      },
      {
        heading: 'Qué se recuerda',
        text:
          'Los ficheros abiertos siguen ahí al volver a entrar, también con los cambios sin guardar. Para que ' +
          'lleguen a los ficheros del ordenador hay que guardarlos.',
        notes: ['Del menú **Ver** se recuerdan el tamaño del panel de abajo, si se muestra lo oculto y el modo oscuro.'],
      },
    ],
  },
  {
    id: 'mapa',
    title: 'Mapa',
    blocks: [
      {
        text:
          'El nodo azul es el esquema completo, y cada propiedad es un nodo. Su tipo se lee en la línea, y un ' +
          'asterisco indica que es requerida. Si es morado y lleva un rombo (**◆**), depende de una regla.',
      },
      {
        text: 'Los nodos verdes son las definiciones. Las propiedades son blancas, también las de dentro de una definición.',
      },
      {
        text:
          'Los nodos de color azul claro son referencias (**$ref**): usan una definición, y su línea dice cuál. Una lista de ' +
          'referencias es blanca. Si una referencia depende de una regla, es azul claro y lleva el rombo.',
        image: {
          file: 'referencia-mapa.png',
          caption: 'El telefono de Persona es una referencia a la definición telefono, que está en verde.',
          width: 732,
        },
      },
      {
        text:
          'Si un nodo es rojo y su nombre está tachado, está marcado como **Obsoleto** (se explica en **Detalle del campo**). Si es rojo sin tachar, tiene un ' +
          'error, que se explica en su formulario.',
      },
      {
        text:
          'Los nodos marrones están ocultos en el formulario: tienen marcado **Oculto en el formulario** (se explica en ' +
          '**Propiedades x-ui**). Se pueden quitar del mapa en **Ver > Mostrar lo oculto en el formulario**.',
      },
      {
        heading: 'Trabajar con las propiedades',
        notes: [
          '**Editar:** pulsa el nodo y se abre su formulario.',
          '**Añadir una dentro de otra:** pulsa el **+** que sale al pasar el ratón por un objeto o un array de ' +
            'objetos, o **Añadir hija** en el panel.',
          '**Cambiar el orden:** arrastra el nodo arriba o abajo. Una línea azul señala dónde quedará, y ' +
            '**Esc** lo cancela.',
          '**Eliminar:** pulsa **Eliminar** en el panel. Se borra también lo que cuelga de ella, y no pide confirmación.',
        ],
      },
      {
        heading: 'Moverse por el mapa',
        notes: [
          'Arrastra el fondo para moverte y usa la rueda del ratón para acercar o alejar.',
          'El círculo a la derecha de un nodo pliega o despliega su rama.',
          'La lupa busca por nombre.',
        ],
      },
      { text: 'Si dos propiedades del mismo nivel se llaman igual, se ven en rojo: en el esquema solo sale la última.' },
    ],
  },
  {
    id: 'detalle',
    title: 'Detalle del campo',
    blocks: [
      {
        text:
          'Es el formulario de la propiedad seleccionada. Las opciones cambian según el tipo, y las que se ' +
          'dejan vacías no salen en el esquema.',
      },
      {
        heading: 'Lo principal',
        notes: [
          '**Nombre:** la clave en el JSON.',
          '**Tipo:** texto (string), número (number o integer), sí o no (boolean), objeto (object), ' +
            'lista (array) y otros.',
          '**Requerido:** hay que ponerla siempre.',
          '**Título:** el nombre que se ve en el formulario.',
          '**Descripción:** una explicación.',
          '**Valores permitidos:** una lista cerrada. Escribe cada valor y pulsa **Enter**.',
        ],
      },
      {
        heading: 'Buscar en un desplegable',
        text: 'Todos los desplegables tienen un filtro arriba. Es lo más rápido cuando hay muchas definiciones.',
        steps: ['Abre el desplegable y escribe parte del nombre. No distingue mayúsculas ni tildes.', 'Pulsa la opción que buscas.'],
        notes: ['También puedes pasar de una opción a otra con **↓** y **↑**, y cerrar con **Enter**.'],
      },
      {
        heading: 'Más opciones',
        text:
          'Son las opciones menos usadas y están plegadas. Entre paréntesis pone cuántas tienes en uso. Las de la imagen ' +
          'dan información sobre el campo, pero no cambian qué datos son válidos.',
        image: { file: 'mas-opciones.png', caption: 'A la derecha, un ejemplo escrito. A la izquierda, cómo sale en el esquema.' },
        notes: [
          '**Texto de ejemplo:** valores de muestra para quien lea el esquema. Escribe cada uno y pulsa **Enter**.',
          '**Solo lectura:** el valor lo pone el sistema y no se debe cambiar, como un identificador.',
          '**Solo escritura:** el valor se envía, pero no se vuelve a enseñar, como una contraseña.',
          '**Obsoleto:** el campo sigue valiendo, pero no se debe usar en configuraciones nuevas.',
          '**Identificador (x-identifier):** el campo distingue a cada elemento de una lista de objetos, como el número de ' +
            'cada coche de un tren. Al ver los datos con el visor de JSON, avisa si se repite y no deja cambiarlo en todos a la vez.',
          'Solo lectura y solo escritura se contradicen: marca solo una.',
        ],
      },
      {
        text:
          'De estas opciones, Widget Generator solo usa **Obsoleto**. Las demás quedan en el esquema, pero no cambian ' +
          'el formulario.',
      },
      {
        text:
          'En los números salen además otros límites, como el múltiplo. Esos sí cambian qué datos son válidos.',
      },
      {
        heading: 'Campo obsoleto (deprecated)',
        text: 'Márcalo cuando un campo se vaya a dejar de usar, pero haya configuraciones que todavía lo tengan.',
        steps: [
          'Selecciona el campo y abre **Más opciones**.',
          'Marca **Obsoleto**. En el esquema sale como "deprecated": true.',
          'Si quieres, escribe el motivo en **Propiedades x-ui > Aviso**, por ejemplo qué campo usar en su lugar.',
        ],
      },
      {
        heading: 'Lo obsoleto se ve en rojo',
        text: 'En el mapa, el nodo se pone en rojo con el nombre tachado, y en su línea pone «obsoleto».',
        image: {
          file: 'obsoleto-mapa.png',
          caption: 'metodoHttp está obsoleto: su nodo sale en rojo y tachado, y el panel lo avisa.',
          width: 760,
        },
        notes: [
          'Al seleccionarlo, un aviso rojo debajo del nombre dice que es obsoleto. Para quitarlo, desmarca **Obsoleto** en ' +
            '**Más opciones**.',
          'También vale para las definiciones, que dejan de verse en verde.',
          'Los campos de dentro de un objeto obsoleto no cambian de color. Tampoco los que usan una definición obsoleta.',
          'Un nodo rojo sin tachar no es obsoleto: tiene un error, que se explica en su formulario.',
        ],
      },
      {
        text: 'En Widget Generator sale un icono naranja junto al nombre:',
        image: { file: 'obsoleto-resultado.png', caption: 'El campo Método HTTP, marcado como obsoleto.' },
        notes: [
          'Al pasar el ratón por el icono se lee el **Aviso**. Si no has escrito ninguno, pone «Propiedad obsoleta: ' +
            'evita usarla en configuraciones nuevas».',
          'El campo se puede seguir rellenando, y el JSON sigue siendo válido.',
          'El **Aviso** solo se ve si el campo está marcado como obsoleto.',
          'En los objetos y las listas, el icono sale también en el árbol de la izquierda.',
        ],
      },
      {
        heading: 'Un campo con varios tipos',
        text:
          'Elige **varios tipos (oneOf)** en **Tipo**. Cada tipo que admite cuelga del campo en el mapa y se ' +
          'edita como un campo más.',
      },
    ],
  },
  {
    id: 'campo-texto',
    title: 'Campo de texto (string)',
    blocks: [
      {
        text: 'Este es el formulario de un campo de tipo **string**. Solo hace falta rellenar el nombre: lo demás es opcional.',
        image: { file: 'campo-texto.png', caption: 'Un campo requerido que solo admite tres valores.' },
      },
      {
        heading: 'Qué es cada opción',
        notes: [
          '**Nombre:** la clave en el JSON. En la imagen, name.',
          '**Tipo:** string. Al cambiarlo se borran el valor por defecto y los ejemplos.',
          '**Requerido:** si está marcado, el JSON no es válido sin este campo.',
          '**Título:** el nombre que se ve en el formulario.',
          '**Descripción:** una explicación para quien lo rellena.',
          '**Valores permitidos (enum):** la lista cerrada de valores. Se explica más abajo.',
          '**Valor por defecto:** el que se propone al empezar. Si hay valores permitidos, pon uno de ellos.',
          '**Longitud mínima y máxima:** cuántos caracteres puede tener.',
          '**Patrón (regex):** la forma que tiene que tener el texto, con una expresión regular.',
          '**Formato:** un tipo de texto conocido, como email, date o uri.',
        ],
      },
      {
        heading: 'Cómo queda en Widget Generator',
        image: { file: 'campo-texto-resultado.png', caption: 'Un campo de texto, con un valor ya escrito.' },
        notes: [
          'Arriba sale el **título** y, entre paréntesis, el **nombre**. Sin título, sale solo el nombre.',
          'Debajo sale la **descripción**.',
        ],
      },
      {
        heading: 'Valores permitidos (enum)',
        text: 'Úsalos cuando el campo solo admite unos valores concretos.',
        steps: ['Escribe un valor y pulsa **Enter**.', 'Repite con los demás.', 'Para quitar uno, pulsa su **x**.'],
        image: { file: 'valores-permitidos.png', caption: 'Tres valores permitidos.' },
        notes: ['Escríbelos exactamente como tienen que salir en el JSON: las mayúsculas y los guiones cuentan.'],
      },
      {
        text: 'En Widget Generator, el campo pasa a ser un desplegable con esos valores:',
        image: { file: 'valores-permitidos-resultado.png', caption: 'El mismo campo en Widget Generator, con widget-list elegido.' },
        notes: [
          'El asterisco rojo indica que el campo es **requerido**.',
          'En una configuración nueva sale elegido el **valor por defecto**.',
        ],
      },
      {
        heading: 'Ejemplo de patrón',
        text: 'Con ^PED-[0-9]+$ solo valen textos como PED-1024: empiezan por PED- y siguen con números.',
      },
      {
        heading: 'A tener en cuenta',
        notes: [
          'Si hay valores permitidos, no hacen falta la longitud, el patrón ni el formato.',
          'El formato es informativo: depende de cada validador que lo compruebe o no.',
        ],
      },
    ],
  },
  {
    id: 'otras-propiedades',
    title: 'Limitar las propiedades de un objeto',
    blocks: [
      {
        text:
          'Decide si un objeto puede llevar propiedades que no están en el esquema, cuántas puede tener y cómo pueden ' +
          'llamarse. Lo que dejes vacío no limita nada.',
      },
      {
        heading: 'En el esquema completo',
        steps: [
          'Pulsa el nodo azul del mapa.',
          'Rellena los límites que quieras. En la imagen, **Otras propiedades en la raíz** está en **No se admiten**.',
        ],
        image: { file: 'otras-propiedades.png', caption: 'Solo valen las propiedades definidas en el esquema.', width: 372 },
      },
      {
        heading: 'En un objeto',
        text:
          'Selecciona el objeto en el mapa: en su panel están las mismas opciones. Cada objeto tiene las suyas, así que lo ' +
          'que pongas en la raíz no afecta a los objetos de dentro.',
      },
      {
        heading: 'Otras propiedades (additionalProperties)',
        notes: [
          '**Se admite cualquiera:** es lo que pasa si no eliges nada. Para volver a ella, pulsa la **✕** del desplegable.',
          '**No se admiten:** una propiedad que no esté definida da error. Sirve para detectar nombres mal escritos.',
          '**Solo string, number, integer o boolean:** se admiten otras propiedades si su valor es de ese tipo.',
        ],
      },
      {
        heading: 'Mínimo y máximo de propiedades (minProperties y maxProperties)',
        text:
          'Cuántas propiedades tiene que llevar el objeto, como poco y como mucho. Cuentan todas, definidas o no. Con un ' +
          'mínimo de 1, un objeto vacío da error.',
      },
      {
        heading: 'Cómo pueden llamarse (propertyNames)',
        notes: [
          '**Patrón:** una expresión regular que tiene que cumplir cada nombre. Con **^[a-z]**, empieza por minúscula.',
          '**Longitud mínima y máxima:** cuántos caracteres puede tener el nombre.',
          'Mira los nombres, no los valores, y vale también para las propiedades definidas. Si una no cumple, sale un aviso.',
        ],
      },
    ],
  },
  {
    id: 'propiedades-libres',
    title: 'Objeto con propiedades libres',
    blocks: [
      {
        text:
          'Sirve para que quien rellena el formulario en Widget Generator añada sus propias propiedades, además de ' +
          'las que ya tiene el objeto. En el ejemplo es extraInputComponent.',
      },
      {
        heading: 'Configurarlo',
        steps: [
          'Selecciona el objeto en el mapa.',
          'En **Otras propiedades, además de las definidas**, elige **Solo string**.',
          'Más abajo, en **Propiedades x-ui**, busca **Control especial** y elige **Pares de propiedad y valor (objetos)**.',
        ],
        image: { file: 'propiedades-libres.png', caption: 'El objeto seleccionado en el mapa y su control especial.' },
      },
      {
        heading: 'Títulos de las columnas',
        text: 'Al final de **Propiedades x-ui** puedes cambiar los títulos de las dos columnas de los pares.',
        image: { file: 'propiedades-libres-columnas.png', caption: 'Las columnas se llamarán Input y Valor.' },
      },
      {
        heading: 'Propiedades predefinidas',
        text:
          'Las propiedades que añadas al objeto en el mapa se ofrecen ya hechas, para no tener que escribir su nombre.',
        image: { file: 'propiedades-libres-mapa.png', caption: 'El objeto tiene idWidget, wcTitle y headerActions.' },
        notes: [
          'Las de texto, número o sí y no se rellenan como un par. Aquí, idWidget y wcTitle.',
          'Las listas y los objetos se rellenan con su propio formulario. Aquí, headerActions.',
        ],
      },
      {
        heading: 'Cómo queda en Widget Generator',
        text:
          'El objeto sale como un botón con una llave, debajo de los campos. Mientras no tenga ninguna propiedad, no ' +
          'aparece en el JSON.',
        image: { file: 'propiedades-libres-resultado.png', caption: 'A la izquierda, el JSON. A la derecha, el botón del objeto.' },
      },
      {
        text: 'Al pulsar el botón se abren los pares:',
        image: { file: 'propiedades-libres-pares.png', caption: 'Dos pares, idWidget y color, y debajo la lista headerActions.' },
        notes: [
          '**Añadir par** añade una propiedad con el nombre que quieras.',
          '**Predefinidos** ofrece las propiedades simples del objeto que aún no se han añadido.',
          'La papelera quita una propiedad.',
        ],
      },
      {
        heading: 'Rellenar una lista',
        steps: [
          'Pulsa la lista, debajo de los pares.',
          'Pulsa **Añadir elemento**.',
          'Rellena sus campos. Para añadir otro, vuelve a la lista o pulsa su **+** en el árbol de la izquierda.',
        ],
        image: { file: 'propiedades-libres-elemento.png', caption: 'El primer elemento de headerActions.' },
      },
      {
        heading: 'Si no deja añadir propiedades',
        text:
          'Revisa el **Control especial**. Si está vacío o tiene otro valor, Widget Generator enseña solo las ' +
          'propiedades definidas en el objeto.',
      },
    ],
  },
  {
    id: 'lista-limites',
    title: 'Limitar los elementos de una lista',
    blocks: [
      {
        text: 'Decide qué lleva una lista, cuántos elementos admite y si se pueden repetir. Lo que dejes vacío no limita nada.',
      },
      {
        steps: [
          'Selecciona la lista en el mapa. Su **Tipo** es **array**.',
          'En **Tipo de elemento**, elige cómo es cada elemento.',
          'Más abajo, rellena los límites que quieras.',
        ],
        image: { file: 'lista-limites.png', caption: 'Una lista de uno a tres elementos, todos distintos.', width: 372 },
      },
      {
        heading: 'Qué hace cada límite',
        notes: [
          '**Mínimo de elementos (minItems):** con un 1, una lista vacía da error.',
          '**Máximo de elementos (maxItems):** con un 3, el cuarto elemento da error.',
          '**Sin elementos repetidos (uniqueItems):** no puede haber dos elementos iguales. Si son objetos, dos son iguales ' +
            'cuando coinciden en todas sus propiedades.',
        ],
      },
      {
        text: 'Un mínimo no obliga a que la lista esté: para eso, marca además **Requerido**.',
      },
    ],
  },
  {
    id: 'lista-valores',
    title: 'Lista con valores preconfigurados',
    blocks: [
      {
        text:
          'Sirve para una lista de textos o de números en la que quieres ofrecer valores ya preparados, como los permisos ' +
          'de un usuario. Así no hay que escribirlos a mano.',
      },
      {
        steps: [
          'Selecciona la lista en el mapa. Su **Tipo** es **array** y su **Tipo de elemento**, **string**, **number** o **integer**.',
          'En **Valores preconfigurados de los elementos**, escribe cada valor y pulsa **Enter**.',
          'Decide si se admiten también valores nuevos.',
        ],
        image: { file: 'lista-valores.png', caption: 'Tres permisos preparados. También se podrá escribir otro.', width: 358 },
      },
      {
        heading: 'Admitir también valores nuevos',
        notes: [
          '**Marcado:** los valores son sugerencias y se puede escribir cualquier otro. En el esquema salen como **examples**.',
          '**Sin marcar:** solo valen los de la lista y cualquier otro da error. En el esquema salen como **enum**.',
        ],
      },
      {
        heading: 'Cómo queda en Widget Generator',
        text: 'La lista sale como un campo más del formulario. Al escribir, se filtran los valores.',
        steps: [
          'Abre el desplegable y elige un valor, o empieza a escribirlo.',
          'Si es nuevo, elige **Añadir «…»** o pulsa **Enter**.',
          'Para quitar un valor, pulsa su **✕**.',
        ],
        image: { file: 'lista-valores-resultado.png', caption: 'Un permiso elegido y otro nuevo a punto de añadirse.', width: 460 },
      },
    ],
  },
  {
    id: 'lista-varios-tipos',
    title: 'Lista con elementos de varios tipos',
    blocks: [
      {
        text:
          'Sirve para una lista en la que cada elemento puede ser de un tipo distinto. En el ejemplo, cada elemento de ' +
          'columns es un campo suelto (un objeto) o un array de campos.',
      },
      {
        heading: '1. Elegir varios tipos',
        steps: [
          'Selecciona la lista en el mapa. Su **Tipo** es **array**.',
          'En **Tipo de elemento**, elige **varios tipos (oneOf)**.',
        ],
        image: { file: 'lista-tipo-elemento.png', caption: 'La opción está en el desplegable Tipo de elemento.' },
        notes: ['Lo que tenían los elementos se conserva como primera opción, y se añade otra.'],
      },
      {
        heading: '2. Definir cada opción',
        text: 'La lista pasa a ser un «array de varios tipos», y cada tipo que admite es una opción que cuelga de ella.',
        steps: [
          'Pulsa una opción en el mapa y elige **object** en **Tipo**: es el campo suelto.',
          'Pulsa la otra y elige **array** en **Tipo** y **object** en **Tipo de elemento**: es el array de campos.',
          'En cada una, pulsa **Añadir hija** para poner las propiedades del objeto.',
        ],
        image: { file: 'lista-nodo.png', caption: 'Las dos opciones de columns, cada una con su propiedad. Aquí ya tienen nombre.' },
        notes: [
          'Para añadir otra opción, selecciona la lista y pulsa **Añadir tipo**.',
          'Si las dos opciones tienen los mismos campos, ponlos en una definición y úsala en ambas con **referencia ($ref)**.',
          'Un elemento tiene que encajar en una sola opción. Si dos se parecen, sale un aviso.',
        ],
      },
      {
        heading: '3. Poner nombre a cada opción',
        steps: [
          'Pulsa la opción en el mapa: es el nodo que cuelga directamente de la lista.',
          'Escribe su texto en **Nombre de la opción (title)**.',
        ],
        image: { file: 'lista-nombre-opcion.png', caption: 'Es el primer campo del panel de la opción.' },
      },
      {
        text: 'El nombre sale en el nodo de la opción:',
        image: { file: 'lista-opciones.png', caption: 'La opción seleccionada es «Nuevo array de campos».' },
        notes: [
          'El título de las propiedades que hay dentro, como nuevoCampo, es otra cosa: solo da nombre a ese campo.',
        ],
      },
      {
        heading: 'Cómo queda en Widget Generator',
        text: 'Al pulsar el **+** de la lista se elige qué añadir, con el nombre de cada opción.',
        image: { file: 'lista-menu.png', caption: 'Las dos opciones de columns.' },
        notes: ['Si sale «Elemento», esa opción no tiene nombre.'],
      },
    ],
  },
  {
    id: 'lista-posiciones',
    title: 'Lista con elementos según su posición',
    blocks: [
      {
        text:
          'Sirve para una lista en la que cada sitio tiene su significado. Por ejemplo, primero un nombre y después una ' +
          'cantidad. En JSON Schema es **prefixItems**.',
      },
      {
        steps: [
          'Selecciona la lista en el mapa. Su **Tipo** es **array**.',
          'En **Tipo de elemento**, elige **según la posición (prefixItems)**. Salen dos posiciones, que cuelgan de la lista.',
          'Pulsa cada posición en el mapa para elegir su tipo y, si quieres, ponerle un nombre.',
        ],
        image: { file: 'lista-posiciones.png', caption: 'La lista linea, con dos posiciones: Nombre y Cantidad.', width: 410 },
        notes: [
          'Para añadir otra, selecciona la lista y pulsa **Añadir posición**.',
          'Para cambiar el orden, arrastra la posición en el mapa.',
        ],
      },
      {
        heading: 'Si la lista es más larga o más corta',
        notes: [
          '**Más elementos, después de los definidos (items):** decide si puede haber más. Con **No se admiten**, sobra ' +
            'todo lo que pase de las posiciones definidas.',
          '**Mínimo de elementos:** una lista más corta es válida si no lo pones. Con dos posiciones obligatorias, pon un 2.',
        ],
      },
    ],
  },
  {
    id: 'definiciones',
    title: 'Definiciones',
    blocks: [
      { text: 'Una definición es un esquema con nombre que se escribe una vez y se usa en varios campos.' },
      {
        heading: 'Crear una y usarla',
        steps: [
          'Pulsa **Añadir definición** y rellénala como cualquier campo.',
          'Selecciona el campo que la va a usar y elige el tipo **referencia ($ref)**.',
          'Elige la definición en el desplegable.',
        ],
        notes: [
          '**Editar la definición** lleva a su formulario.',
          'Mientras la use algún campo, una definición no se puede eliminar.',
        ],
      },
      {
        heading: 'Saber dónde se usa',
        text:
          'Selecciona la definición: su formulario dice en cuántos sitios se usa y en cuáles, contando todos los ' +
          'ficheros abiertos. En el mapa, el número sale al lado de su tipo.',
      },
      {
        heading: 'Cambiarle el nombre',
        text: 'Escribe el nombre nuevo en su formulario. Los campos que la usan siguen llevando a ella.',
        notes: [
          'También se cambia en los demás ficheros abiertos que la usan. Un aviso dice cuáles son: pasa a cada uno y ' +
            'guárdalo.',
          'En un fichero que no está abierto no se cambia. Ábrelo antes de cambiar el nombre.',
        ],
      },
      {
        heading: 'Convertir una propiedad en definición',
        steps: [
          'Pasa el ratón por el nodo de la propiedad en el mapa.',
          'Pulsa el botón del enlace, al lado del **+**.',
          'Lee el aviso, que dice cómo se va a llamar la definición, y pulsa **Convertir**.',
          'La propiedad pasa a **Definiciones** con todo lo que tiene, y en su sitio queda una referencia.',
          'Cambia el nombre de la definición si quieres: la referencia la sigue.',
        ],
        notes: [
          'También vale para una opción de una lista de varios tipos.',
          'El botón no sale en una definición, en un campo que ya es una referencia, ni en una propiedad cuyo valor ' +
            'compara una regla.',
        ],
      },
      {
        heading: 'Definiciones de otro fichero',
        text:
          'Abre también el otro fichero. Sus definiciones salen en el mismo desplegable, con el nombre del ' +
          'fichero al lado.',
      },
    ],
  },
  {
    id: 'combinacion',
    title: 'Juntar definiciones (allOf)',
    blocks: [
      {
        text:
          'Una combinación junta varias partes en un mismo objeto, que tiene las propiedades de todas. En el ejemplo, ' +
          '**FhirpathConfTexto** tiene lo mismo que **FhirpathConf** y además **prefix** y **suffix**.',
        image: { file: 'combinacion.png', caption: 'La definición y sus dos partes en el mapa.', width: 620 },
      },
      {
        heading: 'Crearla',
        steps: [
          'Crea una definición con las propiedades que quieres añadir. Aquí es **PrefixSuffix**, un **object** con dos textos.',
          'Crea otra definición y elige **combinación (allOf)** en **Tipo**. Salen dos partes colgando de ella.',
          'Pulsa la primera parte en el mapa y elige **FhirpathConf** en **Definición**.',
          'Pulsa la segunda y elige **PrefixSuffix**.',
          'Donde quieras las dos cosas, usa la definición nueva. Donde no, sigue usando **FhirpathConf**.',
        ],
        notes: [
          'Para sumar otra, selecciona la combinación y pulsa **Añadir parte**.',
          'Una parte también puede ser un **object** con sus propiedades, sin crear una definición aparte.',
          'Con **varios tipos (oneOf)** se elige una de las opciones. Con **combinación (allOf)** se cumplen todas a la vez.',
          'Ninguna parte puede tener **No se admiten** en **Otras propiedades**: rechazaría las de las demás.',
        ],
      },
      {
        heading: 'Cómo queda en Widget Generator',
        text: 'Se ve un solo formulario, con todas las propiedades seguidas y las reglas de cada parte.',
        image: { file: 'combinacion-resultado.png', caption: 'Los campos de FhirpathConf y, al final, prefix y suffix.', width: 480 },
      },
    ],
  },
  {
    id: 'x-ui',
    title: 'Propiedades x-ui',
    blocks: [
      {
        text:
          'Dicen cómo se enseña un campo en Widget Generator, por ejemplo su icono o su sección. No cambian qué ' +
          'datos son válidos. Están debajo del detalle, y cada tipo de campo tiene las suyas.',
      },
      {
        heading: 'Las más usadas',
        notes: [
          '**Icono:** el dibujo que acompaña al campo. Se elige en una lista.',
          '**Texto de ejemplo:** se ve dentro del campo cuando está vacío.',
          '**Orden:** los campos con un número menor salen antes.',
          '**Sección:** agrupa campos. Los que tienen la misma sección salen juntos.',
          '**Control especial:** cambia la forma de rellenar el campo, por ejemplo con un texto largo o con ' +
            'pares de propiedad y valor.',
        ],
      },
      {
        heading: 'Elegir un icono',
        steps: [
          'Selecciona un campo de tipo object, array o referencia. **Icono** está en sus propiedades x-ui.',
          'Abre el desplegable y escribe parte del nombre en el filtro. Los nombres están en inglés: cog es un engranaje.',
          'Pulsa el icono. Su dibujo se queda a la izquierda, y en el esquema se guarda su clase, por ejemplo pi pi-cog.',
        ],
        notes: [
          'Están todos los de PrimeIcons. También puedes escribir la clase a mano, sin abrir la lista.',
          'Para quitarlo, pulsa la **x** del desplegable.',
        ],
        image: { file: 'icono.png', caption: 'La lista de iconos, filtrada.', width: 360 },
      },
      {
        heading: 'Ocultar un campo en el formulario',
        steps: ['Selecciona el campo.', 'En sus propiedades x-ui, marca **Oculto en el formulario**.'],
        notes: [
          'En el mapa, su nodo se pone en marrón y en su línea pone «oculto». El campo sigue en el esquema.',
          'Los campos de dentro de un objeto oculto no cambian de color. Tampoco los que usan una definición oculta.',
          'Si también está obsoleto o tiene un error, se ve en rojo.',
          'Para quitar del mapa todo lo oculto, desmarca **Ver > Mostrar lo oculto en el formulario**. Para volver a verlo, ' +
            'márcalo otra vez. El esquema no cambia.',
          'Aunque no se muestre lo oculto, el campo que estás editando sigue en el mapa hasta que seleccionas otro.',
          'Se recuerda para la próxima vez. Si al abrir la aplicación echas en falta un campo, mira si está desmarcado.',
        ],
        image: {
          file: 'oculto-mapa.png',
          caption: 'urgente y motivoUrgencia están ocultos. motivoUrgencia conserva el rombo de su regla.',
          width: 375,
        },
      },
      {
        heading: 'Agrupar campos en una sección',
        steps: [
          'Selecciona el objeto que contiene los campos. Si están en el primer nivel, pulsa el nodo azul.',
          'En **Secciones del formulario**, escribe la sección. Por ejemplo, { "Deprecadas": { "collapsed": true } } ' +
            'define una que empieza plegada.',
          'Selecciona cada campo y elige la sección en el desplegable de **Sección**.',
        ],
        notes: [
          'También puedes escribir en **Sección** un nombre que no esté en la lista. Después se ofrece en los demás campos ' +
            'del mismo objeto.',
          'El nombre tiene que ser el mismo, también en las mayúsculas: por eso es mejor elegirlo que escribirlo.',
          'Si cambias el nombre en **Secciones del formulario**, hay que volver a elegirlo en sus campos.',
        ],
      },
    ],
  },
  {
    id: 'pendientes',
    title: 'Pendientes (to-do)',
    blocks: [
      {
        text:
          'Sirven para apuntar lo que falta por hacer. Son notas para ti: no salen en el esquema.',
      },
      {
        heading: 'Apuntar algo',
        steps: [
          'Selecciona la propiedad o la definición. Para una nota de todo el esquema, pulsa el nodo azul.',
          'Escribe en **Pendiente (to-do)**, al final del panel.',
        ],
        notes: [
          'En el mapa, en la línea de la propiedad pone «pendiente». Al pasar el ratón por su nodo se lee la nota.',
          'Cuando lo hayas resuelto, borra el texto.',
        ],
      },
      {
        heading: 'Dónde se guardan',
        text: 'Con **Archivo > Guardar**, a la vez que el esquema.',
        notes: [
          'En la aplicación de escritorio, en un fichero junto al esquema: las de "pedido.json" van en "pedido.todo.json".',
          'Para llevarlas a otro ordenador, copia los dos ficheros. Después abre el esquema, y las notas se cargan con él.',
          'En el navegador se quedan en ese navegador, por el nombre del fichero.',
        ],
      },
      {
        heading: 'Ver todo lo pendiente',
        steps: [
          'Elige **Ver > Pendientes (to-do)…**. Salen las notas de todos los ficheros abiertos.',
          'Pulsa una para ir al formulario de su propiedad, aunque esté en otro fichero.',
        ],
        image: { file: 'pendientes.png', caption: 'Lo pendiente en dos ficheros abiertos.', width: 720 },
      },
    ],
  },
  {
    id: 'traducciones',
    title: 'Campo con traducciones',
    blocks: [
      {
        text:
          'Sirve para un texto que se traduce, como la etiqueta de una columna. El campo guarda una clave, y debajo se ' +
          'escribe su texto en cada idioma. En el ejemplo, el campo es label.',
      },
      {
        heading: '1. Definir los idiomas',
        steps: [
          'Añade un campo de tipo **object** para las traducciones, por ejemplo i18n.',
          'Dentro, añade otro **object** por cada idioma: es y en.',
        ],
        image: { file: 'traducciones-mapa.png', caption: 'i18n, con es y en, está dentro de config. El campo label usa sus idiomas.' },
        notes: [
          'Para ver y editar todas las traducciones juntas, elige en cada idioma **Pares de propiedad y valor** en ' +
            '**Control especial**.',
        ],
      },
      {
        heading: '2. Configurar el campo',
        steps: [
          'Selecciona el campo que se traduce. Su **Tipo** es **string**.',
          'En **Propiedades x-ui**, elige **Clave de traducción** en **Control especial**.',
          'En **Ruta de las traducciones**, escribe el camino completo hasta el objeto de los idiomas, separado por puntos. ' +
            'En el ejemplo es **config.i18n**.',
        ],
        notes: [
          'La ruta empieza en el widget, no en el fichero ni en el campo. Si i18n no está dentro de nada, es solo i18n.',
          'Si un nombre lleva puntos, se escribe tal cual: **ohhda.widgets.config.json.i18n**.',
        ],
      },
      {
        heading: 'Cómo queda en Widget Generator',
        steps: ['Escribe la clave, por ejemplo label.name.', 'Escribe debajo su texto en cada idioma.'],
        image: { file: 'traducciones-resultado.png', caption: 'La marca verde indica que ese idioma ya tiene texto.' },
        notes: [
          'En el campo se guarda la clave, y los textos, en config.i18n.es y config.i18n.en.',
          'Los idiomas aparecen al escribir la clave. Si a uno le falta el texto, sale un aviso.',
          'Dos campos con la misma clave comparten los textos.',
          'Si cambias la clave, los textos de la anterior no se borran ni se copian a la nueva.',
          'Si sale «No hay idiomas definidos», mira que el objeto de las traducciones tenga dentro un **object** por idioma. ' +
            'Si los tiene, revisa la **Ruta de las traducciones**.',
        ],
      },
    ],
  },
  {
    id: 'reglas',
    title: 'Reglas',
    blocks: [
      { text: 'Relacionan las propiedades de un mismo objeto. Se editan debajo del detalle, al seleccionar el objeto.' },
      {
        heading: 'Tipos de regla',
        notes: [
          '**Según el valor de otra propiedad:** si una propiedad tiene cierto valor, o simplemente está puesta, otras son obligatorias ' +
            'o están prohibidas. También se dice qué pasa si no lo tiene.',
          '**Al menos una obligatoria:** hay que poner como mínimo una de varias.',
          '**Exactamente una obligatoria:** hay que poner una de varias, y solo una.',
        ],
      },
      {
        heading: 'Prohibir una propiedad según el valor de otra',
        text: 'En este ejemplo, si **type** es **icon**, no se puede poner **label**.',
        steps: [
          'Selecciona el objeto que tiene las dos propiedades. Si están en la raíz, pulsa el nodo azul **Esquema**.',
          'Pulsa **Añadir regla** y deja el tipo **Según el valor de otra propiedad**.',
          'En **Si**, elige **type**, **es** e **icon**.',
          'En **Prohibidas**, dentro de **si se cumple**, elige **label**.',
          'Comprueba la tabla **Resultado**.',
        ],
        image: {
          file: 'regla-prohibida.png',
          caption: 'La primera línea resume la regla. Al pulsarla se abre o se cierra.',
          width: 353,
        },
        notes: [
          'La tabla dice cómo queda cada propiedad: **label** está prohibida si se cumple y es opcional si no.',
          'Si **label** está marcada como **Requerido**, la regla se contradice y no sale en el esquema.',
          'La **Nota** es opcional y sirve para explicar el motivo. La papelera elimina la regla.',
        ],
      },
      {
        heading: 'Qué pasa si no se cumple',
        text:
          'La parte **Si no se cumple** es opcional. En este ejemplo, si **type** es **icon** no se puede poner ' +
          '**label**, y si no lo es, no se puede poner **title**.',
        steps: [
          'Selecciona en el mapa el objeto que contiene las propiedades. Aquí es **nuevoCampo**.',
          'En **Prohibidas**, dentro de **Si no se cumple**, elige **title**.',
          'Comprueba la tabla **Resultado**.',
        ],
        image: {
          file: 'regla-si-no.png',
          caption: 'A la izquierda, el objeto seleccionado con sus tres propiedades. A la derecha, su regla.',
          width: 763,
        },
        notes: [
          'La tabla tiene una fila por propiedad: **title** es opcional si se cumple y está prohibida si no. **label**, al revés.',
          '**Prohibidas** impide ponerlas en ese caso. No las hace obligatorias en el otro: ahí son opcionales.',
          '**Obligatorias** exige ponerlas en ese caso. Si además quieres que **title** sea obligatoria con **icon**, elígela ' +
            'en **Obligatorias**, dentro de **si se cumple**.',
          'También se considera que no se cumple si falta **type**. Si la comparación es **no es** o **no es uno de**, es al revés.',
          'Una propiedad no puede ser obligatoria y prohibida en el mismo caso.',
        ],
      },
      {
        heading: 'Exigir propiedades si otra tiene valor',
        text:
          'Sirve cuando da igual cuál sea el valor. En este ejemplo, si **resourceExternal** tiene valor, hay que poner también ' +
          '**fhirpathExternal** y **fhirpathIdExternal**.',
        steps: [
          'Selecciona el objeto que tiene las propiedades y pulsa **Añadir regla**.',
          'En **Si**, elige **resourceExternal** y **tiene valor**.',
          'En **Obligatorias**, dentro de **si se cumple**, elige las otras dos.',
        ],
        image: { file: 'regla-tiene-valor.png', caption: 'La tabla dice que las dos son obligatorias si se cumple.', width: 353 },
        notes: [
          'Vale para una propiedad de cualquier tipo, también una referencia o una de varios tipos. En esas solo se puede ' +
            'elegir **tiene valor** o **no tiene valor**.',
          'Para que no se puedan poner sin **resourceExternal**, elígelas también en **Prohibidas**, dentro de **Si no se cumple**.',
        ],
      },
      {
        heading: 'Ver en el mapa qué propiedades dependen de una regla',
        text: 'Su nodo es morado y lleva un rombo (**◆**) detrás del nombre. Si es una referencia, es azul claro.',
        image: {
          file: 'regla-marca.png',
          caption: 'title y label dependen de una regla. type no se marca, porque es la que decide.',
          width: 760,
        },
        notes: [
          'Al pasar el ratón por el nodo se lee la regla y cómo queda la propiedad.',
          'Al seleccionarlo, el panel dice lo mismo. **Ver las reglas** lleva al objeto que las tiene.',
          'Las reglas que no salen en el esquema no se marcan.',
        ],
      },
      { text: 'Un triángulo señala las reglas que no salen en el esquema. Al abrirlas se lee el motivo.' },
    ],
  },
  {
    id: 'json-schema',
    title: 'JSON Schema',
    blocks: [
      {
        text:
          'El panel de abajo, a la derecha de los archivos, enseña el esquema que se va a guardar y se actualiza con cada cambio. Los iconos ' +
          'de su barra lo ponen a todo el alto, a la mitad o lo ocultan.',
      },
      {
        notes: [
          'El tamaño del panel también se elige en el menú **Ver**.',
          'Pulsa una clave para abrir el formulario de esa propiedad.',
          'Al pasar el ratón por una línea salen los botones para copiar su valor o su ruta. En la primera, se ' +
            'copia el esquema completo.',
        ],
      },
    ],
  },
  {
    id: 'aspecto-version',
    title: 'Modo oscuro y versión',
    blocks: [
      {
        heading: 'Modo oscuro',
        text: 'Elige **Ver > Modo oscuro** para ponerlo o quitarlo. Se recuerda para la próxima vez.',
        image: { file: 'modo-oscuro.png', caption: 'La aplicación en modo oscuro.', width: 1300 },
      },
      {
        heading: 'Versión',
        text: 'La versión y el autor están en **Ayuda > Acerca de**.',
      },
    ],
  },
];
