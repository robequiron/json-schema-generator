/** Identificador aleatorio. No usa crypto.randomUUID porque solo existe en páginas HTTPS o en localhost. */
export function createId(): string {
  const randomBytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(randomBytes, (randomByte) => randomByte.toString(16).padStart(2, '0')).join('');
}
