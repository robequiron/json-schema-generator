import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild } from '@angular/core';
import { JmMapConfig, JmNode, JsonMapComponent } from '@robequiron/json-map';

import { SchemaFile } from '../models/schema-file.model';
import { buildFileMap, findFileNode } from './file-map.utils';

/** Colores del mapa, que cambian con el modo oscuro (`styles.scss`). */
const MAP_CONFIG: JmMapConfig = {
  theme: {
    background: 'var(--app-subtle)',
    nodeBackground: 'var(--app-surface)',
    nodeBorder: 'var(--app-faint)',
    nodeText: 'var(--app-text)',
    lineColor: 'var(--app-faint)',
    labelColor: 'var(--app-muted)',
    toggleBackground: 'var(--app-surface)',
    actionBackground: 'var(--app-surface)',
    actionBorder: 'var(--app-faint)',
    actionIcon: 'var(--app-label)',
    matchBackground: 'var(--app-selected)',
  },
};

/** Mapa de los ficheros abiertos y de cuáles usa cada uno. Se pone encima del mapa de propiedades. */
@Component({
  selector: 'app-file-map',
  templateUrl: './file-map.component.html',
  styleUrls: ['./file-map.component.scss'],
})
export class FileMapComponent implements OnChanges, OnDestroy {
  // 1. Inputs
  @Input() files: SchemaFile[] = [];
  /** El que se está editando: sale seleccionado. */
  @Input() activeFile!: SchemaFile;

  // 2. Outputs
  /** Se ha pulsado un fichero, para ver sus propiedades. */
  @Output() readonly fileSelect = new EventEmitter<SchemaFile>();
  /** Se ha pulsado el botón para volver al mapa de propiedades. */
  @Output() readonly mapClose = new EventEmitter<void>();

  // 3. Variables públicas
  @ViewChild('map', { static: true }) map!: JsonMapComponent;
  mapConfig = MAP_CONFIG;
  mapRoot: JmNode = buildFileMap([]);

  // 4. Variables privadas
  private selectionTimer?: ReturnType<typeof setTimeout>;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['files']) {
      this.mapRoot = buildFileMap(this.files);
    }
    // json-map quita la selección al recibir un mapa nuevo, así que se pone cuando ya se ha dibujado.
    clearTimeout(this.selectionTimer);
    this.selectionTimer = setTimeout(() => {
      if (changes['files']) {
        // El nodo principal, a media altura y pegado a la izquierda, para que quepan más niveles.
        this.map.centerRoot();
        this.map.translateX = 0;
      }
      this.map.selectedId = findFileNode(this.mapRoot, this.activeFile)?.id ?? null;
      // Con otro objeto, el mapa se vuelve a dibujar.
      this.mapConfig = { ...MAP_CONFIG };
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.selectionTimer);
  }

  /** El nodo principal no es un fichero, y no lleva a ninguno. */
  selectNode({ content }: JmNode): void {
    const file = this.files.find((candidate) => candidate === content);
    if (file) {
      this.fileSelect.emit(file);
    }
  }
}
