import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { JsonMapModule } from '@robequiron/json-map';
import { JsonViewerModule } from '@robequiron/json-viewer';
import { CheckboxModule } from 'primeng/checkbox';
import { ChipsModule } from 'primeng/chips';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { MultiSelectModule } from 'primeng/multiselect';

import { FieldDetailComponent } from './components/field-detail/field-detail.component';
import { FieldMapComponent } from './components/field-map/field-map.component';
import { JsonSchemaGeneratorComponent } from './components/json-schema-generator/json-schema-generator.component';
import { ObjectLimitsComponent } from './components/object-limits/object-limits.component';
import { RuleListComponent } from './components/rule-list/rule-list.component';
import { SchemaPreviewComponent } from './components/schema-preview/schema-preview.component';
import { TodoNoteComponent } from './components/todo-note/todo-note.component';
import { TypescriptImportComponent } from './components/typescript-import/typescript-import.component';
import { UiPropertyListComponent } from './components/ui-property-list/ui-property-list.component';
import { DropdownFilterDirective } from './directives/dropdown-filter.directive';

@NgModule({
  declarations: [
    JsonSchemaGeneratorComponent,
    FieldMapComponent,
    FieldDetailComponent,
    ObjectLimitsComponent,
    RuleListComponent,
    SchemaPreviewComponent,
    TodoNoteComponent,
    TypescriptImportComponent,
    UiPropertyListComponent,
    DropdownFilterDirective,
  ],
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    JsonMapModule,
    JsonViewerModule,
    CheckboxModule,
    ChipsModule,
    DialogModule,
    DropdownModule,
    InputTextModule,
    InputTextareaModule,
    MultiSelectModule,
  ],
  exports: [JsonSchemaGeneratorComponent],
})
export class JsonSchemaGeneratorModule {}
