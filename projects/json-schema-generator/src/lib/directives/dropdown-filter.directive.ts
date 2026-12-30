import { Directive, Optional, Self } from '@angular/core';
import { Dropdown } from 'primeng/dropdown';
import { MultiSelect } from 'primeng/multiselect';

/** Pone un filtro en todos los desplegables de la librería, para buscar una opción escribiendo parte de su texto. */
@Directive({ selector: 'p-dropdown, p-multiSelect' })
export class DropdownFilterDirective {
  constructor(@Optional() @Self() dropdown: Dropdown | null, @Optional() @Self() multiSelect: MultiSelect | null) {
    const filterOptions = {
      filter: true,
      resetFilterOnHide: true,
      filterPlaceholder: 'Filtrar…',
      ariaFilterLabel: 'Filtrar las opciones',
      emptyFilterMessage: 'Ninguna opción contiene ese texto',
      emptyMessage: 'No hay opciones',
    };
    if (dropdown) {
      Object.assign(dropdown, filterOptions);
    }
    if (multiSelect) {
      Object.assign(multiSelect, filterOptions, { filterPlaceHolder: filterOptions.filterPlaceholder, showToggleAll: false });
    }
  }
}
