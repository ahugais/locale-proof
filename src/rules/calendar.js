// Compares month and weekday names with the ones Node ships (Unicode CLDR).
// Many spellings are fine, so this only reports a name when most of its
// neighbours match and it is either in the wrong place or a letter or two off.

const MONTHS =
  'january february march april may june july august september october november december'.split(' ')
const DAYS = 'sunday monday tuesday wednesday thursday friday saturday'.split(' ')
const cache = new Map()

const normalize = (text, locale) =>
  text
    .normalize('NFC')
    .toLocaleLowerCase(locale)
    .replace(/[\u200e\u200f.]/g, '')
    .replace(/['‘ʼ`]/g, '’')
    .trim()

/** Every accepted spelling, one Set for each month or weekday. */
function official(locale, kind) {
  const id = `${locale} ${kind}`
  if (cache.has(id)) return cache.get(id)
  const count = kind === 'month' ? 12 : 7
  const names = Array.from({ length: count }, () => new Set())
  const hasScript = /-[A-Z][a-z]{3}/.test(locale)
  const locales = new Set([locale, hasScript ? locale : locale.split('-')[0]])
  for (const tag of locales) {
    if (Intl.DateTimeFormat.supportedLocalesOf(tag).length === 0) continue
    for (const width of ['long', 'short']) {
      const shapes =
        kind === 'month'
          ? [{ month: width }, { month: width, day: 'numeric' }]
          : [{ weekday: width }, { weekday: width, day: 'numeric', month: 'long' }]
      for (const shape of shapes) {
        const format = new Intl.DateTimeFormat(tag, {
          ...shape,
          calendar: 'gregory',
          timeZone: 'UTC',
        })
        for (let i = 0; i < count; i++) {
          // 1 January 2023 was a Sunday.
          const date = new Date(kind === 'month' ? Date.UTC(2023, i, 1) : Date.UTC(2023, 0, 1 + i))
          const part = format.formatToParts(date).find((p) => p.type === kind)
          if (part) names[i].add(normalize(part.value, locale))
        }
      }
    }
  }
  cache.set(id, names)
  return names
}

/** Number of letters to add, remove or replace to turn one word into the other. */
export function distance(a, b) {
  const x = [...a]
  const y = [...b]
  let row = [0, ...y.map((_, i) => i + 1)]
  for (let i = 1; i <= x.length; i++) {
    const next = [i]
    for (let j = 1; j <= y.length; j++) {
      const swap = row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, swap)
    }
    row = next
  }
  return row[y.length]
}

/** Finds lists of 12 months or 7 weekdays, as arrays or keyed by English name. */
function groups(entries) {
  const byParent = Map.groupBy(entries, (entry) => entry.path.slice(0, -1).join('.'))
  const found = []
  for (const list of byParent.values()) {
    const keys = list.map((entry) => (entry.path.at(-1) ?? '').toLowerCase())
    for (const [kind, words] of [
      ['month', MONTHS],
      ['weekday', DAYS],
    ]) {
      if (list.length === words.length && keys.every((key, i) => key === String(i))) {
        found.push({ kind, list, keyed: false })
        continue
      }
      const named = words.map((word) => list[keys.indexOf(word)])
      if (named.every(Boolean)) found.push({ kind, list: named, keyed: true })
    }
  }
  return found
}

export function calendar({ entries, locale }) {
  if (!locale || Intl.DateTimeFormat.supportedLocalesOf(locale).length === 0) return []
  const problems = []
  for (const { kind, list, keyed } of groups(entries)) {
    const names = official(locale, kind)
    const values = list.map((entry) => normalize(entry.value, locale))

    // A week can start on any day, so take the start that fits best.
    const starts = kind === 'weekday' && !keyed ? 7 : 1
    let start = 0
    let matches = -1
    for (let s = 0; s < starts; s++) {
      const score = values.filter((value, i) => names[(i + s) % names.length].has(value)).length
      if (score > matches) {
        start = s
        matches = score
      }
    }
    if (matches < values.length * 0.6) continue

    values.forEach((value, i) => {
      const own = names[(i + start) % names.length]
      if (own.has(value)) return
      const text = list[i].value
      if (names.some((set) => set.has(value))) {
        problems.push({
          ...list[i],
          rule: 'calendar-order',
          level: 'error',
          message: `"${text}" is the name of another ${kind}, expected "${[...own][0]}"`,
        })
        return
      }
      const [close, gap] = [...own]
        .map((name) => [name, distance(name, value)])
        .sort((a, b) => a[1] - b[1])[0]
      // "Sep" next to "Sept" is a shorter form, not a mistake.
      if (close.startsWith(value) || value.startsWith(close)) return
      const length = [...close].length
      if (length >= 4 && gap <= (length >= 8 ? 2 : 1)) {
        problems.push({
          ...list[i],
          rule: 'calendar-spelling',
          level: 'warning',
          message: `"${text}" looks like a misspelling of "${close}"`,
        })
      }
    })
  }
  return problems
}
