import { ChangeDetectorRef, Component } from '@angular/core';

import { JsgField } from '../../models/field.model';
import { TypeScriptApi, TypeScriptImport, TypeScriptTarget } from '../../models/typescript-import.model';
import { SchemaStoreService } from '../../services/schema-store.service';
import { TypeScriptReader, loadTypeScript } from '../../utils/typescript.reader';

/** Cuadro para pegar una clase o interfaz de TypeScript y crear sus propiedades. */
@Component({
  selector: 'jsg-typescript-import',
  templateUrl: './typescript-import.component.html',
  styleUrls: ['./typescript-import.component.scss'],
})
export class TypescriptImportComponent {
  // 3. Variables públicas
  readonly placeholder = 'export class Pedido {\n  codigo: string;\n  urgente?: boolean;\n  cliente: Cliente;\n}';
  isOpen = false;
  isLoading = false;
  /** Por qué no se puede leer TypeScript, o null. */
  loadProblem: string | null = null;
  text = '';
  /** Lector del texto pegado, o null si no hay texto. */
  reader: TypeScriptReader | null = null;
  /** Clases del texto, para elegir cuál se importa. */
  typeOptions: { label: string; value: string }[] = [];
  typeName = '';
  targets: TypeScriptTarget[] = [];
  target: TypeScriptTarget | null = null;
  /** Lo que se va a añadir, o null si no hay nada que importar. */
  preview: TypeScriptImport | null = null;
  /** Otros objetos provisionales del mismo tipo, que se completan a la vez. */
  sameTypePaths: string[] = [];

  // 4. Variables privadas
  private typeScriptApi: TypeScriptApi | null = null;
  /** Destino que ha elegido el usuario, o con el que se ha abierto el cuadro. Si no hay, se propone uno. */
  private chosenTarget: TypeScriptTarget | null = null;

  constructor(
    private readonly schemaStore: SchemaStoreService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  get pendingText(): string {
    return (this.preview?.pendingFields ?? []).map(({ path, typeName }) => `${path} (${typeName})`).join(', ');
  }

  /** Abre el cuadro vacío. Con `fieldId`, para completar ese objeto. */
  async open(fieldId: string | null = null): Promise<void> {
    this.targets = this.schemaStore.listImportTargets();
    this.chosenTarget = this.targets.find((target) => fieldId !== null && target.fieldId === fieldId) ?? null;
    this.isOpen = true;
    this.onTextChange('');
    if (this.typeScriptApi || this.isLoading) {
      return;
    }
    this.isLoading = true;
    this.loadProblem = null;
    try {
      this.typeScriptApi = await loadTypeScript();
    } catch {
      this.loadProblem = 'No se ha podido cargar el lector de TypeScript. Cierra el cuadro y vuelve a abrirlo.';
    }
    this.isLoading = false;
    // Puede que ya se haya pegado algo mientras se cargaba.
    this.onTextChange(this.text);
    this.changeDetector.markForCheck();
  }

  onTextChange(text: string): void {
    this.text = text;
    this.reader = this.typeScriptApi && text.trim() ? new TypeScriptReader(this.typeScriptApi, text) : null;
    const typeNames = this.reader?.typeNames ?? [];
    this.typeOptions = typeNames.map((name) => ({ label: name, value: name }));
    const expectedType = typeNames.find((name) => name === this.chosenTarget?.pendingType);
    this.onTypeChange(expectedType ?? typeNames[0] ?? '');
  }

  onTypeChange(typeName: string): void {
    this.typeName = typeName;
    this.target = this.chosenTarget ?? this.proposeTarget();
    this.updatePreview();
  }

  onTargetChange(target: TypeScriptTarget): void {
    this.chosenTarget = target;
    this.target = target;
    this.updatePreview();
  }

  confirm(): void {
    if (this.reader && this.target && this.preview) {
      this.isOpen = false;
      this.schemaStore.importType(this.reader, this.typeName, this.target.fieldId);
    }
  }

  listNames(fields: JsgField[]): string {
    return fields.map((field) => field.name).join(', ');
  }

  /** El objeto que está pendiente de esa clase o, si no hay, el esquema. */
  private proposeTarget(): TypeScriptTarget {
    return this.targets.find((target) => target.pendingType === this.typeName) ?? this.targets[0];
  }

  private updatePreview(): void {
    const canImport = this.reader !== null && this.target !== null && this.typeName !== '';
    this.preview = canImport ? this.schemaStore.previewType(this.reader!, this.typeName, this.target!.fieldId) : null;
    this.sameTypePaths = canImport
      ? this.schemaStore.findSameTypePending(this.typeName, this.target!.fieldId).map((pending) => pending.path)
      : [];
  }
}
