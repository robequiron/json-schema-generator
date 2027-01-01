import { Component, EventEmitter, OnDestroy, OnInit, Output } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Subscription, combineLatest } from 'rxjs';

import { JsgDefinitionFile, JsgDefinitionLocation, JsgDefinitionUse } from '../../models/definition-file.model';
import { DefinitionOption, FormatOption, ItemTypeOption, TypeOption } from '../../models/field-option.model';
import { JsgExtraProperties, JsgField, JsgFieldType, JsgItemType } from '../../models/field.model';
import { JsgKeywords, JsgSchema } from '../../models/schema.model';
import { SchemaStoreService } from '../../services/schema-store.service';
import { STANDARD_FORMATS, addMissingFormat } from '../../utils/format.utils';
import { acceptsChildren, hasOptions, hasSimilarOptions } from '../../utils/field-tree.utils';
import { ANY_JSON_TYPES, formatValue, parseCustomSchema, parseValue } from '../../utils/field-value.utils';
import { acceptsItemValues, buildObjectLimits } from '../../utils/json-schema.builder';
import { readObjectLimits } from '../../utils/json-schema.parser';
import { EXTRA_VALUES_OPTIONS, createLimitsForm, fromLimitsValue, toLimitsValue } from '../../utils/object-limits.utils';
import { getPendingType } from '../../utils/pending-type.utils';
import { buildExternalReference, findReferenceProblem, locateReference, usesReference } from '../../utils/reference.utils';
import { parseValues } from '../../utils/rule.utils';

/** Una cantidad no puede ser negativa ni tener decimales. */
const COUNT_VALIDATORS = [Validators.min(0), Validators.pattern(/^\d+$/)];

/** Valor del desplegable de definiciones que indica que la `$ref` se escribe a mano. */
const WRITTEN_REFERENCE = '$ref';

/** Número del siguiente panel de detalle. */
let nextDetailId = 0;

@Component({
  selector: 'jsg-field-detail',
  templateUrl: './field-detail.component.html',
  styleUrls: ['./field-detail.component.scss'],
})
export class FieldDetailComponent implements OnInit, OnDestroy {
  // 2. Outputs
  /** Se quiere editar una definición de otro fichero. */
  @Output() readonly definitionOpen = new EventEmitter<JsgDefinitionLocation>();
  /** El usuario quiere completar este objeto provisional (su `id`) con una clase de TypeScript. */
  @Output() readonly typeImport = new EventEmitter<string>();
  /** Se ha pasado al objeto que tiene las reglas del campo, para verlas. */
  @Output() readonly rulesOpen = new EventEmitter<void>();

  // 3. Variables públicas
  /** Prefijo de los id de los desplegables, distinto en cada generador de la página. */
  public readonly idPrefix = `jsg-${nextDetailId++}-`;
  public readonly typeOptions: TypeOption[] = [
    { label: 'string', value: 'string' },
    { label: 'number', value: 'number' },
    { label: 'integer', value: 'integer' },
    { label: 'boolean', value: 'boolean' },
    { label: 'object', value: 'object' },
    { label: 'array', value: 'array' },
    { label: 'varios tipos (oneOf)', value: 'oneOf' },
    { label: 'combinación (allOf)', value: 'allOf' },
    { label: 'referencia ($ref)', value: 'ref' },
    { label: 'otro (JSON)', value: 'custom' },
  ];
  public readonly itemTypeOptions: ItemTypeOption[] = [
    { label: 'string', value: 'string' },
    { label: 'number', value: 'number' },
    { label: 'integer', value: 'integer' },
    { label: 'boolean', value: 'boolean' },
    { label: 'object', value: 'object' },
    { label: 'varios tipos (oneOf)', value: 'oneOf' },
    { label: 'según la posición (prefixItems)', value: 'tuple' },
    { label: 'referencia ($ref)', value: 'ref' },
    { label: 'otro (JSON)', value: 'custom' },
  ];
  public readonly customPlaceholder = '{ "const": 1 }';
  public readonly booleanValues = ['true', 'false'];
  public readonly extraItemsOptions = EXTRA_VALUES_OPTIONS;
  public definitionOptions: DefinitionOption[] = [];
  public formatOptions: FormatOption[] = STANDARD_FORMATS;
  public selectedField: JsgField | null = null;
  /** Palabras clave del campo, o de la raíz si no hay ninguno, que se conservan pero no se editan aquí. */
  public otherKeywordNames = '';
  /** Lo que se edita es una de las opciones de un campo de varios tipos. */
  public isOption = false;
  /** Es una de las partes de una combinación. También es una opción. */
  public isPart = false;
  /** Es un elemento de un array en el que cada uno depende de su posición. También es una opción. */
  public isPosition = false;
  /** Lo que se edita es una definición, no un campo. */
  public isDefinition = false;
  /** Campos que usan la definición que se edita. */
  public definitionUsers: string[] = [];
  /** Los que la usan en otros ficheros. */
  public externalUses: JsgDefinitionUse[] = [];
  /** Por qué no sale la referencia, o null. */
  public referenceProblem: string | null = null;
  /** Definición de otro de los ficheros a la que lleva la referencia, o null. */
  public externalLocation: JsgDefinitionLocation | null = null;
  /** Ese fichero no tiene la definición. */
  public isExternalMissing = false;
  /** Las opciones menos usadas están a la vista. Se mantiene al pasar de un campo a otro. */
  public isMoreExpanded = false;
  /** Límites de la raíz del esquema, que se editan cuando no hay ningún campo seleccionado. */
  public readonly rootLimitsForm = createLimitsForm();
  public rootFields: JsgField[] = [];
  public readonly fieldForm = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    type: new FormControl<JsgFieldType>('string', { nonNullable: true }),
    required: new FormControl(false, { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    title: new FormControl('', { nonNullable: true }),
    /** Valor por defecto tal como se escribe. */
    defaultText: new FormControl<string | null>(''),
    /** Definición elegida, o `WRITTEN_REFERENCE`. */
    definitionId: new FormControl<string | null>(null),
    /** `$ref` escrita a mano. */
    reference: new FormControl('', { nonNullable: true }),
    /** Esquema escrito a mano, del campo o de los elementos del array. */
    customJson: new FormControl('', { nonNullable: true }),
    customItemsJson: new FormControl('', { nonNullable: true }),
    /** Ejemplos de un texto o un número. */
    exampleTexts: new FormControl<string[]>([], { nonNullable: true }),
    /** Ejemplos de un objeto o un array: una lista JSON. */
    examplesJson: new FormControl('', { nonNullable: true }),
    deprecated: new FormControl(false, { nonNullable: true }),
    readOnly: new FormControl(false, { nonNullable: true }),
    writeOnly: new FormControl(false, { nonNullable: true }),
    isIdentifier: new FormControl(false, { nonNullable: true }),
    minLength: new FormControl<number | null>(null, COUNT_VALIDATORS),
    maxLength: new FormControl<number | null>(null, COUNT_VALIDATORS),
    format: new FormControl<string | null>(null),
    pattern: new FormControl<string | null>(null),
    minimum: new FormControl<number | null>(null),
    maximum: new FormControl<number | null>(null),
    exclusiveMinimum: new FormControl<number | null>(null),
    exclusiveMaximum: new FormControl<number | null>(null),
    multipleOf: new FormControl<number | null>(null, Validators.min(Number.MIN_VALUE)),
    minItems: new FormControl<number | null>(null, COUNT_VALIDATORS),
    maxItems: new FormControl<number | null>(null, COUNT_VALIDATORS),
    extraItems: new FormControl<JsgExtraProperties | null>(null),
    uniqueItems: new FormControl(false, { nonNullable: true }),
    limits: createLimitsForm(),
    itemType: new FormControl<JsgItemType>('string', { nonNullable: true }),
    enumValues: new FormControl<string[]>([], { nonNullable: true }),
    /** Valores preconfigurados de los elementos de un array. */
    itemValues: new FormControl<string[]>([], { nonNullable: true }),
    acceptsNewItems: new FormControl(true, { nonNullable: true }),
  });

  // 4. Variables privadas
  /** El cambio de la raíz que llega del almacén lo está haciendo este panel. */
  private isEditingRoot = false;
  private readonly subscriptions = new Subscription();

  constructor(private readonly schemaStore: SchemaStoreService) {}

  /** Tipo actual del formulario: decide qué restricciones se muestran. */
  get selectedType(): JsgFieldType {
    return this.fieldForm.controls.type.value;
  }

  get acceptsEnum(): boolean {
    return this.selectedType === 'string' || this.isNumeric;
  }

  get isNumeric(): boolean {
    return this.selectedType === 'number' || this.selectedType === 'integer';
  }

  /** Sus valores se escriben en JSON, porque no son un texto, un número ni un booleano. */
  get isJson(): boolean {
    return ['object', 'array', ...ANY_JSON_TYPES].includes(this.selectedType);
  }

  /** Ayuda del valor por defecto cuando se escribe en JSON. */
  get jsonPlaceholder(): string {
    return ANY_JSON_TYPES.includes(this.selectedType) ? 'En JSON: "texto", 1, { }, [ ]…' : this.selectedType === 'array' ? '[ ]' : '{ }';
  }

  /** Un valor podría encajar en dos opciones, y entonces no sería válido. */
  get hasSimilarOptions(): boolean {
    return this.selectedField !== null && hasSimilarOptions(this.selectedField);
  }

  /** Es un objeto, o un array de objetos. */
  get hasProperties(): boolean {
    return (
      this.selectedType === 'object' ||
      (this.selectedType === 'array' && this.fieldForm.controls.itemType.value === 'object')
    );
  }

  /** Los elementos de su array son de varios tipos. */
  get hasItemOptions(): boolean {
    return this.selectedType === 'array' && this.fieldForm.controls.itemType.value === 'oneOf';
  }

  /** Cada elemento de su array es de una forma, según su posición. */
  get hasPositions(): boolean {
    return this.selectedType === 'array' && this.fieldForm.controls.itemType.value === 'tuple';
  }

  /** A los elementos de su array se les pueden poner valores preconfigurados. */
  get hasItemValues(): boolean {
    return this.selectedType === 'array' && acceptsItemValues(this.fieldForm.controls.itemType.value);
  }

  /** Texto del botón que añade un hijo. */
  get addChildLabel(): string {
    return this.hasPositions
      ? 'Añadir posición'
      : this.selectedType === 'oneOf' || this.hasItemOptions
      ? 'Añadir tipo'
      : this.selectedType === 'allOf'
      ? 'Añadir parte'
      : 'Añadir hija';
  }

  /** Cómo se llama el nombre del campo, según lo que sea. */
  get nameLabel(): string {
    return this.isPosition
      ? 'Nombre de la posición (title)'
      : this.isPart
      ? 'Nombre de la parte (title)'
      : this.isOption
      ? 'Nombre de la opción (title)'
      : this.isDefinition
      ? 'Nombre de la definición'
      : 'Nombre';
  }

  /** El campo, o los elementos de su array, son una referencia. */
  get isReference(): boolean {
    return (
      this.selectedType === 'ref' ||
      (this.selectedType === 'array' && this.fieldForm.controls.itemType.value === 'ref')
    );
  }

  /** La `$ref` se escribe a mano, porque la definición está en otro sitio. */
  get isReferenceWritten(): boolean {
    return this.fieldForm.controls.definitionId.value === WRITTEN_REFERENCE;
  }

  /** Algo escrito en un límite no vale y no sale en el esquema. */
  get hasInvalidLimit(): boolean {
    const { minLength, maxLength, minItems, maxItems } = this.fieldForm.controls;
    return (
      (this.selectedType === 'string' && (minLength.invalid || maxLength.invalid)) ||
      (this.selectedType === 'array' && (minItems.invalid || maxItems.invalid))
    );
  }

  /** Por qué no vale el valor por defecto, o null si es correcto. */
  get defaultProblem(): string | null {
    const { value, problem } = parseValue(this.fieldForm.controls.defaultText.value ?? '', this.selectedType);
    if (problem) {
      return `${problem} Se mantiene el último valor correcto.`;
    }
    const allowedValues = this.acceptsEnum ? this.fieldForm.controls.enumValues.value : [];
    return value !== undefined && allowedValues.length > 0 && !allowedValues.includes(String(value))
      ? 'No está entre los valores permitidos.'
      : null;
  }

  get customProblem(): string | null {
    return describeCustomProblem(this.fieldForm.controls.customJson.value);
  }

  get customItemsProblem(): string | null {
    return describeCustomProblem(this.fieldForm.controls.customItemsJson.value);
  }

  get examplesProblem(): string | null {
    const { problem } = parseValue(this.fieldForm.controls.examplesJson.value, 'array');
    return problem && `${problem} Se mantiene el último valor correcto.`;
  }

  /** Cuántas de las opciones menos usadas tienen valor, para que se sepa aunque estén encogidas. */
  get usedMoreCount(): number {
    const field = this.selectedField;
    if (!field) {
      return 0;
    }
    const optionValues: unknown[] = [field.deprecated, field.readOnly, field.writeOnly, field.isIdentifier];
    if (this.selectedType !== 'boolean') {
      optionValues.push(field.examples?.length);
    }
    if (this.isNumeric) {
      optionValues.push(
        ...[field.exclusiveMinimum, field.exclusiveMaximum, field.multipleOf].map((limit) => limit !== undefined),
      );
    }
    return optionValues.filter(Boolean).length;
  }

  /** Otra propiedad del mismo nivel se llama igual. */
  get isNameRepeated(): boolean {
    return this.selectedField !== null && this.schemaStore.isNameRepeated(this.selectedField);
  }

  /** Clase de TypeScript que falta por pegar para completar el objeto, o null. */
  get pendingType(): string | null {
    return this.selectedField && getPendingType(this.selectedField);
  }

  /** En cuántos sitios se usa la definición, contando los demás ficheros. */
  get useCount(): number {
    return this.externalUses.reduce((total, { users }) => total + users.length, this.definitionUsers.length);
  }

  /** Cómo afectan al campo las reglas de su objeto. */
  get fieldRules(): string[] {
    return this.selectedField ? this.schemaStore.describeFieldRules(this.selectedField) : [];
  }

  get canAddChild(): boolean {
    return this.selectedField !== null && acceptsChildren(this.selectedField);
  }

  ngOnInit(): void {
    this.subscriptions.add(
      combineLatest([this.schemaStore.selectedField$, this.schemaStore.rootKeywords$]).subscribe(
        ([field, rootKeywords]) => (this.otherKeywordNames = listKeywordNames(field, rootKeywords)),
      ),
    );

    this.subscriptions.add(
      this.schemaStore.rootKeywords$.subscribe((rootKeywords) => {
        // Lo que se está escribiendo no se vuelve a cargar: se borraría lo que está a medias ("-", "5.").
        if (!this.isEditingRoot) {
          this.rootLimitsForm.reset(toLimitsValue(readObjectLimits(rootKeywords)), { emitEvent: false });
        }
      }),
    );

    this.subscriptions.add(this.schemaStore.fields$.subscribe((fields) => (this.rootFields = fields)));

    this.subscriptions.add(
      this.rootLimitsForm.valueChanges.subscribe(() => {
        this.isEditingRoot = true;
        this.schemaStore.updateRootLimits(fromLimitsValue(this.rootLimitsForm.getRawValue()));
        this.isEditingRoot = false;
      }),
    );

    this.subscriptions.add(
      combineLatest([
        this.schemaStore.selectedField$,
        this.schemaStore.definitions$,
        this.schemaStore.definitionFiles$,
        this.schemaStore.definitionUsers$,
        this.schemaStore.externalUses$,
      ]).subscribe(([field, definitions, definitionFiles, definitionUsers, externalUses]) => {
        this.isDefinition = field !== null && this.schemaStore.isDefinition(field.id);
        this.definitionUsers = (field && this.isDefinition && definitionUsers.get(field.id)) || [];
        this.externalUses = this.isDefinition ? externalUses.filter((use) => use.definition === field?.name) : [];
        this.referenceProblem = field && findReferenceProblem(field, definitions);
        this.definitionOptions = buildDefinitionOptions(
          field?.type === 'ref' ? this.schemaStore.findCombinationId(field.id) : null,
          definitions,
          definitionFiles,
        );
        this.externalLocation = field && usesReference(field) ? locateReference(field.reference, definitionFiles) : null;
        this.isExternalMissing = isMissing(this.externalLocation, definitionFiles);
      }),
    );

    this.subscriptions.add(
      this.schemaStore.selectedField$.subscribe((field) => {
        const isAnotherField = field?.id !== this.selectedField?.id;
        // Al pasar a varios tipos, o al volver a uno, el campo o los elementos de su array cambian de contenido.
        const hasNewContent = hasOtherOptions(this.selectedField, field);
        this.selectedField = field;
        this.isOption = field !== null && this.schemaStore.isOption(field.id);
        this.isPart = field !== null && this.schemaStore.isPart(field.id);
        this.isPosition = field !== null && this.schemaStore.isPosition(field.id);
        // Solo en esos casos: recargar en cada pulsación borraría lo que está a medias ("-", "5.").
        if (field && (isAnotherField || hasNewContent)) {
          this.formatOptions = addMissingFormat(field.format);
          // emitEvent false: cargar un campo no debe volver a escribir en el store.
          this.fieldForm.patchValue(this.toFormValue(field), { emitEvent: false });
        }
      }),
    );

    // Al abrir o cerrar otro fichero, la definición elegida pasa a estar en el desplegable, o deja de estar.
    this.subscriptions.add(
      this.schemaStore.definitionFiles$.subscribe(() => {
        if (this.selectedField) {
          const definitionId = this.toDefinitionValue(this.selectedField);
          const reference = this.selectedField.reference ?? '';
          this.fieldForm.patchValue({ definitionId, reference }, { emitEvent: false });
        }
      }),
    );

    this.subscriptions.add(
      this.fieldForm.valueChanges.subscribe(() => {
        this.clearValuesOfOldType();
        this.discardInvalidNumbers(this.fieldForm.controls.enumValues, this.selectedType);
        this.discardInvalidNumbers(this.fieldForm.controls.exampleTexts, this.selectedType);
        if (this.hasItemValues) {
          this.discardInvalidNumbers(this.fieldForm.controls.itemValues, this.fieldForm.controls.itemType.value as JsgFieldType);
        }
        if (this.selectedField) {
          this.schemaStore.updateField(this.selectedField.id, this.toFieldChanges());
        }
      }),
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  /** Añade una propiedad hija de la seleccionada. */
  addChild(): void {
    if (this.selectedField) {
      this.schemaStore.addField(this.selectedField.id);
    }
  }

  /** Pasa al formulario de la definición que usa el campo. */
  openDefinition(): void {
    if (this.selectedField?.definitionId) {
      this.schemaStore.selectField(this.selectedField.definitionId);
    } else if (this.externalLocation) {
      this.definitionOpen.emit(this.externalLocation);
    }
  }

  /** Pasa al objeto que tiene las reglas de este campo. */
  openRules(): void {
    if (this.selectedField) {
      this.schemaStore.selectParent(this.selectedField.id);
      this.rulesOpen.emit();
    }
  }

  removeField(): void {
    if (this.selectedField) {
      this.schemaStore.removeField(this.selectedField.id);
    }
  }

  /** Al cambiar el tipo, el valor por defecto y los ejemplos dejan de valer. */
  private clearValuesOfOldType(): void {
    if (this.selectedField && this.selectedField.type !== this.selectedType) {
      this.fieldForm.patchValue({ defaultText: '', exampleTexts: [], examplesJson: '' }, { emitEvent: false });
    }
  }

  /** En un número, quita de la lista lo que no lo es, para que se vea lo mismo que sale en el esquema. */
  private discardInvalidNumbers(listControl: FormControl<string[]>, type: JsgFieldType): void {
    if (type !== 'number' && type !== 'integer') {
      return;
    }
    const validTexts = parseValues(listControl.value, { type }).map(String);
    if (validTexts.join('\n') !== listControl.value.join('\n')) {
      listControl.setValue(validTexts, { emitEvent: false });
    }
  }

  /** Valor escrito. Si no vale, o si es el que ya había, deja el guardado. */
  private readValue(text: string, type: JsgFieldType, savedValue: unknown): unknown {
    if (this.selectedField?.type !== this.selectedType) {
      return undefined;
    }
    const { value, problem } = parseValue(text, type);
    return problem || text === formatValue(savedValue, type) ? savedValue : value;
  }

  private readCustomSchema(text: string, savedSchema: JsgSchema | boolean | undefined): JsgSchema | boolean | undefined {
    const { value, problem } = parseCustomSchema(text);
    return problem || text === formatValue(savedSchema) ? savedSchema : (value as JsgSchema | boolean | undefined);
  }

  private readExamples(): unknown[] | undefined {
    const { exampleTexts, examplesJson } = this.fieldForm.getRawValue();
    const savedExamples = this.selectedField?.examples;
    if (this.selectedType === 'boolean') {
      return this.selectedField?.type === 'boolean' ? savedExamples : undefined;
    }
    const examples = this.isJson
      ? (this.readValue(examplesJson, 'array', savedExamples) as unknown[] | undefined)
      : parseValues(exampleTexts, { type: this.selectedType });
    return examples?.length ? examples : undefined;
  }

  /** Opción del desplegable de definiciones que corresponde a la referencia del campo. */
  private toDefinitionValue({ definitionId, reference }: JsgField): string | null {
    if (reference === undefined || definitionId !== undefined) {
      return definitionId ?? null;
    }
    return this.definitionOptions.some((option) => option.reference === reference) ? reference : WRITTEN_REFERENCE;
  }

  /** Lo contrario: la referencia que se ha elegido o escrito. */
  private readReference(): Pick<JsgField, 'definitionId' | 'reference'> {
    const { definitionId: optionValue, reference: writtenReference } = this.fieldForm.getRawValue();
    if (!this.isReference || optionValue === null) {
      return { definitionId: undefined, reference: undefined };
    }
    if (this.isReferenceWritten) {
      return { definitionId: undefined, reference: writtenReference };
    }
    const reference = this.definitionOptions.find((option) => option.value === optionValue)?.reference;
    return { definitionId: reference === undefined ? optionValue : undefined, reference };
  }

  private toFormValue(field: JsgField) {
    return {
      name: field.name,
      type: field.type,
      required: field.required,
      description: field.description,
      title: field.title ?? '',
      defaultText: formatValue(field.default, field.type),
      exampleTexts: (field.examples ?? []).map((example) => formatValue(example)),
      examplesJson: formatValue(field.examples),
      definitionId: this.toDefinitionValue(field),
      reference: field.reference ?? '',
      customJson: formatValue(field.customSchema),
      customItemsJson: formatValue(field.customItems),
      deprecated: field.deprecated ?? false,
      readOnly: field.readOnly ?? false,
      writeOnly: field.writeOnly ?? false,
      isIdentifier: field.isIdentifier ?? false,
      minLength: field.minLength ?? null,
      maxLength: field.maxLength ?? null,
      pattern: field.pattern ?? null,
      format: field.format ?? null,
      minimum: field.minimum ?? null,
      maximum: field.maximum ?? null,
      exclusiveMinimum: field.exclusiveMinimum ?? null,
      exclusiveMaximum: field.exclusiveMaximum ?? null,
      multipleOf: field.multipleOf ?? null,
      minItems: field.minItems ?? null,
      maxItems: field.maxItems ?? null,
      extraItems: field.extraItems ?? null,
      uniqueItems: field.uniqueItems ?? false,
      limits: toLimitsValue(field),
      itemType: field.itemType ?? 'string',
      enumValues: (field.enumValues ?? []).map(String),
      itemValues: (field.itemValues ?? []).map(String),
      acceptsNewItems: !field.onlyItemValues,
    };
  }

  private toFieldChanges(): Partial<JsgField> {
    const formValue = this.fieldForm.getRawValue();
    return {
      name: formValue.name,
      type: formValue.type,
      required: formValue.required,
      description: formValue.description,
      title: formValue.title || undefined,
      default: this.readValue(formValue.defaultText ?? '', formValue.type, this.selectedField?.default),
      examples: this.readExamples(),
      ...this.readReference(),
      customSchema: this.readCustomSchema(formValue.customJson, this.selectedField?.customSchema),
      customItems: this.readCustomSchema(formValue.customItemsJson, this.selectedField?.customItems),
      deprecated: formValue.deprecated || undefined,
      readOnly: formValue.readOnly || undefined,
      writeOnly: formValue.writeOnly || undefined,
      isIdentifier: formValue.isIdentifier || undefined,
      minLength: formValue.minLength ?? undefined,
      maxLength: formValue.maxLength ?? undefined,
      pattern: formValue.pattern ?? undefined,
      format: formValue.format ?? undefined,
      minimum: formValue.minimum ?? undefined,
      maximum: formValue.maximum ?? undefined,
      exclusiveMinimum: formValue.exclusiveMinimum ?? undefined,
      exclusiveMaximum: formValue.exclusiveMaximum ?? undefined,
      multipleOf: formValue.multipleOf ?? undefined,
      minItems: formValue.minItems ?? undefined,
      maxItems: formValue.maxItems ?? undefined,
      extraItems: formValue.extraItems ?? undefined,
      uniqueItems: formValue.uniqueItems || undefined,
      ...fromLimitsValue(formValue.limits),
      itemType: formValue.type === 'array' ? formValue.itemType : undefined,
      enumValues:
        this.acceptsEnum && formValue.enumValues.length > 0
          ? parseValues(formValue.enumValues, { type: formValue.type })
          : undefined,
      itemValues:
        this.hasItemValues && formValue.itemValues.length > 0
          ? parseValues(formValue.itemValues, { type: formValue.itemType as JsgFieldType })
          : undefined,
      onlyItemValues: (this.hasItemValues && formValue.itemValues.length > 0 && !formValue.acceptsNewItems) || undefined,
    };
  }
}

/** Indica si un campo ha pasado a tener opciones, ha dejado de tenerlas, o han pasado de él a los elementos de su array. */
function hasOtherOptions(oldField: JsgField | null, newField: JsgField | null): boolean {
  const findOwner = (field: JsgField | null) => (field && hasOptions(field) ? field.type : null);
  return findOwner(oldField) !== findOwner(newField);
}

function describeCustomProblem(text: string): string | null {
  const { problem } = parseCustomSchema(text);
  return problem && `${problem} Se mantiene el último valor correcto.`;
}

/** Indica si la referencia lleva a una definición que no está en su fichero. */
function isMissing(location: JsgDefinitionLocation | null, definitionFiles: JsgDefinitionFile[]): boolean {
  const file = definitionFiles.find((candidate) => candidate.name === location?.file);
  return location !== null && file !== undefined && !file.definitions.includes(location.definition);
}

/**
 * Definiciones que puede usar un campo: las de este esquema, las de los otros ficheros y la opción de escribir la
 * `$ref`. `containerId` es el campo que quedaría dentro de sí mismo si es una definición y se usa: no se ofrece.
 */
function buildDefinitionOptions(
  containerId: string | null,
  definitions: JsgField[],
  definitionFiles: JsgDefinitionFile[],
): DefinitionOption[] {
  const usableDefinitions = definitions.filter((definition) => definition.id !== containerId);
  return [
    ...usableDefinitions.map((definition) => ({ label: definition.name || '(sin nombre)', value: definition.id })),
    ...definitionFiles.flatMap(({ name: file, definitions: names }) =>
      names.map((definition) => {
        const reference = buildExternalReference({ file, definition });
        return { label: `${definition} · ${file}`, value: reference, reference };
      }),
    ),
    { label: 'Escribir la dirección…', value: WRITTEN_REFERENCE },
  ];
}

/** Nombres de las palabras clave que no se editan en el panel, separados por comas. */
function listKeywordNames(field: JsgField | null, rootKeywords: JsgKeywords): string {
  // En la raíz, `type` y `properties` solo están aquí si no hay ninguna propiedad.
  const editedNames = ['$schema', 'type', 'properties', ...Object.keys(buildObjectLimits(readObjectLimits(rootKeywords)))];
  const rootNames = Object.keys(rootKeywords).filter((name) => !editedNames.includes(name));
  const ownNames = field ? Object.keys(field.otherKeywords ?? {}) : rootNames;
  const itemNames = field?.type === 'array' ? Object.keys(field.itemKeywords ?? {}).map((name) => `${name} (de sus elementos)`) : [];
  return [...ownNames, ...itemNames].join(', ');
}
