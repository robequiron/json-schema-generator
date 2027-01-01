import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { JsonMapComponent } from '@robequiron/json-map';

import { JsgDefinitionUse } from '../../models/definition-file.model';
import { JsonSchemaGeneratorModule } from '../../json-schema-generator.module';
import { JsgField, JsgFieldType } from '../../models/field.model';
import { JsgRule } from '../../models/rule.model';
import { JsgKeywords, JsgSchema } from '../../models/schema.model';
import { JsgUiProperty, JsgUiValues } from '../../models/ui-property.model';
import { JsonSchemaGeneratorComponent } from './json-schema-generator.component';

const LOADED_FIELDS: JsgField[] = [
  { id: 'precio', name: 'precio', type: 'number', required: false, description: '', children: [] },
  { id: 'nombre', name: 'nombre', type: 'string', required: false, description: '', children: [] },
];

describe('JsonSchemaGeneratorComponent', () => {
  let fixture: ComponentFixture<JsonSchemaGeneratorComponent>;
  let emittedFields: JsgField[][];
  let emittedSchemas: JsgSchema[];

  function createGenerator(): ComponentFixture<JsonSchemaGeneratorComponent> {
    return TestBed.createComponent(JsonSchemaGeneratorComponent);
  }

  function query<ElementType extends HTMLElement>(selector: string): ElementType {
    return fixture.nativeElement.querySelector(selector);
  }

  function nodeLabels(target = fixture): string[] {
    const labels: NodeListOf<SVGElement> = target.nativeElement.querySelectorAll('.jm-node__label');
    // El primero es el nodo principal
    return Array.from(labels, (label) => label.textContent ?? '').slice(1);
  }

  function click(selector: string): void {
    query(selector).click();
    fixture.detectChanges();
  }

  /** Pulsa un nodo del mapa por su texto. */
  function clickNode(text: string): void {
    const nodes: SVGElement[] = Array.from(fixture.nativeElement.querySelectorAll('.jm-node'));
    nodes
      .find((node) => node.querySelector('.jm-node__label')?.textContent === text)
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
  }

  function getMap(): JsonMapComponent {
    return fixture.debugElement.query(By.directive(JsonMapComponent)).componentInstance;
  }

  function setType(type: JsgFieldType): void {
    const typeDropdown = fixture.debugElement.query(By.css('p-dropdown[formcontrolname=type]')).componentInstance;
    typeDropdown.selectItem(new Event('click'), { label: type, value: type });
    fixture.detectChanges();
  }

  function write(controlName: string, value: string): void {
    const control = query<HTMLInputElement>(`[formcontrolname=${controlName}]`);
    control.value = value;
    control.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  /** Como hace Angular cuando la aplicación cambia [fields]. */
  function setFields(fields: JsgField[] | null): void {
    fixture.componentRef.setInput('fields', fields);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [JsonSchemaGeneratorModule, NoopAnimationsModule] });
    fixture = createGenerator();
    emittedFields = [];
    emittedSchemas = [];
    fixture.componentInstance.fieldsChange.subscribe((fields) => emittedFields.push(fields));
    fixture.componentInstance.schemaChange.subscribe((schema) => emittedSchemas.push(schema));
    fixture.detectChanges();
  });

  it('carga [fields] sin emitir cambios', () => {
    setFields(LOADED_FIELDS);
    expect(nodeLabels()).toEqual(['precio', 'nombre']);
    expect(emittedFields).toEqual([]);
    expect(emittedSchemas).toEqual([]);
  });

  it('admite null en [fields]', () => {
    setFields(LOADED_FIELDS);
    setFields(null);
    expect(nodeLabels()).toEqual([]);
  });

  it('emite las propiedades y el esquema en cada cambio, sin modificar lo cargado', () => {
    setFields(LOADED_FIELDS);
    clickNode('precio');
    write('minimum', '-5.05');
    expect(emittedFields.length).toBe(1);
    expect(emittedFields[0][0].minimum).toBe(-5.05);
    expect(emittedSchemas[0].properties?.['precio']).toEqual({ type: 'number', minimum: -5.05 });
    expect(LOADED_FIELDS[0].minimum).toBeUndefined();
  });

  it('mantiene la selección cuando la aplicación devuelve lo emitido, como con [(fields)]', () => {
    setFields(LOADED_FIELDS);
    clickNode('precio');
    write('name', 'importe');
    setFields(emittedFields[0]);
    expect(query('.jm-node--selected').textContent).toContain('importe');
  });

  it('quita la selección al cargar otras propiedades', () => {
    setFields(LOADED_FIELDS);
    clickNode('precio');
    setFields([...LOADED_FIELDS]);
    expect(query('form')).toBeNull();
  });

  it('no repite nombres al añadir propiedades', () => {
    click('.add-root');
    click('.add-root');
    expect(nodeLabels()).toEqual(['nuevoCampo', 'nuevoCampo2']);
  });

  it('añade hijas a un objeto y las elimina con él', () => {
    click('.add-root');
    setType('object');
    click('.add-child');
    expect(nodeLabels()).toEqual(['nuevoCampo', 'nuevoCampo']);
    clickNode('nuevoCampo');
    click('.remove');
    expect(nodeLabels()).toEqual([]);
    expect(query('form')).toBeNull();
  });

  it('no borra un número a medias mientras se escribe', () => {
    setFields(LOADED_FIELDS);
    clickNode('precio');
    const control = query<HTMLInputElement>('[formcontrolname=minimum]');
    const writtenValues: string[] = [];
    // Con "-" el navegador da un valor vacío; el formulario no debe volver a escribir en el campo.
    const valueProperty = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!;
    Object.defineProperty(control, 'value', {
      get: () => valueProperty.get!.call(control),
      set: (value: string) => writtenValues.push(value),
    });
    control.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(writtenValues).toEqual([]);
  });

  it('al editar, el mapa conserva la posición y el zoom', () => {
    setFields(LOADED_FIELDS);
    const map = getMap();
    map.scale = 1.5;
    map.translateX = 77;
    clickNode('precio');
    write('name', 'importe');
    expect(nodeLabels()).toEqual(['importe', 'nombre']);
    expect(map.scale).toBe(1.5);
    expect(map.translateX).toBe(77);
  });

  it('marca los nombres repetidos en el mapa y en el detalle', () => {
    setFields(LOADED_FIELDS);
    clickNode('precio');
    write('name', 'nombre');
    expect(fixture.nativeElement.querySelectorAll('.jm-node--error').length).toBe(2);
    expect(query('.error')).not.toBeNull();
  });

  it('el botón + de un nodo añade dentro de un objeto y al lado de los demás', () => {
    const child: JsgField = { ...LOADED_FIELDS[0], id: 'hija', name: 'hija' };
    setFields([{ ...LOADED_FIELDS[1], id: 'objeto', name: 'objeto', type: 'object', children: [child] }]);
    const map = getMap();
    const findNode = (nodeId: string) => map.layout!.nodes.find((layoutNode) => layoutNode.node.id === nodeId)!.node;
    map.nodeAction.emit({ action: { name: 'add' }, node: findNode('hija') });
    map.nodeAction.emit({ action: { name: 'add' }, node: findNode('objeto') });
    const [objectField] = emittedFields[emittedFields.length - 1];
    expect(objectField.children.map((childField) => childField.name)).toEqual(['hija', 'nuevoCampo', 'nuevoCampo2']);
  });

  it('despliega la rama plegada al añadir una hija', fakeAsync(() => {
    const child: JsgField = { ...LOADED_FIELDS[0], id: 'hija', name: 'hija' };
    setFields([{ ...LOADED_FIELDS[1], id: 'objeto', name: 'objeto', type: 'object', children: [child] }]);
    const map = getMap();
    map.onToggle(map.layout!.nodes.find((layoutNode) => layoutNode.node.id === 'objeto')!, new MouseEvent('click'));
    clickNode('objeto');
    click('.add-child');
    tick();
    fixture.detectChanges();
    expect(nodeLabels()).toContain('nuevoCampo');
  }));

  it('carga [rules], las edita y emite rulesChange y schemaChange, sin tocar fields', () => {
    const rule: JsgRule = {
      id: 'regla', fieldId: 'nombre', operator: 'is', values: ['Ana'], requiredIds: ['precio'], forbiddenIds: [], comment: '',
    };
    const emittedRules: JsgRule[][] = [];
    fixture.componentInstance.rulesChange.subscribe((rules) => emittedRules.push(rules));
    setFields(LOADED_FIELDS);
    fixture.componentRef.setInput('rules', [rule]);
    fixture.detectChanges();
    expect(emittedSchemas).toEqual([]);

    click('.rule .toggle');
    const commentInput = query<HTMLInputElement>('.footer input');
    commentInput.value = 'Una nota';
    commentInput.dispatchEvent(new Event('input'));
    expect(emittedRules).toEqual([[{ ...rule, comment: 'Una nota' }]]);
    expect(emittedFields).toEqual([]);
    expect(emittedSchemas.length).toBe(1);
    expect(emittedSchemas[0].allOf?.[0].$comment).toBe('Una nota');
  });

  it('al eliminar la propiedad de una condición, avisa y marca el mapa', () => {
    const rule: JsgRule = {
      id: 'regla', fieldId: 'nombre', operator: 'is', values: ['Ana'], requiredIds: ['precio'], forbiddenIds: [], comment: '',
    };
    setFields(LOADED_FIELDS);
    fixture.componentRef.setInput('rules', [rule]);
    clickNode('nombre');
    click('.remove');
    expect(query('.rule .warning--broken').title).toContain('ya no existe');
    click('.rule .toggle');
    expect(query('.problem--broken')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.jm-node--error').length).toBe(1);
    expect(emittedSchemas.length).toBe(1);
    expect(emittedSchemas[0].allOf).toBeUndefined();
  });

  describe('arrastrar en el mapa', () => {
    const findNode = (label: string) =>
      Array.from<SVGGElement>(fixture.nativeElement.querySelectorAll('.jm-node')).find(
        (node) => node.querySelector('.jm-node__label')?.textContent === label,
      ) as SVGGElement;
    const send = (target: EventTarget, type: string, clientX: number, clientY: number, buttons = 1) => {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, buttons }));
      fixture.detectChanges();
    };
    /** Pulsa un nodo y lleva el ratón al borde de abajo de otro, sin soltar. */
    const dragBelow = (label: string, otherLabel: string) => {
      const [start, end] = [label, otherLabel].map((nodeLabel) => findNode(nodeLabel).getBoundingClientRect());
      const horizontalCenter = start.left + start.width / 2;
      send(findNode(label).querySelector('rect') as SVGRectElement, 'mousedown', horizontalCenter, start.top + 5);
      send(window, 'mousemove', horizontalCenter, end.bottom - 2);
    };

    beforeEach(() => {
      setFields([
        ...LOADED_FIELDS,
        {
          ...LOADED_FIELDS[0], id: 'cliente', name: 'cliente', type: 'object',
          children: ['uno', 'dos'].map((name) => ({ ...LOADED_FIELDS[1], id: name, name })),
        },
      ]);
    });

    it('cambia el orden al soltar, y el esquema lo sigue', () => {
      dragBelow('precio', 'nombre');
      expect(query('.jm-drop-line')).not.toBeNull();
      expect(emittedFields).withContext('nada cambia hasta soltar').toEqual([]);
      send(window, 'mouseup', 0, 0, 0);
      expect(nodeLabels()).toEqual(['nombre', 'precio', 'cliente', 'uno', 'dos']);
      expect(emittedFields.length).toBe(1);
      expect(Object.keys(emittedSchemas[0].properties ?? {})).toEqual(['nombre', 'precio', 'cliente']);
      expect(query('.jm-drop-line')).toBeNull();
    });

    it('la rama y sus líneas siguen al ratón, y vuelven a su sitio con Escape', () => {
      /** Cada línea tiene que acabar en el borde izquierdo de un nodo. */
      const findLooseLines = () => {
        const nodes = Array.from<SVGGElement>(fixture.nativeElement.querySelectorAll('.jm-node')).map((node) => {
          const [, x, y] = /translate\((\S+) (\S+)\)/.exec(node.getAttribute('transform') ?? '') ?? [];
          return { x: Number(x), y: Number(y) + Number(node.querySelector('rect')?.getAttribute('height')) / 2 };
        });
        return Array.from<SVGPathElement>(fixture.nativeElement.querySelectorAll('.jm-edge__line')).filter((line) => {
          const [x, y] = (line.getAttribute('d') ?? '').split(' ').slice(-2).map(Number);
          return !nodes.some((node) => Math.abs(node.x - x) < 0.01 && Math.abs(node.y - y) < 0.01);
        });
      };
      const getPosition = (label: string) => findNode(label).getAttribute('transform');
      const [parentPosition, childPosition] = [getPosition('cliente'), getPosition('uno')];
      dragBelow('cliente', 'precio');
      expect(getPosition('cliente')).not.toBe(parentPosition);
      expect(getPosition('uno')).withContext('sus hijas van con él').not.toBe(childPosition);
      expect(findLooseLines()).toEqual([]);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect([getPosition('cliente'), getPosition('uno')]).toEqual([parentPosition, childPosition]);
      expect(findLooseLines()).toEqual([]);
    });

    it('dentro de un objeto, solo entre sus propiedades', () => {
      dragBelow('uno', 'dos');
      send(window, 'mouseup', 0, 0, 0);
      expect(emittedFields[0].map((field) => field.name)).toEqual(['precio', 'nombre', 'cliente']);
      expect(emittedFields[0][2].children.map((field) => field.name)).toEqual(['dos', 'uno']);
    });

    it('no cambia nada con Escape, si se suelta en su sitio o si el botón ya no está pulsado', () => {
      dragBelow('precio', 'cliente');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      send(window, 'mouseup', 0, 0, 0);
      dragBelow('precio', 'precio');
      send(window, 'mouseup', 0, 0, 0);
      dragBelow('precio', 'cliente');
      send(window, 'mousemove', 0, 0, 0);
      send(window, 'mouseup', 0, 0, 0);
      expect(emittedFields).toEqual([]);
    });
  });

  it('el JSON Schema se abre a la mitad o a todo el alto, y se oculta del todo', () => {
    fixture.nativeElement.style.height = '600px';
    const getHeights = () => ['.map', '.bottom', 'jsg-schema-preview'].map((selector) => query(selector).offsetHeight);
    const choose = (title: string) => click(`.schema__view[title^="${title}"]`);
    setFields(LOADED_FIELDS);
    expect(getHeights()[2]).withContext('empieza oculto').toBe(0);

    click('.schema__toggle');
    const [mapHeight, schemaHeight] = getHeights();
    expect(Math.abs(mapHeight - schemaHeight)).toBeLessThanOrEqual(1);
    choose('El JSON Schema ocupa todo');
    expect(getHeights()[1]).toBe(query('.workspace').offsetHeight);
    expect(getComputedStyle(query('.map')).visibility).toBe('hidden');
    choose('Ocultar');
    expect(getHeights()[2]).toBe(0);
    expect(getHeights()[1]).withContext('queda la barra').toBeGreaterThan(20);
    click('.schema__toggle');
    expect(getHeights()[1]).withContext('vuelve al último tamaño').toBe(query('.workspace').offsetHeight);
  });

  it('[schemaView] lo abre sin emitir, y al cambiarlo se emite y se recuerda el último tamaño', () => {
    const emittedViews: string[] = [];
    fixture.componentInstance.schemaViewChange.subscribe((view) => emittedViews.push(view));
    fixture.componentRef.setInput('schemaView', 'full');
    fixture.detectChanges();
    expect(query('.workspace').classList).toContain('workspace--full');
    expect(emittedViews).toEqual([]);
    click('.schema__toggle');
    click('.schema__toggle');
    expect(emittedViews).toEqual(['hidden', 'full']);
  });

  it('con darkMode usa los colores oscuros, y sin contenido a la izquierda del JSON Schema no deja hueco', () => {
    const getBackground = () => getComputedStyle(query('.panel')).backgroundColor;
    expect(getBackground()).toBe('rgb(255, 255, 255)');
    fixture.componentRef.setInput('darkMode', true);
    fixture.detectChanges();
    expect(getBackground()).toBe('rgb(7, 20, 38)');
    expect(query('.bottom__start').offsetWidth).toBe(0);
  });

  it('lo que pone la aplicación con jsgMap tapa el mapa, y sin nada no lo tapa', () => {
    const cover = query('.map__cover');
    expect(cover.offsetHeight).toBe(0);
    cover.append(document.createElement('div'));
    expect(cover.offsetHeight).toBe(query('.map').offsetHeight);
    expect(cover.offsetWidth).toBe(query('.map').offsetWidth);
    expect(getComputedStyle(query('jsg-field-map')).visibility).toBe('hidden');
  });

  it('al pulsar una clave del JSON Schema, el detalle pasa al formulario de su propiedad', () => {
    const child: JsgField = { ...LOADED_FIELDS[0], id: 'hija', name: 'hija', minimum: 1 };
    setFields([...LOADED_FIELDS, { ...LOADED_FIELDS[1], id: 'objeto', name: 'objeto', type: 'object', children: [child] }]);
    const clickKey = (pointer: string) => click(`[data-pointer="${pointer}"] > .jv__line .jv__key`);
    const getName = () => query<HTMLInputElement>('[formcontrolname=name]').value;
    let keySelectCount = 0;
    fixture.componentInstance.schemaKeySelect.subscribe(() => keySelectCount++);
    click('.schema__toggle');
    clickKey('#/properties/nombre');
    expect(getName()).toBe('nombre');
    expect(query('.jm-node--selected').textContent).toContain('nombre');
    query('.panel').style.overflow = 'auto';
    query('.panel').style.height = '200px';
    query('.panel').scrollTop = 100;
    expect(query('.panel').scrollTop).toBe(100);
    clickKey('#/properties/objeto/properties/hija/minimum');
    expect(getName()).toBe('hija');
    expect(query('.panel').scrollTop).withContext('el formulario queda a la vista').toBe(0);
    clickKey('#/properties');
    expect(query('form')).withContext('la raíz no tiene formulario').toBeNull();
    expect(keySelectCount).toBe(3);
    expect(emittedFields).toEqual([]);
  });

  describe('definiciones', () => {
    let emittedDefinitions: JsgField[][];
    const getLastSchema = () => emittedSchemas[emittedSchemas.length - 1];
    const choose = (controlName: string, label: string) => {
      const dropdown = fixture.debugElement.query(By.css(`p-dropdown[formcontrolname=${controlName}]`)).componentInstance;
      dropdown.selectItem(new Event('click'), dropdown.options.find((option: { label: string }) => option.label.startsWith(label)));
      fixture.detectChanges();
    };

    beforeEach(() => {
      emittedDefinitions = [];
      fixture.componentInstance.definitionsChange.subscribe((definitions) => emittedDefinitions.push(definitions));
      setFields(LOADED_FIELDS);
      click('.add-definition');
      write('name', 'dinero');
    });

    it('se crean y se editan en el mapa, sin tocar las propiedades', () => {
      setType('object');
      click('.add-child');
      expect(nodeLabels()).toEqual(['precio', 'nombre', 'Definiciones', 'dinero', 'nuevoCampo']);
      expect(getLastSchema().$defs).toEqual({ dinero: { type: 'object', properties: { nuevoCampo: { type: 'string' } } } });
      expect(emittedFields).toEqual([]);
      clickNode('dinero');
      expect(query('[formcontrolname=required]')).toBeNull();
    });

    it('un campo la usa, la sigue si cambia de nombre y no deja borrarla', () => {
      clickNode('precio');
      choose('type', 'referencia');
      expect(query('jsg-field-detail .warning').textContent).toContain('Falta elegir');
      choose('definitionId', 'dinero');
      expect(getLastSchema().properties?.['precio']).toEqual({ $ref: '#/$defs/dinero' });
      click('.open-definition');
      expect(query('jsg-field-detail').textContent).toContain('Se usa en 1 sitio');
      expect(query<HTMLButtonElement>('.remove').disabled).toBeTrue();
      write('name', 'importe');
      expect(getLastSchema().properties?.['precio']).toEqual({ $ref: '#/$defs/importe' });

      clickNode('precio');
      choose('definitionId', 'Escribir');
      write('reference', 'utils.json#/$defs/x');
      expect(getLastSchema().properties?.['precio']).toEqual({ $ref: 'utils.json#/$defs/x' });
      clickNode('importe');
      click('.remove');
      expect(nodeLabels()).toEqual(['precio', 'nombre']);
      expect(getLastSchema().$defs).toBeUndefined();
    });

    it('cuenta los sitios de otros ficheros que la usan, y no deja borrarla', () => {
      const setUses = (definitionUses: JsgDefinitionUse[] | null) => {
        fixture.componentRef.setInput('definitionUses', definitionUses);
        fixture.detectChanges();
      };
      clickNode('dinero');
      expect(query('.uses').textContent).toContain('Aún no la usa ningún campo');
      setUses([
        { file: 'pedido.json', definition: 'dinero', users: ['total', 'linea.precio'] },
        { file: 'pedido.json', definition: 'otra', users: ['color'] },
      ]);
      expect(query('.uses').textContent).toContain('Se usa en 2 sitios');
      expect(query('.uses').textContent).toContain('En pedido.json: total, linea.precio.');
      expect(query<HTMLButtonElement>('.remove').disabled).toBeTrue();
      setUses(null);
      expect(query<HTMLButtonElement>('.remove').disabled).toBeFalse();
    });

    it('se pueden elegir las de otros ficheros, y pedir que se abran', () => {
      const setFiles = (definitions: string[] | null) => {
        fixture.componentRef.setInput('definitionFiles', definitions && [{ name: 'mis utils.json', definitions }]);
        fixture.detectChanges();
      };
      const opened: unknown[] = [];
      fixture.componentInstance.definitionOpen.subscribe((location) => opened.push(location));
      setFiles(['a/b', 'color']);
      clickNode('precio');
      choose('type', 'referencia');
      choose('definitionId', 'a/b · mis utils.json');
      expect(getLastSchema().properties?.['precio']).toEqual({ $ref: 'mis%20utils.json#/$defs/a~1b' });
      click('.open-definition');
      expect(opened).toEqual([{ file: 'mis utils.json', definition: 'a/b' }]);

      setFiles(['color']);
      expect(query('jsg-field-detail .warning').textContent).toContain('no tiene ninguna definición llamada «a/b»');
      expect(query('.open-definition')).toBeNull();
      setFiles(null);
      expect(query<HTMLInputElement>('[formcontrolname=reference]').value).toBe('mis%20utils.json#/$defs/a~1b');
      write('description', 'Precio');
      expect(getLastSchema().properties?.['precio']).toEqual({ $ref: 'mis%20utils.json#/$defs/a~1b', description: 'Precio' });

      fixture.componentInstance.selectDefinition('dinero');
      fixture.detectChanges();
      expect(query<HTMLInputElement>('[formcontrolname=name]').value).toBe('dinero');
    });

    it('una propiedad se convierte en definición desde el mapa y deja en su sitio una referencia', async () => {
      const convert = (label: string) => {
        const { node } = getMap().layout!.nodes.find((layoutNode) => layoutNode.node.file === label)!;
        getMap().nodeAction.emit({ action: { name: 'convertToDefinition' }, node });
        fixture.detectChanges();
        expect(query('.p-dialog').textContent).toContain(`«${label}» pasará a Definiciones`);
      };
      const answer = async (button: string) => {
        click(`.p-dialog ${button}`);
        await fixture.whenStable();
        fixture.detectChanges();
        expect(query('.p-dialog')).toBeNull();
      };
      const before = getLastSchema().properties?.['precio'];
      const countBefore = emittedSchemas.length;
      convert('precio');
      await answer('.cancel');
      expect(emittedSchemas.length).withContext('cancelado').toBe(countBefore);
      convert('precio');
      await answer('.confirm');
      expect(emittedSchemas.length).withContext('un solo aviso').toBe(countBefore + 1);
      expect(getLastSchema().properties?.['precio']).toEqual({ $ref: '#/$defs/precio' });
      expect(getLastSchema().$defs?.['precio']).toEqual(before!);
      expect(query('jsg-field-detail').textContent).toContain('Se usa en 1 sitio');

      // Dentro de una definición, y una opción con nombre.
      clickNode('dinero');
      setType('oneOf');
      clickNode('object');
      write('name', 'Acción de menú');
      click('.add-child');
      convert('Acción de menú');
      expect(query('.p-dialog').textContent).toContain('accionDeMenu');
      await answer('.confirm');
      expect(getLastSchema().$defs).toEqual({
        dinero: { oneOf: [{ type: 'string' }, { $ref: '#/$defs/accionDeMenu', title: 'Acción de menú' }] },
        precio: before!,
        accionDeMenu: { type: 'object', properties: { nuevoCampo: { type: 'string' } }, title: 'Acción de menú' },
      });
    });

    it('el botón solo sale en los nodos que se pueden convertir', () => {
      clickNode('precio');
      setType('string');
      const [price, name] = emittedFields[emittedFields.length - 1];
      setFields([price, { ...name, type: 'ref', definitionId: 'x' }]);
      const getActions = (label: string) => {
        const map = getMap();
        map.onItemEnter(map.layout!.nodes.find((layoutNode) => layoutNode.node.file === label)!);
        fixture.detectChanges();
        return map.actions.map((action) => action.name);
      };
      expect(getActions('precio')).toEqual(['add', 'convertToDefinition']);
      ['nombre', 'dinero', 'Definiciones', 'Esquema'].forEach((label) => expect(getActions(label)).toEqual(['add']));
      const rule: JsgRule = {
        id: 'r', fieldId: price.id, operator: 'is', values: ['A'], requiredIds: [name.id], forbiddenIds: [], comment: '',
      };
      fixture.componentRef.setInput('rules', [rule]);
      fixture.detectChanges();
      expect(getActions('precio')).withContext('una regla compara su valor').toEqual(['add']);
    });

    it('[definitions] se carga sin emitir, y el + de su nodo añade otra', () => {
      const countBefore = emittedDefinitions.length;
      fixture.componentRef.setInput('definitions', [{ ...LOADED_FIELDS[1], id: 'otra', name: 'otra' }]);
      fixture.detectChanges();
      expect(emittedDefinitions.length).toBe(countBefore);
      const map = getMap();
      const group = map.layout!.nodes.find((layoutNode) => layoutNode.node.file === 'Definiciones')!.node;
      map.nodeAction.emit({ action: { name: 'add' }, node: group });
      expect(emittedDefinitions[countBefore].map((definition) => definition.name)).toEqual(['otra', 'nuevaDefinicion']);
      map.nodeMove.emit({ node: group, index: 0 } as never);
      expect(emittedFields).withContext('el grupo no se mueve').toEqual([]);
    });
  });

  it('las reglas se ven en una línea y se expanden de una en una o todas a la vez', () => {
    const rules: JsgRule[] = ['primera', 'segunda'].map((id) => ({
      kind: 'anyOf', id, fieldIds: ['precio', 'nombre'], comment: '',
    }));
    const countExpanded = () => fixture.nativeElement.querySelectorAll('.rule .footer').length;
    setFields(LOADED_FIELDS);
    fixture.componentRef.setInput('rules', rules);
    fixture.detectChanges();
    expect(countExpanded()).toBe(0);
    expect(query('jsg-rule-list h2').textContent).toContain('(2)');
    expect(query('.rule-summary').textContent).toBe('Al menos una obligatoria: precio, nombre');

    click('.rule .toggle');
    expect(countExpanded()).toBe(1);
    click('.toggle-all');
    expect(countExpanded()).toBe(0);
    click('.toggle-all');
    expect(countExpanded()).toBe(2);
    click('.toggle-all');
    click('.add-rule');
    expect(countExpanded()).withContext('la nueva sale expandida').toBe(1);
    expect(emittedSchemas.length).withContext('contraer no cambia el esquema').toBe(1);
  });

  it('el valor por defecto se guarda con el tipo del campo y mantiene el último correcto', () => {
    const getDefault = () => emittedSchemas[emittedSchemas.length - 1].properties?.['precio'];
    setFields(LOADED_FIELDS);
    clickNode('precio');
    write('defaultText', '-');
    expect(query('jsg-field-detail .error').textContent).toContain('No es un número');
    write('defaultText', '-2');
    expect(getDefault()).toEqual({ type: 'number', default: -2 });
    expect(query('jsg-field-detail .error')).toBeNull();
    setType('array');
    expect(getDefault()).toEqual({ type: 'array', items: { type: 'string' } });
    write('defaultText', '["a"]');
    write('defaultText', '["a"');
    expect(getDefault()).toEqual({ type: 'array', items: { type: 'string' }, default: ['a'] });
    write('defaultText', '');
    expect(getDefault()).toEqual({ type: 'array', items: { type: 'string' } });
  });

  it('editar un campo conserva lo que el panel no sabe escribir', () => {
    setFields([{ ...LOADED_FIELDS[1], default: '', format: 'nif', examples: ['a'] }]);
    clickNode('nombre');
    write('title', 'Nombre');
    expect(emittedSchemas[0].properties?.['nombre']).toEqual({
      type: 'string',
      format: 'nif',
      title: 'Nombre',
      default: '',
      examples: ['a'],
    });
  });

  it('las opciones menos usadas empiezan encogidas y dicen cuántas hay en uso', () => {
    setFields([{ ...LOADED_FIELDS[0], exclusiveMinimum: 0, readOnly: true }]);
    clickNode('precio');
    expect(query('jsg-field-detail .more').offsetHeight).toBe(0);
    expect(query('jsg-field-detail .toggle').textContent).toContain('2 en uso');
    click('jsg-field-detail .toggle');
    expect(query('jsg-field-detail .more').offsetHeight).toBeGreaterThan(0);
  });

  it('marca y desmarca un campo como identificador', () => {
    const getPrice = () => emittedSchemas[emittedSchemas.length - 1].properties?.['precio'];
    const checkbox = 'jsg-field-detail p-checkbox[formcontrolname=isIdentifier] .p-checkbox-box';
    setFields([LOADED_FIELDS[0]]);
    clickNode('precio');
    click(checkbox);
    expect(getPrice()).toEqual({ type: 'number', 'x-identifier': true });
    expect(query('jsg-field-detail .toggle').textContent).toContain('1 en uso');
    // Con varios tipos, la marca se queda en el campo y no pasa a sus opciones.
    setType('oneOf');
    expect(getPrice()).toEqual({ oneOf: [{ type: 'number' }, { type: 'string' }], 'x-identifier': true });
    setType('number');
    expect(getPrice()).toEqual({ type: 'number', 'x-identifier': true });
    click(checkbox);
    expect(getPrice()).toEqual({ type: 'number' });
  });

  describe('varios tipos', () => {
    const getSchema = () => emittedSchemas[emittedSchemas.length - 1].properties?.['nombre'];

    beforeEach(() => {
      setFields([{ ...LOADED_FIELDS[1], maxLength: 5, required: true, description: 'Quién' }]);
      clickNode('nombre *');
      setType('oneOf');
    });

    it('lo que tenía el campo pasa a su primera opción, y se añade otra', () => {
      expect(getSchema()).toEqual({
        oneOf: [{ type: 'string', maxLength: 5 }, { type: 'object', properties: {} }],
        description: 'Quién',
      });
      expect(emittedSchemas[0].required).toEqual(['nombre']);
      expect(nodeLabels()).toEqual(['nombre *', 'string', 'object']);
    });

    it('cada opción se edita como un campo: con nombre, límites y propiedades', () => {
      clickNode('string');
      expect(query('[formcontrolname=required]')).toBeNull();
      write('name', 'Corto');
      write('maxLength', '3');
      clickNode('object');
      click('.add-child');
      write('name', 'apellido');
      expect(getSchema()).toEqual({
        oneOf: [
          { type: 'string', maxLength: 3, title: 'Corto' },
          { type: 'object', properties: { apellido: { type: 'string' } } },
        ],
        description: 'Quién',
      });
    });

    it('«Añadir tipo» propone uno que falta y avisa si dos se parecen', () => {
      click('.add-child');
      expect(nodeLabels()).toEqual(['nombre *', 'string', 'object', 'array de string']);
      setType('string');
      clickNode('nombre *');
      expect(query('jsg-field-detail .warning').textContent).toContain('opciones parecidas');
    });

    it('al volver a un solo tipo recupera lo de su opción, también en el panel', () => {
      expect(query('[formcontrolname=maxLength]')).toBeNull();
      setType('string');
      expect(getSchema()).toEqual({ type: 'string', maxLength: 5, description: 'Quién' });
      expect(query<HTMLInputElement>('[formcontrolname=maxLength]').value).toBe('5');
      expect(nodeLabels()).toEqual(['nombre *']);
    });

    it('el valor por defecto se escribe en JSON', () => {
      write('defaultText', '"Ana"');
      expect(getSchema()).toEqual(jasmine.objectContaining({ default: 'Ana' }));
      write('defaultText', 'null');
      expect(getSchema()).toEqual(jasmine.objectContaining({ default: null }));
    });
  });

  describe('elementos de varios tipos', () => {
    const getSchema = () => emittedSchemas[emittedSchemas.length - 1].properties?.['acciones'];
    const ACTION_SCHEMA = { type: 'object', properties: { icono: { type: 'string' } } };

    function setItemType(itemType: string): void {
      const dropdown = fixture.debugElement.query(By.css('p-dropdown[formcontrolname=itemType]')).componentInstance;
      dropdown.selectItem(new Event('click'), dropdown.options.find((option: { value: string }) => option.value === itemType));
      fixture.detectChanges();
    }

    beforeEach(() => {
      const icon: JsgField = { id: 'icono', name: 'icono', type: 'string', required: false, description: '', children: [] };
      setFields([
        { id: 'acciones', name: 'acciones', type: 'array', itemType: 'object', minItems: 1, required: false, description: '', children: [icon] },
      ]);
      clickNode('acciones');
      setItemType('oneOf');
    });

    it('lo que tenían los elementos es la primera opción, y otra puede ser una lista de objetos', () => {
      expect(getSchema()).toEqual({ type: 'array', items: { oneOf: [ACTION_SCHEMA, { type: 'string' }] }, minItems: 1 });
      expect(nodeLabels()).toEqual(['acciones', 'object', 'icono', 'string']);
      clickNode('string');
      expect(query('[formcontrolname=required]')).toBeNull();
      setType('array');
      setItemType('object');
      click('.add-child');
      write('name', 'color');
      expect(getSchema()).toEqual({
        type: 'array',
        items: {
          oneOf: [ACTION_SCHEMA, { type: 'array', items: { type: 'object', properties: { color: { type: 'string' } } } }],
        },
        minItems: 1,
      });
    });

    it('«Añadir tipo» añade otra opción', () => {
      click('.add-child');
      expect(nodeLabels()).toEqual(['acciones', 'object', 'icono', 'string', 'array de string']);
    });

    it('al volver a un solo tipo, los elementos recuperan lo de su opción', () => {
      setItemType('object');
      expect(getSchema()).toEqual({ type: 'array', items: ACTION_SCHEMA, minItems: 1 });
      setItemType('oneOf');
      setItemType('number');
      expect(getSchema()).toEqual({ type: 'array', items: { type: 'number' }, minItems: 1 });
      expect(nodeLabels()).toEqual(['acciones']);
    });

    it('al cambiar el tipo del array, las opciones no se quedan como propiedades', () => {
      setType('object');
      expect(getSchema()).toEqual(ACTION_SCHEMA);
      setType('array');
      expect(JSON.stringify(getSchema())).not.toContain('""');
      clickNode('acciones');
      setItemType('oneOf');
      setType('oneOf');
      expect(getSchema()).toEqual({ oneOf: [jasmine.objectContaining({ type: 'array' }), { type: 'string' }] });
    });
  });

  describe('pendientes', () => {
    const readNote = () => query<HTMLTextAreaElement>('jsg-todo-note textarea').value;
    const writeNote = (text: string) => {
      const control = query<HTMLTextAreaElement>('jsg-todo-note textarea');
      control.value = text;
      control.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    it('se apuntan al final del panel, en un campo o en la raíz, y no salen en el esquema', async () => {
      const rootNotes: string[] = [];
      let editedFields: JsgField[] = [];
      fixture.componentInstance.todoChange.subscribe((todo) => rootNotes.push(todo));
      fixture.componentInstance.fieldsChange.subscribe((fields) => (editedFields = fields));
      setFields(LOADED_FIELDS);
      await fixture.whenStable();
      expect(query('.panel').lastElementChild?.tagName).toBe('JSG-TODO-NOTE');
      writeNote('Revisarlo');
      expect(rootNotes).toEqual(['Revisarlo']);

      clickNode('nombre');
      await fixture.whenStable();
      expect(readNote()).toBe('');
      writeNote('Falta el patrón');
      expect(editedFields.find((field) => field.name === 'nombre')?.todo).toBe('Falta el patrón');
      expect(JSON.stringify(emittedSchemas)).not.toContain('Falta el patrón');
      writeNote('');
      expect(editedFields.find((field) => field.name === 'nombre')?.todo).toBeUndefined();

      fixture.componentInstance.selectField(null);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(readNote()).toBe('Revisarlo');
    });
  });

  describe('propiedades x-ui', () => {
    const UI_PROPERTIES: JsgUiProperty[] = [
      { name: 'label', control: 'text', label: 'Etiqueta' },
      { name: 'order', control: 'number' },
      { name: 'widget', control: 'select', options: [{ label: 'Largo', value: 'textarea' }], fieldTypes: ['string'] },
      { name: 'groups', control: 'json' },
    ];

    function typeInto(selector: string, value: string): void {
      const control = query<HTMLInputElement | HTMLTextAreaElement>(`jsg-ui-property-list ${selector}`);
      control.value = value;
      control.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    function getLastUi(): unknown {
      const properties = emittedSchemas[emittedSchemas.length - 1].properties ?? {};
      return (properties['nombre'] as JsgSchema)['x-ui'];
    }

    function countProperties(): number {
      return fixture.nativeElement.querySelectorAll('jsg-ui-property-list .property').length;
    }

    beforeEach(() => {
      setFields(LOADED_FIELDS);
      fixture.componentRef.setInput('uiProperties', UI_PROPERTIES);
      clickNode('nombre');
    });

    it('muestra las que configura la aplicación y las saca en x-ui', () => {
      expect(countProperties()).toBe(4);
      typeInto('input[type=text]', 'Nombre completo');
      typeInto('input[type=number]', '0');
      expect(getLastUi()).toEqual({ label: 'Nombre completo', order: 0 });
      typeInto('input[type=text]', '');
      typeInto('input[type=number]', '');
      expect(getLastUi()).toBeUndefined();
    });

    describe('con valores que se ofrecen (suggestionsFrom)', () => {
      const createUiField = (name: string, changes: Partial<JsgField> = {}): JsgField => ({
        ...{ id: name, name, type: 'string', required: false, description: '', children: [] },
        ...changes,
      });
      const getSuggestions = (): string[] =>
        fixture.debugElement.query(By.css('jsg-ui-property-list p-dropdown')).componentInstance.options.map(
          ({ label }: { label: string }) => label,
        );

      beforeEach(() => {
        fixture.componentRef.setInput('uiProperties', [{ name: 'group', control: 'text', suggestionsFrom: 'groups' }]);
        fixture.componentRef.setInput('ui', { groups: { Estilo: {}, Deprecadas: { collapsed: true } } });
        setFields([
          createUiField('nombre'),
          createUiField('color', { ui: { group: 'Aspecto' } }),
          createUiField('caja', {
            type: 'object',
            ui: { groups: { Tamaño: {} } },
            children: [createUiField('ancho'), createUiField('alto', { ui: { group: 'Tamaño' } })],
          }),
          createUiField('mezcla', {
            type: 'allOf',
            children: [
              createUiField('parte1', { type: 'object', ui: { groups: { Uno: {} } }, children: [createUiField('dato')] }),
              createUiField('parte2', { type: 'ref', definitionId: 'comun' }),
            ],
          }),
        ]);
        fixture.componentRef.setInput('definitions', [
          createUiField('comun', { type: 'object', children: [createUiField('otro', { ui: { group: 'Dos' } })] }),
        ]);
        fixture.detectChanges();
      });

      it('ofrece las del objeto que contiene el campo y las que usan los demás', () => {
        clickNode('nombre');
        expect(getSuggestions()).toEqual(['Estilo', 'Deprecadas', 'Aspecto']);
        clickNode('color');
        expect(getSuggestions()).toEqual(['Estilo', 'Deprecadas']);
        clickNode('ancho');
        expect(getSuggestions()).toEqual(['Tamaño']);
        clickNode('dato');
        expect(getSuggestions()).toEqual(['Uno', 'Dos']);
        clickNode('comun');
        expect(getSuggestions()).toEqual([]);
      });

      it('se puede elegir una, escribir otra o quitarla', () => {
        clickNode('nombre');
        const dropdown = fixture.debugElement.query(By.css('jsg-ui-property-list p-dropdown')).componentInstance;
        dropdown.onFilterInputChange({ target: { value: 'dep' } });
        expect(dropdown.optionsToDisplay.length).toBe(1);
        dropdown.selectItem(new Event('click'), dropdown.optionsToDisplay[0]);
        fixture.detectChanges();
        expect(getLastUi()).toEqual({ group: 'Deprecadas' });
        typeInto('input.p-dropdown-label', 'Nueva');
        expect(getLastUi()).toEqual({ group: 'Nueva' });
        clickNode('color');
        expect(getSuggestions()).toEqual(['Estilo', 'Deprecadas', 'Nueva']);
        clickNode('nombre');
        typeInto('input.p-dropdown-label', '');
        expect(getLastUi()).toBeUndefined();
      });
    });

    it('al marcar la que oculta el campo, su nodo cambia de estado en el mapa', () => {
      const isHiddenInMap = () => fixture.nativeElement.querySelector('.jm-node--hidden') !== null;
      fixture.componentRef.setInput('uiProperties', [{ name: 'oculto', control: 'boolean', marksHidden: true }]);
      fixture.detectChanges();
      expect(isHiddenInMap()).toBeFalse();
      click('jsg-ui-property-list .p-checkbox-box');
      fixture.detectChanges();
      expect(getLastUi()).toEqual({ oculto: true });
      expect(isHiddenInMap()).toBeTrue();
      click('jsg-ui-property-list .p-checkbox-box');
      fixture.detectChanges();
      expect(isHiddenInMap()).toBeFalse();
    });

    describe('sin enseñar lo oculto (showHidden)', () => {
      const createHidden = (name: string): JsgField => ({ ...LOADED_FIELDS[1], id: name, name, ui: { oculto: true } });
      const createVisible = (name: string): JsgField => ({ ...LOADED_FIELDS[1], id: name, name });
      const setShowHidden = (showHidden: boolean): void => {
        fixture.componentRef.setInput('showHidden', showHidden);
        fixture.detectChanges();
      };

      beforeEach(() => {
        fixture.componentRef.setInput('uiProperties', [{ name: 'oculto', control: 'boolean', marksHidden: true }]);
        const box: JsgField = { ...createHidden('caja'), type: 'object', children: [createVisible('dentro')] };
        setFields([createVisible('uno'), createHidden('dos'), createVisible('tres'), box, createVisible('cuatro')]);
        fixture.detectChanges();
      });

      it('lo quita del mapa y lo vuelve a poner, sin cambiar las propiedades', () => {
        expect(nodeLabels()).toEqual(['uno', 'dos', 'tres', 'caja', 'dentro', 'cuatro']);
        setShowHidden(false);
        expect(nodeLabels()).toEqual(['uno', 'tres', 'cuatro']);
        setShowHidden(true);
        expect(nodeLabels()).toEqual(['uno', 'dos', 'tres', 'caja', 'dentro', 'cuatro']);
        expect(emittedFields).toEqual([]);
      });

      it('el que se está editando y los que lo contienen se siguen viendo', () => {
        clickNode('dentro');
        setShowHidden(false);
        expect(nodeLabels()).toEqual(['uno', 'tres', 'caja', 'dentro', 'cuatro']);
        clickNode('uno');
        fixture.detectChanges();
        expect(nodeLabels()).toEqual(['uno', 'tres', 'cuatro']);
        click('jsg-ui-property-list .p-checkbox-box');
        fixture.detectChanges();
        expect(nodeLabels()).toEqual(['uno', 'tres', 'cuatro']);
        clickNode('tres');
        fixture.detectChanges();
        expect(nodeLabels()).toEqual(['tres', 'cuatro']);
      });

      it('al arrastrar, lo que no se ve se queda en su sitio', () => {
        setShowHidden(false);
        const map = fixture.debugElement.query(By.css('jm-json-map')).componentInstance;
        const drop = (nodeId: string, index: number): string[] => {
          map.nodeMove.emit({ node: { id: nodeId }, index } as never);
          fixture.detectChanges();
          return emittedFields[emittedFields.length - 1].map(({ name }) => name);
        };
        expect(drop('cuatro', 1)).toEqual(['uno', 'dos', 'cuatro', 'tres', 'caja']);
        expect(drop('uno', 2)).toEqual(['dos', 'cuatro', 'tres', 'uno', 'caja']);
      });
    });

    describe('con un icono (icon)', () => {
      const getPreviewClass = () => query('jsg-ui-property-list .icon-preview i').className;

      beforeEach(() => {
        // La propiedad se puede llamar de cualquier forma.
        fixture.componentRef.setInput('uiProperties', [{ name: 'dibujo', control: 'icon' }]);
        fixture.detectChanges();
      });

      it('se busca y se elige en la lista, y se ve su dibujo', async () => {
        query('jsg-ui-property-list .p-dropdown-trigger').click();
        fixture.detectChanges();
        const filter = document.querySelector('.p-dropdown-panel .p-dropdown-filter') as HTMLInputElement;
        filter.value = 'cog';
        filter.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        await fixture.whenStable();
        const options = Array.from(document.querySelectorAll<HTMLElement>('.p-dropdown-panel .icon-option'));
        expect(options.map((option) => option.textContent?.trim())).toEqual(['cog']);
        expect(options[0].querySelector('i')?.className).toContain('pi pi-cog');
        options[0].click();
        fixture.detectChanges();
        expect(getLastUi()).toEqual({ dibujo: 'pi pi-cog' });
        expect(getPreviewClass()).toContain('pi pi-cog');
      });

      it('se puede escribir otra clase o quitarlo', () => {
        typeInto('input.p-dropdown-label', 'fa fa-star');
        expect(getLastUi()).toEqual({ dibujo: 'fa fa-star' });
        expect(getPreviewClass()).toContain('fa fa-star');
        typeInto('input.p-dropdown-label', '');
        expect(getLastUi()).toBeUndefined();
        expect(getPreviewClass()).not.toContain('fa-star');
      });

      it('un valor cargado que no es un texto no falla', () => {
        setFields([{ ...LOADED_FIELDS[0], ui: { dibujo: { clase: 'pi' } } }]);
        clickNode(LOADED_FIELDS[0].name);
        expect(getPreviewClass()).not.toContain('pi');
      });
    });

    it('sin configurar ninguna, no sale la sección', () => {
      fixture.componentRef.setInput('uiProperties', null);
      fixture.detectChanges();
      expect(countProperties()).toBe(0);
      expect(fixture.nativeElement.querySelector('jsg-ui-property-list h2')).toBeNull();
    });

    it('la sección se encoge y se expande, y sigue igual al pasar a otro campo', () => {
      const isContentVisible = () => query('jsg-ui-property-list .content').offsetHeight > 0;
      expect(isContentVisible()).toBeTrue();
      click('jsg-ui-property-list .toggle');
      expect(isContentVisible()).toBeFalse();
      expect(query('jsg-ui-property-list .toggle').getAttribute('aria-expanded')).toBe('false');
      clickNode('precio');
      expect(isContentVisible()).toBeFalse();
      click('jsg-ui-property-list .toggle');
      expect(isContentVisible()).toBeTrue();
    });

    it('sin nada seleccionado elige qué otras propiedades se admiten en la raíz', () => {
      const emittedKeywords: JsgKeywords[] = [];
      fixture.componentInstance.rootKeywordsChange.subscribe((rootKeywords) => emittedKeywords.push(rootKeywords));
      setFields([...LOADED_FIELDS]);
      fixture.componentRef.setInput('rootKeywords', { $id: 'pedido', additionalProperties: { type: 'string' } });
      fixture.detectChanges();
      const getDropdown = () => fixture.debugElement.query(By.css('.root-limits p-dropdown'));
      expect(getDropdown().componentInstance.options.length).toBe(5);
      const hint = query('jsg-field-detail').textContent;
      expect(hint).toContain('También tiene $id.');

      const selectOption = (value: string | null) => {
        getDropdown().componentInstance.selectItem(new Event('click'), { value });
        fixture.detectChanges();
      };
      selectOption('none');
      fixture.detectChanges();
      expect(emittedKeywords).toEqual([{ $id: 'pedido', additionalProperties: false }]);
      expect(emittedSchemas[0]).toEqual(jasmine.objectContaining({ additionalProperties: false }));

      selectOption(null);
      expect(emittedKeywords[1]).toEqual({ $id: 'pedido' });

      write('minProperties', '1');
      write('maxProperties', '-1');
      write('namePattern', '^p');
      expect(emittedKeywords[4]).toEqual({ $id: 'pedido', minProperties: 1, propertyNames: { pattern: '^p' } });
      expect(query('jsg-object-limits').textContent).toContain('nunca se podrían poner: nombre.');
      expect(emittedFields).toEqual([]);

      clickNode('precio');
      expect(getDropdown()).toBeNull();
    });

    it('sin nada seleccionado edita el x-ui de la raíz, que trata como un object', () => {
      const emittedUi: JsgUiValues[] = [];
      fixture.componentInstance.uiChange.subscribe((ui) => emittedUi.push(ui));
      setFields([...LOADED_FIELDS]);
      fixture.componentRef.setInput('ui', { icon: 'pi pi-table' });
      fixture.detectChanges();
      expect(countProperties()).toBe(3);
      expect(emittedUi).toEqual([]);

      typeInto('input[type=text]', 'Pedido');
      expect(emittedUi).toEqual([{ icon: 'pi pi-table', label: 'Pedido' }]);
      expect(emittedFields).toEqual([]);
      expect(emittedSchemas.map((schema) => schema['x-ui'])).toEqual(emittedUi);
    });

    it('al cargar otro x-ui de la raíz olvida el JSON que se estaba escribiendo', () => {
      setFields([...LOADED_FIELDS]);
      typeInto('textarea.json', '{ "Estilo": ');
      fixture.componentRef.setInput('ui', { groups: [1] });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('jsg-ui-property-list .error')).toBeNull();
      expect(emittedSchemas).toEqual([]);
    });

    it('con un JSON no válido avisa y mantiene el último valor correcto', () => {
      typeInto('textarea.json', '{ "Estilo": { "collapsed": true } }');
      const groups = { Estilo: { collapsed: true } };
      expect(getLastUi()).toEqual({ groups });
      typeInto('textarea.json', '[]');
      expect(getLastUi()).toEqual({ groups: [] });
      typeInto('textarea.json', JSON.stringify(groups));
      typeInto('textarea.json', '{ "Estilo": ');
      expect(query('jsg-ui-property-list .error')).not.toBeNull();
      expect(getLastUi()).toEqual({ groups });
    });

    it('al cambiar de tipo quita los valores que no son para el nuevo', () => {
      setFields(LOADED_FIELDS.map((field) => ({ ...field, ui: { widget: 'textarea', label: 'Nombre', propia: 1 } })));
      clickNode('nombre');
      setType('integer');
      expect(countProperties()).toBe(3);
      expect(getLastUi()).toEqual({ label: 'Nombre', propia: 1 });
    });
  });

  describe('borde del panel', () => {
    /** Envía un evento de puntero al borde. Un puntero simulado no se puede capturar, así que se sustituye la captura. */
    function sendPointer(type: string, options: PointerEventInit = {}): void {
      query('.resizer').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, ...options }));
      fixture.detectChanges();
    }

    function isResizing(): boolean {
      return query('.layout').classList.contains('resizing');
    }

    beforeEach(() => {
      setFields(LOADED_FIELDS);
      query('.resizer').setPointerCapture = () => undefined;
      sendPointer('pointerdown', { button: 0, buttons: 1 });
      expect(isResizing()).toBeTrue();
    });

    it('se suelta al soltar el ratón', () => {
      sendPointer('pointerup');
      expect(isResizing()).toBeFalse();
    });

    it('se suelta si pierde el puntero sin recibir pointerup', () => {
      sendPointer('lostpointercapture');
      expect(isResizing()).toBeFalse();
    });

    it('se suelta si el ratón vuelve sin ningún botón pulsado, y no cambia el ancho', () => {
      const initialWidth = fixture.componentInstance.panelWidth;
      sendPointer('pointermove', { buttons: 0, clientX: 0 });
      expect(isResizing()).toBeFalse();
      expect(fixture.componentInstance.panelWidth).toBe(initialWidth);
    });

    it('se suelta si el ratón se suelta en otro elemento o la ventana pierde el foco', () => {
      document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      fixture.detectChanges();
      expect(isResizing()).toBeFalse();

      sendPointer('pointerdown', { button: 0, buttons: 1 });
      window.dispatchEvent(new Event('blur'));
      fixture.detectChanges();
      expect(isResizing()).toBeFalse();
    });

    it('no empieza con el botón derecho ni con Ctrl + clic, que abren el menú contextual', () => {
      sendPointer('pointerup');
      sendPointer('pointerdown', { button: 2, buttons: 2 });
      expect(isResizing()).toBeFalse();
      sendPointer('pointerdown', { button: 0, buttons: 1, ctrlKey: true });
      expect(isResizing()).toBeFalse();
    });
  });

  it('cada generador de la página tiene sus propias propiedades', () => {
    const otherFixture = createGenerator();
    otherFixture.detectChanges();
    click('.add-root');
    otherFixture.detectChanges();
    expect(nodeLabels()).toEqual(['nuevoCampo']);
    expect(nodeLabels(otherFixture)).toEqual([]);
    otherFixture.destroy();
  });
});
