const rules = new Intl.PluralRules('en');

/**
 * The right noun for a count: noun(1, 'member') → "member", noun(3, 'member') → "members".
 * Callers keep formatting the number themselves (compact, toLocaleString), so "1.2K views" still works.
 */
export function noun(n: number, one: string, other = `${one}s`): string {
  return rules.select(n) === 'one' ? one : other;
}

/** A count with its noun: count(1, 'guest') → "1 guest", count(4, 'person', 'people') → "4 people". */
export function count(n: number, one: string, other = `${one}s`): string {
  return `${n.toLocaleString()} ${noun(n, one, other)}`;
}
