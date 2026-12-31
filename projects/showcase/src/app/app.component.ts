import { ChangeDetectorRef, Component, ElementRef, HostListener, NgZone, ViewChild } from '@angular/core';
import {
  JsgDefinitionFile,
  JsgDefinitionLocation,
  JsgDefinitionUse,
  JsgDocument,
  JsgTodo,
  JsgUiProperty,
  JsonSchemaGeneratorComponent,
  applyTodos,
  findOmissions,
  listTodos,
  parseJsonSchema,
  renameExternalReferences,
} from '@robequiron/json-schema-generator';

import { moveLabelsToTitles } from './label-to-title.utils';
import { DesktopBridge, FileAction } from './models/desktop-bridge.model';
import { FileContent } from './models/file-content.model';
import { FileTodos } from './models/file-todos.model';
import { GeneratorEvent } from './models/generator-event.model';
import { SchemaFile } from './models/schema-file.model';
import { ShowcaseDialog } from './models/showcase-dialog.model';
import { ShowcaseMenu, ShowcaseMenuItem } from './models/showcase-menu.model';
import { Workspace } from './models/workspace.model';
import { ORDER_DEFINITIONS, ORDER_FIELDS, ORDER_RULES, ORDER_UI } from './order.example';
import { containsText, detectIndent, downloadText, readJsonText, writeSchemaText } from './schema-file.utils';
import { hasSameTodos, isTodoFile, readStoredTodos, storeTodos, writeTodoText } from './todo-storage.utils';
import { EXAMPLE_UI_PROPERTIES } from './ui-properties.example';
import {
  describeState,
  findFreeName,
  findNewNames,
  hasUnsavedChanges,
  hasUnsavedSchema,
  hasUnsavedTodos,
  listDefinitionFiles,
  listDefinitionUses,
  listLinkedFiles,
  readWorkspace,
  storeWorkspace,
} from './workspace.utils';

/** Eventos que se conservan en la lista. */
const MAX_EVENTS = 5;

const NEW_FILE_NAME = 'esquema.json';
const EXAMPLE_FILE_NAME = 'pedido.json';
const EMPTY_DOCUMENT: JsgDocument = { fields: [], rules: [], ui: {}, definitions: [], rootKeywords: {} };
const EXAMPLE_DOCUMENT: JsgDocument = {
  fields: ORDER_FIELDS,
  rules: ORDER_RULES,
  ui: ORDER_UI,
  definitions: ORDER_DEFINITIONS,
  rootKeywords: {},
};

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
})
export class AppComponent {
  // 3. Variables públicas
  @ViewChild(JsonSchemaGeneratorComponent) generator?: JsonSchemaGeneratorComponent;
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;
  /** Plantilla mínima para usar el generador. */
  readonly templateCode = `<jsg-json-schema-generator
  [(fields)]="fields"
  [(rules)]="rules"
  [(definitions)]="definitions"
  [definitionFiles]="definitionFiles"
  [definitionUses]="definitionUses"
  (definitionOpen)="openDefinition($event)"
  [(ui)]="ui"
  [(rootKeywords)]="rootKeywords"
  [(todo)]="todo"
  [uiProperties]="uiProperties"
  (schemaChange)="schema = $event"></jsg-json-schema-generator>`;
  /** Ficheros abiertos, en el orden en que se han abierto. Siempre hay alguno. */
  files: SchemaFile[] = [];
  /** El que se está editando. */
  file!: SchemaFile;
  /** Definiciones de los demás ficheros, que se pueden usar en una referencia. */
  definitionFiles: JsgDefinitionFile[] = [];
  /** Quién usa en los demás ficheros las definiciones del que se está editando. */
  definitionUses: JsgDefinitionUse[] = [];
  /** Propiedades x-ui que se pueden configurar en cada campo. */
  readonly uiProperties: JsgUiProperty[] = EXAMPLE_UI_PROPERTIES;
  /** El mapa enseña lo oculto en el formulario. No se recuerda: al abrir la aplicación se ve todo. */
  showHidden = true;
  /** Diálogo abierto, o null. */
  openDialog: ShowcaseDialog | null = null;
  readonly dialogTitles: Record<ShowcaseDialog, string> = {
    usage: 'Cómo se usa en tu plantilla',
    events: 'Eventos que recibe tu aplicación',
    help: 'Ayuda',
    todos: 'Pendientes de los ficheros abiertos',
  };
  /** Lo pendiente de los ficheros abiertos que tienen algo, como estaba al abrir su lista. */
  fileTodos: FileTodos[] = [];
  /** Últimos eventos del generador, del más reciente al más antiguo. */
  events: GeneratorEvent[] = [];
  /** Los ficheros abiertos están guardados en el navegador: al cerrar no se pierde nada. */
  isRemembered = true;
  /** Menú de la barra que está abierto (por su texto), o null. */
  openMenu: string | null = null;
  /** Texto con el que `openMenu` indica que está abierto el selector de ficheros. */
  readonly filesMenu = 'Ficheros abiertos';
  /** Texto con el que se filtra la lista del selector de ficheros. */
  fileFilter = '';
  /** Hay una operación con ficheros en marcha: no se empieza otra, ni se cambia de fichero, hasta que acabe. */
  isBusy = false;
  /** Por qué ha fallado la última operación con un fichero, o null. */
  fileError: string | null = null;
  /** Aplicación de escritorio. En el navegador no existe, y los ficheros se suben y se descargan. */
  readonly desktop = (window as unknown as { jsonSchemaDesktop?: DesktopBridge }).jsonSchemaDesktop;

  /** Opciones de Ver: cuánto ocupa el JSON Schema. */
  readonly schemaViewItems: [Parameters<JsonSchemaGeneratorComponent['showSchema']>[0], string][] = [
    ['full', 'JSON Schema: todo el alto'],
    ['half', 'JSON Schema: mitad'],
    ['hidden', 'JSON Schema: oculto'],
  ];
  /** Para mostrar ⌘ o Ctrl en los atajos. */
  readonly isMac = /Mac|iPhone|iPad/.test(navigator.platform);

  // 4. Variables privadas
  private lastEventId = 0;
  /**
   * Los demás ficheros y los nombres de las definiciones como estaban al empezar a editar este. Al renombrar una se
   * parte siempre de ahí: si se partiera de cada letra escrita, se podría pasar por el nombre de otra definición.
   */
  private linkedDocuments = new Map<SchemaFile, JsgDocument>();
  private oldDefinitionNames = new Map<string, string>();
  /** Último nombre válido de cada definición. */
  private currentDefinitionNames = new Map<string, string>();
  /** Ficheros que han cambiado al renombrar definiciones de otro. */
  private renamedFiles: SchemaFile[] = [];

  constructor(
    zone: NgZone,
    private readonly changeDetector: ChangeDetectorRef,
  ) {
    // El aviso del menú nativo llega fuera de Angular.
    this.desktop?.onAction((action) => zone.run(() => this.runFileAction(action)));
    const workspace = readWorkspace();
    if (workspace) {
      this.openWorkspace(workspace);
    } else {
      this.addFile(EXAMPLE_FILE_NAME, EXAMPLE_DOCUMENT);
    }
  }

  /** Al abrir el selector de ficheros se puede escribir directamente. */
  @ViewChild('fileFilterInput') set fileFilterInput(input: ElementRef<HTMLInputElement> | undefined) {
    input?.nativeElement.focus();
  }

  /** Ficheros abiertos cuyo nombre contiene el texto del filtro. */
  get filteredFiles(): SchemaFile[] {
    return this.files.filter((file) => containsText(file.name, this.fileFilter));
  }

  /** Ficheros que han cambiado al renombrar una definición de otro y están sin guardar. */
  get renamedFileNames(): string {
    const pendingFiles = this.renamedFiles.filter((file) => this.files.includes(file) && hasUnsavedChanges(file));
    return pendingFiles.map((file) => file.name).join(', ');
  }

  /** Hay cambios que no están en el fichero. */
  get isDirty(): boolean {
    return hasUnsavedChanges(this.file);
  }

  /**
   * Barra de menús, como la de json-map: Archivo, Editar, Ver y Ayuda. Se arma con el estado actual
   * (p. ej. Guardar se pone en rojo si hay cambios sin guardar).
   */
  get menus(): ShowcaseMenu[] {
    const shortcutKey = this.isMac ? '⌘' : 'Ctrl';
    const schemaView = this.generator?.schemaView ?? 'hidden';
    return [
      {
        label: 'Archivo',
        alert: this.isDirty,
        submenu: [
          // Ctrl + N y Ctrl + Mayús + W son del navegador (ventana nueva, cerrar): solo en escritorio.
          { label: 'Nuevo JSON', shortcut: this.desktop ? `${shortcutKey} + N` : undefined, click: () => this.runFileAction('new') },
          { label: 'Cargar JSON…', shortcut: `${shortcutKey} + O`, click: () => this.runFileAction('open') },
          { label: 'Cargar ejemplo', click: () => this.loadExample() },
          { type: 'separator' },
          {
            label: this.isDirty ? 'Guardar (cambios sin guardar)' : 'Guardar',
            shortcut: `${shortcutKey} + S`,
            alert: this.isDirty,
            click: () => this.runFileAction('save'),
          },
          { label: 'Guardar como…', shortcut: `${shortcutKey} + Mayús + S`, click: () => this.runFileAction('saveAs') },
          { type: 'separator' },
          {
            label: 'Cerrar fichero',
            shortcut: this.desktop ? `${shortcutKey} + Mayús + W` : undefined,
            click: () => this.runFileAction('closeFile'),
          },
        ],
      },
      {
        label: 'Editar',
        submenu: [
          { label: 'Añadir propiedad', click: () => this.generator?.addRootField() },
          { label: 'Añadir definición', click: () => this.generator?.addDefinition() },
          { type: 'separator' },
          { label: 'Importar desde TypeScript…', click: () => this.generator?.importTypeScript() },
        ],
      },
      {
        label: 'Ver',
        submenu: [
          ...this.schemaViewItems.map(
            ([view, label]): ShowcaseMenuItem => ({
              label,
              type: 'radio',
              checked: schemaView === view,
              click: () => this.generator?.showSchema(view),
            }),
          ),
          { type: 'separator' },
          {
            label: 'Mostrar lo oculto en el formulario',
            type: 'checkbox',
            checked: this.showHidden,
            click: () => (this.showHidden = !this.showHidden),
          },
          { type: 'separator' },
          { label: 'Pendientes (to-do)…', click: () => this.showTodos() },
        ],
      },
      {
        label: 'Ayuda',
        submenu: [
          { label: 'Cómo se usa', click: () => (this.openDialog = 'usage') },
          { label: 'Eventos', click: () => (this.openDialog = 'events') },
          { type: 'separator' },
          { label: 'Ayuda', click: () => (this.openDialog = 'help') },
        ],
      },
    ];
  }

  @HostListener('document:keydown.escape')
  closeDialog(): void {
    this.openDialog = null;
    this.openMenu = null;
  }

  @HostListener('document:click')
  closeMenus(): void {
    this.openMenu = null;
  }

  toggleMenu(label: string): void {
    this.openMenu = this.openMenu === label ? null : label;
    this.fileFilter = '';
  }

  /** Con un menú abierto, pasar el ratón por otro lo abre, como en una barra de menús normal. */
  hoverMenu(label: string): void {
    if (this.openMenu) {
      this.openMenu = label;
    }
  }

  runMenuItem(item: ShowcaseMenuItem): void {
    this.openMenu = null;
    item.click?.();
  }

  /**
   * trackBy de la barra de menús: `menus` crea objetos nuevos en cada revisión y, sin esto, los botones
   * se volverían a crear y se perdería el clic.
   */
  trackMenu(_index: number, menu: ShowcaseMenu): string {
    return menu.label;
  }

  trackMenuItem(index: number, item: ShowcaseMenuItem): string {
    return `${index}:${item.label ?? item.type}`;
  }

  /** Atajos de la barra de menús, también en la aplicación de escritorio (su menú nativo ya no tiene Archivo). */
  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 's' || key === 'o') {
      event.preventDefault();
      this.runFileAction(key === 'o' ? 'open' : event.shiftKey ? 'saveAs' : 'save');
    } else if (this.desktop && key === 'n' && !event.shiftKey) {
      // En el navegador, Ctrl + N abre otra ventana y no se puede usar.
      event.preventDefault();
      this.runFileAction('new');
    } else if (this.desktop && key === 'w' && event.shiftKey) {
      event.preventDefault();
      this.runFileAction('closeFile');
    }
  }

  /** Avisa al cerrar o recargar la pestaña si se van a perder cambios, porque no se han podido recordar. */
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.desktop && !this.isRemembered && this.files.some(hasUnsavedChanges)) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  /** Hace lo que se ha elegido en el menú Archivo. */
  async runFileAction(action: FileAction): Promise<void> {
    this.openMenu = null;
    await this.runFileTask(async () => {
      switch (action) {
        case 'new':
          this.addFile(NEW_FILE_NAME, EMPTY_DOCUMENT);
          break;
        case 'open':
          await this.openFiles();
          break;
        case 'save':
          await this.save();
          break;
        case 'saveAs':
          await this.saveAs();
          break;
        case 'closeFile':
          await this.closeFile(this.file);
          break;
        case 'saveAndClose':
          if (await this.save()) {
            this.desktop?.closeWindow();
          }
          break;
      }
    });
  }

  /** Cierra un fichero desde el selector, que sigue abierto para poder cerrar otros. */
  async closeListedFile(file: SchemaFile): Promise<void> {
    await this.runFileTask(() => this.closeFile(file));
  }

  /** Lee los ficheros elegidos en el navegador. */
  async onFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const selectedFiles = Array.from(input.files ?? []);
    // Para poder elegir otra vez el mismo fichero.
    input.value = '';
    const readFiles = await Promise.all(
      selectedFiles.map(async (selectedFile) => ({
        name: selectedFile.name,
        path: null,
        text: await selectedFile.text(),
        todoText: readStoredTodos(selectedFile.name),
      })),
    );
    this.loadFiles(readFiles);
  }

  /** Abre el pedido de ejemplo, como un fichero nuevo. */
  loadExample(): void {
    if (!this.isBusy) {
      this.addFile(EXAMPLE_FILE_NAME, EXAMPLE_DOCUMENT);
    }
  }

  onFileFilter(event: Event): void {
    this.fileFilter = (event.target as HTMLInputElement).value;
  }

  /** Con Enter se abre el primero de los que se ven, si se ha escrito algo. */
  selectFirstFile(): void {
    const [firstFile] = this.filteredFiles;
    if (firstFile && this.fileFilter.trim()) {
      this.selectFile(firstFile.id);
    }
  }

  /** Pasa a editar otro de los ficheros abiertos. */
  selectFile(fileId: number): void {
    const file = this.files.find((candidate) => candidate.id === fileId);
    if (file && !this.isBusy) {
      this.openMenu = null;
      this.activate(file);
    }
  }

  /** Pasa al fichero en el que está una definición, y la selecciona. */
  openDefinition({ file: fileName, definition }: JsgDefinitionLocation): void {
    const file = this.files.find((candidate) => candidate.name === fileName && candidate !== this.file);
    if (file && !this.isBusy) {
      this.activate(file);
      // El generador tiene que cargar el fichero antes de buscar en él.
      this.changeDetector.detectChanges();
      this.generator?.selectDefinition(definition);
    }
  }

  /** Abre la lista de lo pendiente, con el fichero que se edita primero. */
  showTodos(): void {
    const files = [this.file, ...this.files.filter((file) => file !== this.file)];
    this.fileTodos = files.map((file) => ({ file, todos: listTodos(file.document) })).filter(({ todos }) => todos.length > 0);
    this.openDialog = 'todos';
  }

  /** Pasa al campo que tiene algo pendiente, aunque esté en otro fichero. */
  openTodo(file: SchemaFile, todo: JsgTodo): void {
    if (this.isBusy) {
      return;
    }
    this.closeDialog();
    if (file !== this.file) {
      this.activate(file);
      // El generador tiene que cargar el fichero antes de seleccionar el campo.
      this.changeDetector.detectChanges();
    }
    this.generator?.selectField(todo.fieldId);
  }

  /** Guarda en el fichero abierto un cambio que ha hecho el usuario en el generador. */
  onDocumentChange(output: string, changes: Partial<JsgDocument>): void {
    this.file.document = { ...this.file.document, ...changes };
    if (changes.definitions) {
      this.renameInLinkedFiles();
    }
    this.remember();
    this.log(output, Object.values(changes)[0]);
  }

  log(output: string, payload: unknown): void {
    const event: GeneratorEvent = { id: ++this.lastEventId, output, payload: JSON.stringify(payload) };
    this.events = [event, ...this.events].slice(0, MAX_EVENTS);
  }

  closeRenameNotice(): void {
    this.renamedFiles = [];
  }

  trackEvent(_index: number, event: GeneratorEvent): number {
    return event.id;
  }

  trackFile(_index: number, file: SchemaFile): number {
    return file.id;
  }

  hasUnsavedChanges(file: SchemaFile): boolean {
    return hasUnsavedChanges(file);
  }

  /** Hace una operación con ficheros, si no hay otra en marcha, y enseña el error si falla. */
  private async runFileTask(task: () => Promise<void>): Promise<void> {
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    this.fileError = null;
    try {
      await task();
    } catch (error) {
      this.fileError = error instanceof Error ? error.message : String(error);
    } finally {
      this.isBusy = false;
    }
  }

  private async openFiles(): Promise<void> {
    if (this.desktop) {
      this.loadFiles(await this.desktop.openFiles());
    } else {
      this.fileInput?.nativeElement.click();
    }
  }

  /** Abre varios esquemas. Los que no se pueden abrir se explican, y los demás se abren igual. */
  private loadFiles(openedFiles: FileContent[]): void {
    const problems: string[] = [];
    for (const openedFile of openedFiles) {
      try {
        this.loadFile(openedFile);
      } catch (error) {
        problems.push(`${openedFile.name}: ${error instanceof Error ? error.message : error}`);
      }
    }
    this.fileError = problems.length > 0 ? problems.join(' ') : null;
  }

  /** Abre un esquema. Si ya estaba abierto, se actualiza con lo que hay ahora en el fichero. */
  private loadFile({ name, path, text, todoText }: FileContent): void {
    if (isTodoFile(name)) {
      throw new Error('Son los pendientes de un esquema. Abre el esquema y se cargan con él.');
    }
    const original = readJsonText(text);
    const parsedSchema = parseJsonSchema(original);
    const parsedDocument = todoText ? this.addTodos(parsedSchema, todoText) : parsedSchema;
    // Si una nota ha pasado a la raíz porque su sitio ya no existe, también quedan cambios sin guardar.
    const savedTodos = hasSameTodos(parsedDocument, todoText) ? writeTodoText(parsedDocument) : '';
    const document = moveLabelsToTitles(parsedDocument);
    // Si había etiquetas, el fichero se abre con cambios sin guardar.
    const savedState = describeState(parsedDocument);
    // En el navegador no se sabe la carpeta: el mismo nombre es el mismo fichero.
    const openFile = this.files.find((file) => (path === null ? file.name === name : file.path === path));
    if (!openFile) {
      this.addFile(name, document, { path, original, indent: detectIndent(text), savedState, savedTodos });
      return;
    }
    const mustReplace =
      !hasUnsavedChanges(openFile) ||
      window.confirm(`«${name}» ya está abierto y tiene cambios sin guardar. ¿Quieres descartarlos y volver a cargarlo?`);
    if (mustReplace) {
      Object.assign(openFile, { document, original, indent: detectIndent(text), savedState, savedTodos });
    }
    this.activate(openFile);
  }

  /** Si no se pueden leer, el esquema no se abre: al guardarlo se perderían. */
  private addTodos(document: JsgDocument, todoText: string): JsgDocument {
    try {
      return applyTodos(document, readJsonText(todoText));
    } catch (error) {
      throw new Error(`El fichero de pendientes (.todo.json) no se puede leer. ${error instanceof Error ? error.message : error}`);
    }
  }

  /** Quita un fichero de los abiertos y de los que se recuerdan. En el ordenador no se borra nada. */
  private async closeFile(closedFile: SchemaFile): Promise<void> {
    const editedFile = this.file;
    if (closedFile !== editedFile && hasUnsavedChanges(closedFile)) {
      // Se enseña mientras se pregunta, para ver qué se va a perder.
      this.activate(closedFile);
      this.changeDetector.detectChanges();
    }
    if (hasUnsavedChanges(closedFile) && !(await this.confirmLoss())) {
      this.activate(editedFile);
      return;
    }
    const position = this.files.indexOf(closedFile);
    this.files = this.files.filter((file) => file !== closedFile);
    if (this.files.length === 0) {
      this.addFile(NEW_FILE_NAME, EMPTY_DOCUMENT);
    } else {
      this.activate(closedFile === editedFile ? this.files[Math.min(position, this.files.length - 1)] : editedFile);
    }
  }

  /** Guarda en el fichero abierto o, si aún no hay, pregunta dónde. Devuelve si se ha guardado. */
  private async save(): Promise<boolean> {
    const isOnlyTodos = hasUnsavedTodos(this.file) && !hasUnsavedSchema(this.file) && this.file.original !== null;
    const todoText = writeTodoText(this.file.document);
    if (isOnlyTodos && !this.desktop) {
      storeTodos(this.file.name, todoText);
      this.markTodosAsSaved(todoText);
      return true;
    }
    if (!this.desktop || this.file.path === null) {
      return this.saveAs();
    }
    if (isOnlyTodos) {
      await this.desktop.saveFile(this.file.path, null, todoText);
      this.markTodosAsSaved(todoText);
      return true;
    }
    if (!this.confirmOmissions()) {
      return false;
    }
    const [text, state] = [this.writeText(), describeState(this.file.document)];
    const savedFile = await this.desktop.saveFile(this.file.path, text, hasUnsavedTodos(this.file) ? todoText : null);
    this.markAsSaved(savedFile.name, savedFile.path, text, state, todoText);
    return true;
  }

  private async saveAs(): Promise<boolean> {
    if (!this.confirmOmissions()) {
      return false;
    }
    const [text, state, todoText] = [this.writeText(), describeState(this.file.document), writeTodoText(this.file.document)];
    if (!this.desktop) {
      storeTodos(this.file.name, todoText);
      downloadText(text, this.file.name);
      this.markAsSaved(this.file.name, null, text, state, todoText);
      return true;
    }
    const savedFile = await this.desktop.saveFileAs(this.file.path ?? this.file.name, text, todoText);
    if (savedFile) {
      this.markAsSaved(savedFile.name, savedFile.path, text, state, todoText);
    }
    return savedFile !== null;
  }

  /** Antes de cerrar un fichero: guarda, descarta o cancela. Devuelve si se puede seguir. */
  private async confirmLoss(): Promise<boolean> {
    if (!this.isDirty) {
      return true;
    }
    if (!this.desktop) {
      return window.confirm(`«${this.file.name}» tiene cambios sin guardar. ¿Quieres descartarlos?`);
    }
    const choice = await this.desktop.askUnsaved(this.file.name);
    return choice === 'save' ? this.save() : choice === 'discard';
  }

  /** Avisa de lo que hay en el editor y no saldría en el fichero. Devuelve si se guarda igualmente. */
  private confirmOmissions(): boolean {
    const { fields, rules, definitions } = this.file.document;
    const omissions = findOmissions(fields, rules, definitions);
    return (
      omissions.length === 0 ||
      window.confirm(`Hay cosas que no se guardarán en el fichero:\n\n${omissions.join('\n')}\n\n¿Guardar igualmente?`)
    );
  }

  /** Añade un fichero a los abiertos y pasa a editarlo. Uno que no viene del ordenador recibe un nombre libre. */
  private addFile(name: string, document: JsgDocument, source: Partial<SchemaFile> = {}): void {
    const file: SchemaFile = {
      id: Math.max(0, ...this.files.map((otherFile) => otherFile.id)) + 1,
      name: source.original === undefined ? findFreeName(name, this.files) : name,
      path: null,
      original: null,
      indent: '  ',
      savedState: describeState(document),
      // Copias: si dos ficheros compartieran el mismo array, el generador no se enteraría del cambio.
      document: { ...document, fields: [...document.fields], rules: [...document.rules], definitions: [...document.definitions] },
      ...source,
    };
    this.files = [...this.files, file];
    this.activate(file);
  }

  private openWorkspace({ files, activeId }: Workspace): void {
    this.files = files.map((file) => ({ ...file, document: moveLabelsToTitles(file.document) }));
    this.activate(this.files.find((file) => file.id === activeId) ?? this.files[0]);
  }

  private activate(file: SchemaFile): void {
    this.file = file;
    this.linkFiles();
    this.remember();
  }

  /** Relaciona el fichero que se edita con los demás: qué definiciones puede usar, y quién usa las suyas. */
  private linkFiles(): void {
    const linkedFiles = listLinkedFiles(this.files, this.file);
    this.linkedDocuments = new Map(linkedFiles.map((linkedFile) => [linkedFile, linkedFile.document]));
    this.oldDefinitionNames = new Map(this.file.document.definitions.map(({ id, name }) => [id, name]));
    this.currentDefinitionNames = new Map(this.oldDefinitionNames);
    this.definitionFiles = listDefinitionFiles(this.files, this.file.id);
    this.definitionUses = listDefinitionUses(this.files, this.file);
  }

  /** Pone en los demás ficheros el nombre nuevo de las definiciones de este que han cambiado de nombre. */
  private renameInLinkedFiles(): void {
    const newNames = findNewNames(this.file.document.definitions, this.oldDefinitionNames, this.currentDefinitionNames);
    let hasChanges = false;
    for (const [linkedFile, oldDocument] of this.linkedDocuments) {
      const document = renameExternalReferences(oldDocument, this.file.name, newNames);
      if (document !== linkedFile.document) {
        linkedFile.document = document;
        hasChanges = true;
        this.renamedFiles = [...new Set([...this.renamedFiles, linkedFile])];
      }
    }
    if (hasChanges) {
      this.definitionUses = listDefinitionUses(this.files, this.file);
    }
  }

  private markTodosAsSaved(todoText: string): void {
    this.file.savedTodos = todoText;
    this.remember();
  }

  /** `state` y `savedTodos` son lo que había al empezar a guardar: lo editado mientras tanto sigue sin guardar. */
  private markAsSaved(name: string, path: string | null, text: string, state: string, savedTodos: string): void {
    const hasNewName = name !== this.file.name;
    Object.assign(this.file, { name, path, original: JSON.parse(text), savedState: state, savedTodos });
    if (hasNewName) {
      this.linkFiles();
    }
    this.remember();
  }

  private writeText(): string {
    return writeSchemaText(this.file.document, this.file);
  }

  /** Recuerda los ficheros abiertos y avisa a la aplicación de escritorio de cómo está el actual. */
  private remember(): void {
    this.isRemembered = storeWorkspace({ files: this.files, activeId: this.file.id });
    const canLoseChanges = !this.isRemembered && this.isDirty;
    this.desktop?.setDocumentState(this.file.name, this.file.path, this.isDirty, canLoseChanges);
  }
}
