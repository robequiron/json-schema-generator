import { Component, EventEmitter, Output } from '@angular/core';
import { Observable } from 'rxjs';

import { JsgSchema } from '../../models/schema.model';
import { SchemaStoreService } from '../../services/schema-store.service';

@Component({
  selector: 'jsg-schema-preview',
  templateUrl: './schema-preview.component.html',
  styleUrls: ['./schema-preview.component.scss'],
})
export class SchemaPreviewComponent {
  // 2. Outputs
  /** Se ha pulsado una clave del esquema y su propiedad ya está seleccionada. */
  @Output() readonly fieldSelect = new EventEmitter<void>();

  // 3. Variables públicas
  public readonly schema$: Observable<JsgSchema>;
  /** Sin límite: el esquema se ve entero hasta que el usuario pliegue un bloque. */
  public readonly expandedDepth = Number.POSITIVE_INFINITY;

  constructor(private readonly schemaStore: SchemaStoreService) {
    this.schema$ = schemaStore.schema$;
  }

  /** Al pulsar una clave del esquema, el detalle pasa al formulario de su propiedad. */
  selectField(pointer: string): void {
    this.schemaStore.selectFieldAtPointer(pointer);
    this.fieldSelect.emit();
  }
}
