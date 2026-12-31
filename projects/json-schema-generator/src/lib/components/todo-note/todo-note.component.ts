import { Component } from '@angular/core';
import { Observable, combineLatest, map } from 'rxjs';

import { TodoNote } from '../../models/todo-note.model';
import { SchemaStoreService } from '../../services/schema-store.service';

/** Número de la siguiente nota. */
let nextNoteId = 0;

/** Lo que falta por hacer en el campo seleccionado o, si no hay ninguno, en el esquema. */
@Component({
  selector: 'jsg-todo-note',
  templateUrl: './todo-note.component.html',
  styleUrls: ['./todo-note.component.scss'],
})
export class TodoNoteComponent {
  // 3. Variables públicas
  /** Id del control, distinto en cada generador de la página. */
  readonly inputId = `jsg-todo-${nextNoteId++}`;
  readonly note$: Observable<TodoNote>;

  constructor(private readonly schemaStore: SchemaStoreService) {
    this.note$ = combineLatest([schemaStore.selectedField$, schemaStore.todo$]).pipe(
      map(([field, rootTodo]) => ({
        fieldId: field?.id ?? null,
        text: field ? field.todo ?? '' : rootTodo,
      })),
    );
  }

  changeText({ fieldId }: TodoNote, text: string): void {
    this.schemaStore.updateTodo(fieldId, text);
  }
}
