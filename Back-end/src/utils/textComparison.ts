// SQLite's built-in NOCASE only covers ASCII. Compare in JavaScript so names
// containing accented Portuguese letters retain case-insensitive matching.
export function sameName(left: string, right: string): boolean {
  return left.toLocaleLowerCase("pt-BR") === right.toLocaleLowerCase("pt-BR");
}
