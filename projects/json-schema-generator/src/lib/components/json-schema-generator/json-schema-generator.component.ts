import { Component, ElementRef, EventEmitter, HostBinding, HostListener, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild } from '@angular/core';
import { Subscription } from 'rxjs';

import { JsgDefinitionFile, JsgDefinitionLocation, JsgDefinitionUse } from '../../models/definition-file.model';
import { JsgField } from '../../models/field.model';
import { JsgRule } from '../../models/rule.model';
import { SchemaView, SchemaViewOption } from '../../models/schema-view.model';
import { JsgKeywords, JsgSchema } from '../../models/schema.model';
import { JsgUiProperty, JsgUiValues } from '../../models/ui-property.model';
import { SchemaStoreService } from '../../services/schema-store.service';
import { FieldMapComponent } from '../field-map/field-map.component';
import { TypescriptImportComponent } from '../typescript-import/typescript-import.component';

/** Ancho inicial y mínimo del panel derecho, y mínimo del mapa, en px: los mismos que en json-map. */
const PANEL_WIDTH = 380;
const PANEL_MIN_WIDTH = 280;
const MAP_MIN_WIDTH = 240;

/** Generador completo: mapa de propiedades, con el esquema debajo, y a la derecha el detalle y las reglas. */
@Component({
  selector: 'jsg-json-schema-generator',
  templateUrl: './json-schema-generator.component.html',
  styleUrls: ['./json-schema-generator.component.scss'],
  providers: [SchemaStoreService],
})
export class JsonSchemaGeneratorComponent implements OnChanges, OnDestroy {
  // 1. Inputs
  /** Propiedades que se editan. Con `[(fields)]`, la aplicación recibe cada cambio. */
  @Input() fields: JsgField[] | null = [];
  /** Reglas condicionales entre las propiedades de la raíz. Las de cada objeto van en su propiedad. */
  @Input() rules: JsgRule[] | null = [];
  /** Definiciones reutilizables (`$defs`), que las propiedades usan con el tipo `ref`. */
  @Input() definitions: JsgField[] | null = [];
  /** Otros ficheros cuyas definiciones se pueden elegir en una referencia. */
  @Input() definitionFiles: JsgDefinitionFile[] | null = [];
  /** Quién usa las definiciones de este esquema en otros ficheros: se enseña, y no deja borrarlas. */
  @Input() definitionUses: JsgDefinitionUse[] | null = [];
  /** Valores de `x-ui` de la raíz del esquema. Los de cada campo van en su propiedad. */
  @Input() ui: JsgUiValues | null = {};
  /** Palabras clave de la raíz que el generador no edita, como `$id`. Salen tal cual en el esquema. */
  @Input() rootKeywords: JsgKeywords | null = {};
  /** Lo que falta por hacer en el esquema en general. Lo de cada campo va en su propiedad. No sale en el esquema. */
  @Input() todo: string | null = '';
  /** Propiedades personalizadas que se pueden configurar en el `x-ui` de la raíz y de cada campo. Las decide la aplicación. */
  @Input() uiProperties: JsgUiProperty[] | null = [];
  /** El mapa enseña lo oculto en el formulario (`marksHidden`). Con false lo quita del mapa, pero sigue en el esquema. */
  @Input() showHidden = true;
  /** Cuánto ocupa el JSON Schema sobre el mapa. Con `[(schemaView)]`, la aplicación puede recordarlo. */
  @Input() schemaView: SchemaView = 'hidden';
  /** Colores del modo oscuro. La aplicación tiene que cargar además un tema oscuro de PrimeNG. */
  @HostBinding('class.jsg-dark') @Input() darkMode = false;

  // 2. Outputs
  /** Propiedades actualizadas, en cada cambio del usuario. */
  @Output() readonly fieldsChange = new EventEmitter<JsgField[]>();
  /** Reglas de la raíz actualizadas, cuando el usuario las cambia o elimina una propiedad que usan. */
  @Output() readonly rulesChange = new EventEmitter<JsgRule[]>();
  /** Definiciones actualizadas, cuando el usuario cambia una. */
  @Output() readonly definitionsChange = new EventEmitter<JsgField[]>();
  /** El usuario quiere editar una definición de otro de los ficheros. La aplicación decide cómo abrirlo. */
  @Output() readonly definitionOpen = new EventEmitter<JsgDefinitionLocation>();
  /** `x-ui` de la raíz actualizado, cuando el usuario lo cambia. */
  @Output() readonly uiChange = new EventEmitter<JsgUiValues>();
  /** Palabras clave de la raíz, cuando el usuario cambia qué otras propiedades se admiten en ella. */
  @Output() readonly rootKeywordsChange = new EventEmitter<JsgKeywords>();
  /** Lo que falta por hacer en el esquema en general, cuando el usuario lo cambia. */
  @Output() readonly todoChange = new EventEmitter<string>();
  /** JSON Schema 2020-12 actualizado, en cada cambio del usuario. */
  @Output() readonly schemaChange = new EventEmitter<JsgSchema>();
  /** Cuánto ocupa el JSON Schema, cuando cambia. */
  @Output() readonly schemaViewChange = new EventEmitter<SchemaView>();
  /** El usuario ha pulsado una clave del JSON Schema, que selecciona su campo en el mapa. */
  @Output() readonly schemaKeySelect = new EventEmitter<void>();

  // 3. Variables públicas
  /** Ancho del panel derecho, en px. */
  panelWidth = PANEL_WIDTH;
  /** Se está arrastrando el borde del panel. */
  resizing = false;
  readonly schemaViewOptions: SchemaViewOption[] = [
    { view: 'full', title: 'El JSON Schema ocupa todo el alto', iconFill: 10 },
    { view: 'half', title: 'Mitad para el mapa y mitad para el JSON Schema', iconFill: 5 },
    { view: 'hidden', title: 'Ocultar el JSON Schema', iconFill: 2 },
  ];
  @ViewChild(FieldMapComponent) fieldMap?: FieldMapComponent;
  @ViewChild(TypescriptImportComponent) typeImport?: TypescriptImportComponent;
  @ViewChild('panel') panel?: ElementRef<HTMLElement>;
  @ViewChild('ruleList', { read: ElementRef }) ruleList?: ElementRef<HTMLElement>;

  // 4. Variables privadas
  /** Tamaño con el que se vuelve a abrir el JSON Schema. */
  private lastOpenView: SchemaView = 'half';
  private readonly subscriptions = new Subscription();

  constructor(
    private readonly schemaStore: SchemaStoreService,
    private readonly host: ElementRef<HTMLElement>,
  ) {
    this.subscriptions.add(this.schemaStore.editedFields$.subscribe((fields) => this.fieldsChange.emit(fields)));
    this.subscriptions.add(this.schemaStore.editedRules$.subscribe((rules) => this.rulesChange.emit(rules)));
    this.subscriptions.add(
      this.schemaStore.editedDefinitions$.subscribe((definitions) => this.definitionsChange.emit(definitions)),
    );
    this.subscriptions.add(this.schemaStore.editedUi$.subscribe((ui) => this.uiChange.emit(ui)));
    this.subscriptions.add(
      this.schemaStore.editedRootKeywords$.subscribe((rootKeywords) => this.rootKeywordsChange.emit(rootKeywords)),
    );
    this.subscriptions.add(this.schemaStore.editedTodo$.subscribe((todo) => this.todoChange.emit(todo)));
    this.subscriptions.add(this.schemaStore.editedSchema$.subscribe((schema) => this.schemaChange.emit(schema)));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['fields']) {
      this.schemaStore.loadFields(this.fields ?? []);
    }
    if (changes['definitions']) {
      this.schemaStore.loadDefinitions(this.definitions ?? []);
    }
    if (changes['definitionFiles']) {
      this.schemaStore.loadDefinitionFiles(this.definitionFiles ?? []);
    }
    if (changes['definitionUses']) {
      this.schemaStore.loadExternalUses(this.definitionUses ?? []);
    }
    if (changes['rules']) {
      this.schemaStore.loadRules(this.rules ?? []);
    }
    if (changes['ui']) {
      this.schemaStore.loadUi(this.ui ?? {});
    }
    if (changes['rootKeywords']) {
      this.schemaStore.loadRootKeywords(this.rootKeywords ?? {});
    }
    if (changes['todo']) {
      this.schemaStore.loadTodo(this.todo ?? '');
    }
    if (changes['uiProperties']) {
      this.schemaStore.loadUiProperties(this.uiProperties ?? []);
    }
    if (changes['showHidden']) {
      this.schemaStore.setShowHidden(this.showHidden);
    }
    if (changes['schemaView'] && this.schemaView !== 'hidden') {
      this.lastOpenView = this.schemaView;
    }
  }

  /** Añade una propiedad en la raíz. */
  addRootField(): void {
    this.schemaStore.addField(null);
  }

  /** Añade una definición reutilizable. */
  addDefinition(): void {
    this.schemaStore.addDefinition();
  }

  /** Abre el cuadro para pegar una clase de TypeScript. Con `fieldId`, para completar ese objeto. */
  importTypeScript(fieldId: string | null = null): void {
    this.typeImport?.open(fieldId);
  }

  /** Baja el panel hasta las reglas, cuando ya se han dibujado las del objeto que se acaba de seleccionar. */
  showRules(): void {
    setTimeout(() => this.ruleList?.nativeElement.scrollIntoView({ block: 'start' }));
  }

  /** Selecciona una definición por su nombre, para que la aplicación pueda llevar a ella. */
  selectDefinition(name: string): void {
    this.schemaStore.selectDefinition(name);
  }

  /** Selecciona un campo por su `id` (null = raíz) y enseña su formulario desde arriba. */
  selectField(fieldId: string | null): void {
    this.schemaStore.selectField(fieldId);
    this.scrollPanelToTop();
  }

  onSchemaKeySelect(): void {
    this.scrollPanelToTop();
    this.schemaKeySelect.emit();
  }

  showSchema(view: SchemaView): void {
    this.schemaView = view;
    if (view !== 'hidden') {
      this.lastOpenView = view;
    }
    this.fieldMap?.revealSelection();
    this.schemaViewChange.emit(view);
  }

  /** Oculta el JSON Schema, o lo abre con el último tamaño que tuvo. */
  toggleSchema(): void {
    this.showSchema(this.schemaView === 'hidden' ? this.lastOpenView : 'hidden');
  }

  onResizeStart(event: PointerEvent): void {
    // El botón derecho y Ctrl + clic (en Mac) abren el menú contextual, que se queda con el pointerup.
    if (event.button !== 0 || event.ctrlKey) {
      return;
    }
    event.preventDefault();
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    this.resizing = true;
  }

  onResizeMove(event: PointerEvent): void {
    if (!this.resizing) {
      return;
    }
    // Se soltó donde no llega el aviso, como fuera de la ventana.
    if (event.buttons === 0) {
      this.onResizeEnd();
      return;
    }
    const { left, right } = this.host.nativeElement.getBoundingClientRect();
    const maxWidth = Math.max(PANEL_MIN_WIDTH, right - left - MAP_MIN_WIDTH);
    this.panelWidth = Math.min(maxWidth, Math.max(PANEL_MIN_WIDTH, right - event.clientX));
  }

  /** También se escucha en la ventana: si el borde se quedara enganchado, el mapa y el panel no responderían. */
  @HostListener('window:pointerup')
  @HostListener('window:pointercancel')
  @HostListener('window:blur')
  onResizeEnd(): void {
    this.resizing = false;
  }

  resetPanelWidth(): void {
    this.panelWidth = PANEL_WIDTH;
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  private scrollPanelToTop(): void {
    if (this.panel) {
      this.panel.nativeElement.scrollTop = 0;
    }
  }
}
