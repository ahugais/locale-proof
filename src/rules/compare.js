// Checks a translation against the same file in the base language.

const OPPOSITES = [
  ['in', 'out'],
  ['next', 'prev'],
  ['next', 'previous'],
  ['first', 'last'],
  ['open', 'close'],
  ['expand', 'collapse'],
  ['show', 'hide'],
  ['asc', 'desc'],
  ['ascending', 'descending'],
  ['before', 'after'],
  ['start', 'end'],
  ['left', 'right'],
  ['top', 'bottom'],
  ['up', 'down'],
  ['min', 'max'],
  ['enable', 'disable'],
  ['lock', 'unlock'],
  ['undo', 'redo'],
  ['yes', 'no'],
]

/** Names of the placeholders in a string. Text nested in ICU plurals is skipped. */
export function placeholders(text) {
  const found = new Set()
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      const name = depth === 0 && /^\{+\s*([\w.$-]+)\s*[,}]/.exec(text.slice(i))
      if (name) found.add(`{${name[1]}}`)
      depth++
    } else if (text[i] === '}') {
      depth = Math.max(0, depth - 1)
    }
  }
  for (const [match] of text.matchAll(/%(\d+\$)?[sd@](?!\p{L})/gu)) found.add(match)
  return found
}

const words = (key) =>
  key
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z\d]+/)
    .filter(Boolean)

/** True for keys like zoomIn and zoomOut, which differ by one opposite word. */
function areOpposites(a, b) {
  const x = words(a)
  const y = words(b)
  if (x.length !== y.length) return false
  const changed = x.map((word, i) => [word, y[i]]).filter(([p, q]) => p !== q)
  if (changed.length !== 1) return false
  return OPPOSITES.some((pair) => pair.includes(changed[0][0]) && pair.includes(changed[0][1]))
}

// `const en = {` and `const fr = {` hold the same keys under different names.
const index = (entries, isCode) =>
  new Map(entries.map((entry) => [entry.path.slice(isCode ? 1 : 0).join('.'), entry]))

export function compare({ entries, base, isCode }) {
  if (!base) return []
  const problems = []
  const source = index(base, isCode)
  const target = index(entries, isCode)

  for (const [key, entry] of target) {
    const original = source.get(key)
    if (!original) continue
    const wanted = placeholders(original.value)
    const got = placeholders(entry.value)
    const lost = [...wanted].filter((name) => !got.has(name)).join(', ')
    const extra = [...got].filter((name) => !wanted.has(name)).join(', ')
    if (extra) {
      const hint = lost ? ` (it has ${lost})` : ''
      problems.push({
        ...entry,
        rule: 'placeholder',
        level: 'error',
        message: `uses ${extra}, which the base text does not have${hint}`,
      })
    } else if (lost) {
      problems.push({ ...entry, rule: 'placeholder', level: 'warning', message: `lost ${lost}` })
    }
  }

  const byParent = Map.groupBy([...target], ([, entry]) => entry.path.slice(0, -1).join('.'))
  for (const list of byParent.values()) {
    for (const [i, [keyA, a]] of list.entries()) {
      for (const [keyB, b] of list.slice(i + 1)) {
        if (!a.value.trim() || a.value !== b.value) continue
        if (!areOpposites(a.path.at(-1) ?? '', b.path.at(-1) ?? '')) continue
        const baseA = source.get(keyA)
        const baseB = source.get(keyB)
        if (!baseA || !baseB || baseA.value === baseB.value) continue
        problems.push({
          ...b,
          rule: 'same-as-opposite',
          level: 'error',
          message: `"${b.value}" is also the text of ${a.path.at(-1)}`,
        })
      }
    }
  }
  return problems
}
