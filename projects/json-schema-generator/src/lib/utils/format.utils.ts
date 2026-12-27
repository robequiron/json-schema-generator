import { FormatOption } from '../models/field-option.model';

/** Formatos que define JSON Schema 2020-12. */
export const STANDARD_FORMATS: FormatOption[] = [
  { label: 'Email (email)', value: 'email' },
  { label: 'Fecha (date)', value: 'date' },
  { label: 'Fecha y hora (date-time)', value: 'date-time' },
  { label: 'Hora (time)', value: 'time' },
  { label: 'Duración (duration)', value: 'duration' },
  { label: 'URL o URI (uri)', value: 'uri' },
  { label: 'URI relativa o absoluta (uri-reference)', value: 'uri-reference' },
  { label: 'Plantilla de URI (uri-template)', value: 'uri-template' },
  { label: 'UUID (uuid)', value: 'uuid' },
  { label: 'Nombre de host (hostname)', value: 'hostname' },
  { label: 'IPv4 (ipv4)', value: 'ipv4' },
  { label: 'IPv6 (ipv6)', value: 'ipv6' },
  { label: 'Expresión regular (regex)', value: 'regex' },
  { label: 'Puntero JSON (json-pointer)', value: 'json-pointer' },
  { label: 'Puntero JSON relativo (relative-json-pointer)', value: 'relative-json-pointer' },
  { label: 'Email internacional (idn-email)', value: 'idn-email' },
  { label: 'Host internacional (idn-hostname)', value: 'idn-hostname' },
  { label: 'IRI (iri)', value: 'iri' },
  { label: 'IRI relativa o absoluta (iri-reference)', value: 'iri-reference' },
];

/** Lista de formatos con el indicado, aunque no sea de los estándar, para no perderlo al editar. */
export function addMissingFormat(format: string | undefined): FormatOption[] {
  const isMissing = format !== undefined && !STANDARD_FORMATS.some((option) => option.value === format);
  return isMissing ? [...STANDARD_FORMATS, { label: format, value: format }] : STANDARD_FORMATS;
}
