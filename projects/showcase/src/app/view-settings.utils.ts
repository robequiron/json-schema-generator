import { SchemaView } from '@robequiron/json-schema-generator';

import { ViewSettings } from './models/view-settings.model';

const STORAGE_KEY = 'json-schema-generator.view';
const SCHEMA_VIEWS: SchemaView[] = ['full', 'half', 'hidden'];

/** Lee cómo se dejó el menú Ver la última vez. Lo que falte o no se entienda queda como al principio. */
export function loadViewSettings(): ViewSettings {
  let settings: Partial<ViewSettings> | null = null;
  try {
    settings = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    // No hay localStorage, o lo guardado no es un JSON.
  }
  return {
    showHidden: settings?.showHidden !== false,
    schemaView: SCHEMA_VIEWS.find((view) => view === settings?.schemaView) ?? 'hidden',
  };
}

export function saveViewSettings(settings: ViewSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Sin localStorage no se recuerda.
  }
}
