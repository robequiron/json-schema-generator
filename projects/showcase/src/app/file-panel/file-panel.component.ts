import { Component, EventEmitter, Input, Output } from '@angular/core';

import { SchemaFile } from '../models/schema-file.model';
import { containsText } from '../schema-file.utils';
import { hasUnsavedChanges } from '../workspace.utils';

/** Ficheros abiertos, a la izquierda del JSON Schema: se filtran, se pasa de uno a otro y se cierran. */
@Component({
  selector: 'app-file-panel',
  templateUrl: './file-panel.component.html',
  styleUrls: ['./file-panel.component.scss'],
})
export class FilePanelComponent {
  // 1. Inputs
  @Input() files: SchemaFile[] = [];
  /** El que se está editando. */
  @Input() activeFile!: SchemaFile;
  /** Hay una operación con ficheros en marcha: no se puede cambiar de fichero ni cerrarlo. */
  @Input() isBusy = false;
  /** El panel de abajo está abierto. Si no, solo se ve la barra. */
  @Input() isOpen = false;
  /** Se está viendo el mapa de los ficheros, en lugar del de las propiedades. */
  @Input() isMapOpen = false;

  // 2. Outputs
  @Output() readonly fileSelect = new EventEmitter<SchemaFile>();
  @Output() readonly fileClose = new EventEmitter<SchemaFile>();
  /** Se ha pulsado el título, que abre o cierra el panel de abajo. */
  @Output() readonly panelToggle = new EventEmitter<void>();
  /** Se ha pulsado el icono que enseña o quita el mapa de los ficheros. */
  @Output() readonly mapToggle = new EventEmitter<void>();

  // 3. Variables públicas
  filterText = '';

  /** Ficheros cuyo nombre contiene el texto del filtro. */
  get filteredFiles(): SchemaFile[] {
    return this.files.filter((file) => containsText(file.name, this.filterText));
  }

  onFilter(event: Event): void {
    this.filterText = (event.target as HTMLInputElement).value;
  }

  /** Con Enter se abre el primero de los que se ven, si se ha escrito algo. */
  selectFirstFile(): void {
    const [firstFile] = this.filteredFiles;
    if (firstFile && this.filterText.trim() && !this.isBusy) {
      this.selectFile(firstFile);
    }
  }

  selectFile(file: SchemaFile): void {
    this.filterText = '';
    this.fileSelect.emit(file);
  }

  hasUnsavedChanges(file: SchemaFile): boolean {
    return hasUnsavedChanges(file);
  }

  trackFile(_index: number, file: SchemaFile): number {
    return file.id;
  }
}
