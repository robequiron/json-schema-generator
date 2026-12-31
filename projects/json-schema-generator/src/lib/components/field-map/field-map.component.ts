import { ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { JmLayoutNode, JmMapConfig, JmNode, JmNodeAction, JmNodeActionEvent, JmNodeMoveEvent, JsonMapComponent } from '@robequiron/json-map';
import { Observable, Subscription, combineLatest, map, of, switchMap } from 'rxjs';

import { DefinitionConversion } from '../../models/definition-conversion.model';
import { JsgDefinitionUse } from '../../models/definition-file.model';
import { JsgField } from '../../models/field.model';
import { SchemaStoreService } from '../../services/schema-store.service';
import {
  MAP_DEFINITIONS_ID,
  MAP_ROOT_ID,
  buildMapNodes,
  createDefinitionsNode,
  createMapRoot,
  describeBrokenRule,
  findMoveIndex,
  getNodeLabel,
  listHiddenIds,
  removeNodes,
} from '../../utils/field-map.utils';
import { listHiddenMarks } from '../../utils/ui-property.utils';

/** Margen que se deja alrededor de un nodo al traerlo a la vista, en px. */
const REVEAL_MARGIN = 48;

/** Nodos que no son un campo: el esquema completo y el que agrupa las definiciones. */
const FIXED_NODE_IDS: (string | null)[] = [MAP_ROOT_ID, MAP_DEFINITIONS_ID];

/**
 * Colores del mapa. Son variables para que cambien con el modo oscuro (`_theme.scss`); los del modo claro son los de
 * json-map, menos `internal`, que aquí son las propiedades a las que afecta una regla.
 */
const MAP_THEME: JmMapConfig['theme'] = {
  background: 'var(--jsg-map-background, #f8fafc)',
  nodeBackground: 'var(--jsg-surface, #ffffff)',
  nodeBorder: 'var(--jsg-map-line, #94a3b8)',
  nodeText: 'var(--jsg-text, #1e293b)',
  lineColor: 'var(--jsg-map-line, #94a3b8)',
  labelColor: 'var(--jsg-text-muted, #64748b)',
  toggleBackground: 'var(--jsg-surface, #ffffff)',
  actionBackground: 'var(--jsg-surface, #ffffff)',
  actionBorder: 'var(--jsg-map-line, #94a3b8)',
  actionIcon: 'var(--jsg-label, #475569)',
  errorBackground: 'var(--jsg-error-background, #fee2e2)',
  matchBackground: 'var(--jsg-match-background, #fef3c7)',
  internalBackground: 'var(--jsg-rule-background, #f5f3ff)',
  internalBorder: 'var(--jsg-rule-border, #8b5cf6)',
  internalText: 'var(--jsg-rule-text, #5b21b6)',
};

const ADD_ACTION: JmNodeAction = { name: 'add', icon: 'pi pi-plus', title: 'Añadir propiedad' };
const CONVERT_ACTION: JmNodeAction = { name: 'convertToDefinition', icon: 'pi pi-link', title: 'Convertir en definición' };

/** Botones de un nodo, según se pueda convertir en definición o no. */
const BASIC_ACTIONS: JmNodeAction[] = [ADD_ACTION];
const CONVERTIBLE_ACTIONS: JmNodeAction[] = [ADD_ACTION, CONVERT_ACTION];

/** Mapa de propiedades, dibujado con json-map. */
@Component({
  selector: 'jsg-field-map',
  templateUrl: './field-map.component.html',
  styleUrls: ['./field-map.component.scss'],
})
export class FieldMapComponent implements OnInit, OnDestroy {
  // 3. Variables públicas
  @ViewChild('map', { static: true }) map!: JsonMapComponent;
  /**
   * json-map vuelve a la posición inicial cuando cambia el objeto `data`. Por eso, al editar se conserva el
   * mismo nodo principal, se cambian sus hijos y se renueva `mapConfig`, que hace que se dibuje de nuevo.
   */
  mapRoot = createMapRoot();
  mapConfig: JmMapConfig = { theme: MAP_THEME };
  /** Conversión de la que se avisa. Al cerrar el aviso se conserva, para que no se quede vacío mientras desaparece. */
  conversion: DefinitionConversion | null = null;
  isConversionOpen = false;

  // 4. Variables privadas
  private readonly subscriptions = new Subscription();
  /** Campos que no están en el mapa porque están ocultos en el formulario. */
  private removedIds = new Set<string>();
  private revealTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly schemaStore: SchemaStoreService,
    private readonly host: ElementRef<HTMLElement>,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  /** json-map enseña los mismos botones en todos los nodos, así que se eligen según el que está bajo el ratón. */
  get mapActions(): JmNodeAction[] {
    const nodeId = this.map.hoveredItem?.node.id;
    return nodeId !== undefined && this.schemaStore.canConvertToDefinition(nodeId) ? CONVERTIBLE_ACTIONS : BASIC_ACTIONS;
  }

  ngOnInit(): void {
    this.subscriptions.add(this.schemaStore.loaded$.subscribe(() => (this.mapRoot = createMapRoot())));
    this.subscriptions.add(
      combineLatest([
        this.schemaStore.fields$,
        this.schemaStore.rules$,
        this.schemaStore.definitions$,
        this.schemaStore.definitionUsers$,
        this.schemaStore.externalUses$,
        this.schemaStore.uiProperties$,
        this.getKeptIds(),
      ]).subscribe(
        ([fields, rules, definitions, definitionUsers, externalUses, uiProperties, keptIds]) => {
          const hiddenMarks = listHiddenMarks(uiProperties);
          const useCounts = countUses(definitions, definitionUsers, externalUses);
          this.removedIds = new Set(
            keptIds && listHiddenIds([...fields, ...definitions], hiddenMarks).filter((hiddenId) => !keptIds.includes(hiddenId)),
          );
          const nodes = [
            ...buildMapNodes(fields, definitions, 1, rules, undefined, hiddenMarks),
            ...(definitions.length > 0 ? [createDefinitionsNode(definitions, useCounts, hiddenMarks)] : []),
          ];
          this.mapRoot.children = removeNodes(nodes, this.removedIds);
          this.mapRoot.error = describeBrokenRule(rules, fields);
          this.mapRoot.status = this.mapRoot.error ? 'error' : 'loaded';
          this.redraw();
        },
      ),
    );
    this.subscriptions.add(
      this.schemaStore.selectedId$.subscribe((selectedId) => this.showSelection(selectedId)),
    );
  }

  ngOnDestroy(): void {
    clearTimeout(this.revealTimer);
    this.subscriptions.unsubscribe();
  }

  selectNode(node: JmNode): void {
    this.schemaStore.selectField(FIXED_NODE_IDS.includes(node.id) ? null : node.id);
  }

  runAction({ action, node }: JmNodeActionEvent): void {
    if (action.name === CONVERT_ACTION.name) {
      const definitionName = this.schemaStore.findConvertedName(node.id);
      if (definitionName !== null) {
        this.conversion = { fieldId: node.id, fieldLabel: getNodeLabel(node), definitionName };
        this.isConversionOpen = true;
      }
    } else {
      this.addFrom(node);
    }
  }

  confirmConversion(): void {
    this.isConversionOpen = false;
    if (this.conversion) {
      this.schemaStore.convertToDefinition(this.conversion.fieldId);
    }
  }

  /**
   * Campos ocultos que siguen en el mapa cuando no se enseñan: el seleccionado y los que lo contienen, para no editar algo
   * que no se ve. Null si se enseñan todos.
   */
  private getKeptIds(): Observable<string[] | null> {
    const selectedPath$ = this.schemaStore.selectedId$.pipe(
      map((selectedId) => (selectedId === null ? [] : [...this.schemaStore.findAncestorIds(selectedId), selectedId])),
    );
    return this.schemaStore.showHidden$.pipe(switchMap((showHidden) => (showHidden ? of(null) : selectedPath$)));
  }

  private addFrom(node: JmNode): void {
    if (node.id === MAP_DEFINITIONS_ID) {
      this.schemaStore.addDefinition();
    } else {
      this.schemaStore.addFieldFrom(node.id === MAP_ROOT_ID ? null : node.id);
    }
  }

  /** json-map avisa al soltar una propiedad en otra posición de su nivel. */
  moveNode({ node, index }: JmNodeMoveEvent): void {
    // Las definiciones van siempre al final.
    if (node.id !== MAP_DEFINITIONS_ID) {
      const siblingIds = this.schemaStore.findSiblingIds(node.id);
      this.schemaStore.moveField(node.id, findMoveIndex(siblingIds, node.id, this.removedIds, index));
    }
  }

  /** Trae a la vista la propiedad seleccionada, por ejemplo cuando el mapa ha cambiado de alto. */
  revealSelection(): void {
    const { selectedId } = this.map;
    if (selectedId && !FIXED_NODE_IDS.includes(selectedId)) {
      this.scheduleReveal(selectedId);
    }
  }

  private showSelection(selectedId: string | null): void {
    const isFixedNodeSelected = FIXED_NODE_IDS.includes(this.map.selectedId);
    this.map.selectedId = selectedId ?? (isFixedNodeSelected ? this.map.selectedId : null);
    this.redraw();
    clearTimeout(this.revealTimer);
    if (selectedId !== null) {
      this.scheduleReveal(selectedId);
    }
  }

  /** Espera a que se dibuje: un nodo recién añadido aún no tiene posición, ni el mapa su nuevo alto. */
  private scheduleReveal(nodeId: string): void {
    clearTimeout(this.revealTimer);
    this.revealTimer = setTimeout(() => this.revealNode(nodeId));
  }

  /** Despliega las ramas que esconden el nodo y, si queda fuera de la vista, mueve el mapa lo justo. */
  private revealNode(nodeId: string): void {
    const groupIds = this.schemaStore.isInDefinitions(nodeId) ? [MAP_DEFINITIONS_ID] : [];
    for (const ancestorId of [...groupIds, ...this.schemaStore.findAncestorIds(nodeId)]) {
      const ancestor = this.findLayoutNode(ancestorId);
      if (ancestor?.collapsed) {
        this.map.onToggle(ancestor, new MouseEvent('click'));
      }
    }
    const node = this.findLayoutNode(nodeId);
    if (!node) {
      return;
    }
    const { clientWidth, clientHeight } = this.host.nativeElement;
    const { scale, translateX, translateY } = this.map;
    this.map.translateX += offsetIntoView(node.x * scale + translateX, node.width * scale, clientWidth);
    this.map.translateY += offsetIntoView(node.y * scale + translateY, node.height * scale, clientHeight);
    this.redraw();
    this.changeDetector.markForCheck();
  }

  private findLayoutNode(nodeId: string): JmLayoutNode | undefined {
    return this.map.layout?.nodes.find((layoutNode) => layoutNode.node.id === nodeId);
  }

  private redraw(): void {
    this.mapConfig = { ...this.mapConfig };
  }
}

/** En cuántos sitios se usa cada definición, por su `id`, contando los demás ficheros. */
function countUses(
  definitions: JsgField[],
  definitionUsers: Map<string, string[]>,
  externalUses: JsgDefinitionUse[],
): Map<string, number> {
  return new Map(
    definitions.map(({ id, name }) => {
      const externalUsers = externalUses.filter((use) => use.definition === name).flatMap((use) => use.users);
      return [id, (definitionUsers.get(id)?.length ?? 0) + externalUsers.length];
    }),
  );
}

/** Cuánto hay que mover un tramo para que quepa en la vista con su margen; 0 si ya se ve. */
function offsetIntoView(start: number, size: number, viewSize: number): number {
  if (start < REVEAL_MARGIN) {
    return REVEAL_MARGIN - start;
  }
  const overflow = start + size + REVEAL_MARGIN - viewSize;
  return overflow > 0 ? -Math.min(overflow, start - REVEAL_MARGIN) : 0;
}
