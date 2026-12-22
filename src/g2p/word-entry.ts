/** A spelling can itself be the name of an inherited JavaScript property. */
export function wordEntry<T>(
  table: Readonly<Record<string, T>> | undefined,
  word: string,
): T | undefined {
  return table && Object.hasOwn(table, word) ? table[word] : undefined;
}
