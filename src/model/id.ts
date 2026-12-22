/** Short random id. Not randomUUID, which is missing when testing over plain http on a phone. */
export function uid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}
