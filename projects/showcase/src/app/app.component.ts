import { ChangeDetectorRef, Component, ElementRef, HostListener, NgZone, ViewChild } from '@angular/core';
import {
  JsgDefinitionFile,
  JsgDefinitionLocation,
  JsgDocument,
  JsgUiProperty,
  JsonSchemaGeneratorComponent,
  findOmissions,
  parseJsonSchema,
} from '@robequiron/json-schema-generator';

import { moveLabelsToTitles } from './label-to-title.utils';
import { DesktopBridge, FileAction } from './models/desktop-bridge.model';
import { GeneratorEvent } from './models/generator-event.model';
import { SchemaFile } from './models/schema-file.model';
import { ShowcaseDialog } from './models/showcase-dialog.model';
import { Workspace } from './models/workspace.model';
import { ORDER_DEFINITIONS, ORDER_FIELDS, ORDER_RULES, ORDER_UI } from './order.example';
import { detectIndent, downloadText, readJsonText, writeSchemaText } from './schema-file.utils';
import { EXAMPLE_UI_PROPERTIES } from './ui-properties.example';
import {
  describeState,
  findFreeName,
  hasUnsavedChanges,
  listDefinitionFiles,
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
  (definitionOpen)="openDefinition($event)"
  [(ui)]="ui"
  [rootKeywords]="rootKeywords"
  [uiProperties]="uiProperties"
  (schemaChange)="schema = $event"></jsg-json-schema-generator>`;
  /** Ficheros abiertos, en el orden en que se han abierto. Siempre hay alguno. */
  files: SchemaFile[] = [];
  /** El que se está editando. */
  file!: SchemaFile;
  /** Definiciones de los demás ficheros, que se pueden usar en una referencia. */
  definitionFiles: JsgDefinitionFile[] = [];
  /** Propiedades x-ui que se pueden configurar en cada campo. */
  readonly uiProperties: JsgUiProperty[] = EXAMPLE_UI_PROPERTIES;
  /** Diálogo abierto, o null. */
  openDialog: ShowcaseDialog | null = null;
  readonly dialogTitles: Record<ShowcaseDialog, string> = {
    usage: 'Cómo se usa en tu plantilla',
    events: 'Eventos que recibe tu aplicación',
    help: 'Ayuda',
  };
  /** Últimos eventos del generador, del más reciente al más antiguo. */
  events: GeneratorEvent[] = [];
  /** Los ficheros abiertos están guardados en el navegador: al cerrar no se pierde nada. */
  isRemembered = true;
  /** El menú Archivo de la página está abierto. */
  isFileMenuOpen = false;
  /** Hay una operación con ficheros en marcha: no se empieza otra, ni se cambia de fichero, hasta que acabe. */
  isBusy = false;
  /** Por qué ha fallado la última operación con un fichero, o null. */
  fileError: string | null = null;
  /** Aplicación de escritorio. En el navegador no existe, y los ficheros se suben y se descargan. */
  readonly desktop = (window as unknown as { jsonSchemaDesktop?: DesktopBridge }).jsonSchemaDesktop;

  // 4. Variables privadas
  private lastEventId = 0;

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

  /** Hay cambios que no están en el fichero. */
  get isDirty(): boolean {
    return hasUnsavedChanges(this.file);
  }

  @HostListener('document:keydown.escape')
  closeDialog(): void {
    this.openDialog = null;
    this.isFileMenuOpen = false;
  }

  @HostListener('document:click')
  closeFileMenu(): void {
    this.isFileMenuOpen = false;
  }

  /** En el navegador, los atajos del menú. En la aplicación de escritorio los pone el menú nativo. */
  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (this.desktop || !(event.ctrlKey || event.metaKey) || event.altKey) {
      return;
    }
    const key = event.key.toLowerCase();
    // Ctrl + N abre siempre otra ventana del navegador: no se puede usar.
    if (key === 's' || key === 'o') {
      event.preventDefault();
      this.runFileAction(key === 'o' ? 'open' : event.shiftKey ? 'saveAs' : 'save');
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
    this.isFileMenuOpen = false;
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    this.fileError = null;
    try {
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
          await this.closeFile();
          break;
        case 'saveAndClose':
          if (await this.save()) {
            this.desktop?.closeWindow();
          }
          break;
      }
    } catch (error) {
      this.fileError = error instanceof Error ? error.message : String(error);
    } finally {
      this.isBusy = false;
    }
  }

  /** Lee los ficheros elegidos en el navegador. */
  async onFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const selectedFiles = Array.from(input.files ?? []);
    // Para poder elegir otra vez el mismo fichero.
    input.value = '';
    const readFiles = await Promise.all(
      selectedFiles.map(async (selectedFile) => ({ name: selectedFile.name, path: null, text: await selectedFile.text() })),
    );
    this.loadFiles(readFiles);
  }

  /** Abre el pedido de ejemplo, como un fichero nuevo. */
  loadExample(): void {
    if (!this.isBusy) {
      this.addFile(EXAMPLE_FILE_NAME, EXAMPLE_DOCUMENT);
    }
  }

  /** Pasa a editar otro de los ficheros abiertos. */
  selectFile(fileId: number): void {
    const file = this.files.find((candidate) => candidate.id === fileId);
    if (file && !this.isBusy) {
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

  /** Guarda en el fichero abierto un cambio que ha hecho el usuario en el generador. */
  onDocumentChange(output: string, changes: Partial<JsgDocument>): void {
    this.file.document = { ...this.file.document, ...changes };
    this.remember();
    this.log(output, Object.values(changes)[0]);
  }

  log(output: string, payload: unknown): void {
    const event: GeneratorEvent = { id: ++this.lastEventId, output, payload: JSON.stringify(payload) };
    this.events = [event, ...this.events].slice(0, MAX_EVENTS);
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

  private async openFiles(): Promise<void> {
    if (this.desktop) {
      this.loadFiles(await this.desktop.openFiles());
    } else {
      this.fileInput?.nativeElement.click();
    }
  }

  /** Abre varios esquemas. Los que no se pueden abrir se explican, y los demás se abren igual. */
  private loadFiles(openedFiles: { name: string; path: string | null; text: string }[]): void {
    const problems: string[] = [];
    for (const { name, path, text } of openedFiles) {
      try {
        this.loadText(text, name, path);
      } catch (error) {
        problems.push(`${name}: ${error instanceof Error ? error.message : error}`);
      }
    }
    this.fileError = problems.length > 0 ? problems.join(' ') : null;
  }

  /** Abre un esquema. Si ya estaba abierto, se actualiza con lo que hay ahora en el fichero. */
  private loadText(text: string, name: string, path: string | null): void {
    const original = readJsonText(text);
    const parsedDocument = parseJsonSchema(original);
    const document = moveLabelsToTitles(parsedDocument);
    // Si había etiquetas, el fichero se abre con cambios sin guardar.
    const savedState = describeState(parsedDocument);
    // En el navegador no se sabe la carpeta: el mismo nombre es el mismo fichero.
    const openFile = this.files.find((file) => (path === null ? file.name === name : file.path === path));
    if (!openFile) {
      this.addFile(name, document, { path, original, indent: detectIndent(text), savedState });
      return;
    }
    const mustReplace =
      !hasUnsavedChanges(openFile) ||
      window.confirm(`«${name}» ya está abierto y tiene cambios sin guardar. ¿Quieres descartarlos y volver a cargarlo?`);
    if (mustReplace) {
      Object.assign(openFile, { document, original, indent: detectIndent(text), savedState });
    }
    this.activate(openFile);
  }

  /** Quita de la lista el fichero que se está editando. En el ordenador no se borra nada. */
  private async closeFile(): Promise<void> {
    if (!(await this.confirmLoss())) {
      return;
    }
    const position = this.files.indexOf(this.file);
    this.files = this.files.filter((file) => file !== this.file);
    if (this.files.length === 0) {
      this.addFile(NEW_FILE_NAME, EMPTY_DOCUMENT);
    } else {
      this.activate(this.files[Math.min(position, this.files.length - 1)]);
    }
  }

  /** Guarda en el fichero abierto o, si aún no hay, pregunta dónde. Devuelve si se ha guardado. */
  private async save(): Promise<boolean> {
    if (!this.desktop || this.file.path === null) {
      return this.saveAs();
    }
    if (!this.confirmOmissions()) {
      return false;
    }
    const [text, state] = [this.writeText(), describeState(this.file.document)];
    const savedFile = await this.desktop.saveFile(this.file.path, text);
    this.markAsSaved(savedFile.name, savedFile.path, text, state);
    return true;
  }

  private async saveAs(): Promise<boolean> {
    if (!this.confirmOmissions()) {
      return false;
    }
    const [text, state] = [this.writeText(), describeState(this.file.document)];
    if (!this.desktop) {
      downloadText(text, this.file.name);
      this.markAsSaved(this.file.name, null, text, state);
      return true;
    }
    const savedFile = await this.desktop.saveFileAs(this.file.path ?? this.file.name, text);
    if (savedFile) {
      this.markAsSaved(savedFile.name, savedFile.path, text, state);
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
    this.definitionFiles = listDefinitionFiles(this.files, file.id);
    this.remember();
  }

  /** `state` es lo que había al empezar a guardar: lo editado mientras tanto sigue sin guardar. */
  private markAsSaved(name: string, path: string | null, text: string, state: string): void {
    Object.assign(this.file, { name, path, original: JSON.parse(text), savedState: state });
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
