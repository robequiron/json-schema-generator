import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { JsonSchemaGeneratorModule } from '@robequiron/json-schema-generator';

import { AppComponent } from './app.component';
import { FilePanelComponent } from './file-panel/file-panel.component';
import { BoldTextPipe } from './help-manual/bold-text.pipe';
import { HelpManualComponent } from './help-manual/help-manual.component';

@NgModule({
  declarations: [AppComponent, BoldTextPipe, FilePanelComponent, HelpManualComponent],
  imports: [BrowserModule, BrowserAnimationsModule, JsonSchemaGeneratorModule],
  bootstrap: [AppComponent],
})
export class AppModule {}
