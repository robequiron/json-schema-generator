import { Component, OnDestroy } from '@angular/core';
import { Subscription, combineLatest } from 'rxjs';

import { IconOption } from '../../models/icon-option.model';
import { UiPropertyView, UiTarget } from '../../models/ui-property-view.model';
import { JsgUiValues } from '../../models/ui-property.model';
import { SchemaStoreService } from '../../services/schema-store.service';
import { PRIME_ICON_OPTIONS } from '../../utils/prime-icons';
import { appliesToType, isEmptyValue, setUiValue } from '../../utils/ui-property.utils';

/** Número de la siguiente lista. */
let nextListId = 0;

/** Propiedades personalizadas (`x-ui`) del campo seleccionado o, si no hay ninguno, de la raíz del esquema. Cuáles hay lo decide la aplicación. */
@Component({
  selector: 'jsg-ui-property-list',
  templateUrl: './ui-property-list.component.html',
  styleUrls: ['./ui-property-list.component.scss'],
})
export class UiPropertyListComponent implements OnDestroy {
  // 3. Variables públicas
  /** Prefijo de los id de los controles, distinto en cada generador de la página. */
  readonly idPrefix = `jsg-ui-${nextListId++}-`;
  readonly iconOptions: IconOption[] = PRIME_ICON_OPTIONS;
  views: UiPropertyView[] = [];
  /** La sección está desplegada. Se mantiene al pasar de un campo a otro. */
  isExpanded = true;

  // 4. Variables privadas
  private readonly subscription: Subscription;
  private target: UiTarget = { fieldId: null, type: 'object', values: undefined };
  /** Últimos valores guardados desde aquí. */
  private savedValues: JsgUiValues | undefined;
  /** Textos JSON tal como los escribe el usuario, válidos o no, de lo que se edita. */
  private readonly jsonTexts = new Map<string, string>();
  private readonly invalidJsonNames = new Set<string>();

  constructor(private readonly schemaStore: SchemaStoreService) {
    this.subscription = combineLatest([
      schemaStore.uiProperties$,
      schemaStore.selectedField$,
      schemaStore.ui$,
    ]).subscribe(([uiProperties, selectedField, rootUi]) => {
      const target: UiTarget = selectedField
        ? { fieldId: selectedField.id, type: selectedField.type, values: selectedField.ui }
        : { fieldId: null, type: 'object', values: rootUi };
      this.discardStaleTexts(target);
      this.target = target;
      this.views = uiProperties
        .filter((property) => appliesToType(property, target.type))
        .map((property) => ({
          key: `${target.fieldId ?? '#'}/${property.name}/${property.control}`,
          target,
          property,
          value: target.values?.[property.name] ?? null,
          suggestions:
            property.control === 'text' && property.suggestionsFrom && target.fieldId !== null
              ? // El filtro del desplegable busca en la etiqueta: con textos sueltos no encuentra nada.
                schemaStore.findUiSuggestions(target.fieldId, property).map((value) => ({ label: value, value }))
              : null,
        }));
    });
  }

  /** Sin ningún campo seleccionado se edita la raíz. */
  get isRoot(): boolean {
    return this.target.fieldId === null;
  }

  changeValue(view: UiPropertyView, value: unknown): void {
    this.saveValue(view, isEmptyValue(value) ? null : value);
  }

  /** Clases del icono elegido. Un esquema cargado puede traer ahí algo que no es un texto. */
  getIconClass(view: UiPropertyView): string {
    return typeof view.value === 'string' ? view.value : '';
  }

  /** Texto del editor JSON: lo que se está escribiendo o, si no se ha tocado, el valor guardado. */
  getJsonText(view: UiPropertyView): string {
    return this.jsonTexts.get(view.property.name) ?? (view.value === null ? '' : JSON.stringify(view.value, null, 2));
  }

  /** Mientras el texto no es un JSON válido se mantiene el último valor correcto. */
  changeJsonText(view: UiPropertyView, text: string): void {
    const { name } = view.property;
    this.jsonTexts.set(name, text);
    try {
      const value: unknown = text.trim() === '' ? null : JSON.parse(text);
      this.invalidJsonNames.delete(name);
      // Aquí [] o false son valores que el usuario ha escrito, no un control vacío.
      this.saveValue(view, value);
    } catch {
      this.invalidJsonNames.add(name);
    }
  }

  isJsonInvalid(view: UiPropertyView): boolean {
    return this.invalidJsonNames.has(view.property.name);
  }

  trackView(_index: number, view: UiPropertyView): string {
    return view.key;
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  /** Olvida lo escrito en los editores JSON si se pasa a otro campo o los valores han cambiado desde fuera. */
  private discardStaleTexts(target: UiTarget): void {
    const isSameTarget = target.fieldId === this.target.fieldId && target.type === this.target.type;
    const haveSameValues = target.values === this.target.values || target.values === this.savedValues;
    if (!isSameTarget || !haveSameValues) {
      this.jsonTexts.clear();
      this.invalidJsonNames.clear();
    }
  }

  private saveValue(view: UiPropertyView, value: unknown): void {
    if (this.target.fieldId === view.target.fieldId) {
      const values = setUiValue(this.target.values, view.property.name, value);
      this.savedValues = this.isRoot ? values ?? {} : values;
      this.schemaStore.updateUi(view.target.fieldId, this.savedValues);
    }
  }
}
