// Checks ICU messages like `{count, plural, one {# file} other {# files}}`.
// The commas and the words `one` and `other` are part of the syntax. When they
// get translated or `other` goes missing, the whole message can't be read.

const KEYWORDS = new Set(['zero', 'one', 'two', 'few', 'many', 'other'])

/** Index of the brace that closes the one at `open`, or -1. */
function closing(text, open) {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++
    if (text[i] === '}' && --depth === 0) return i
  }
  return -1
}

/** Reads the case names in the body of a plural: `=0 {none} other {some}`. */
function cases(body) {
  const names = []
  let i = 0
  while (i < body.length) {
    const open = body.indexOf('{', i)
    if (open === -1) break
    names.push(body.slice(i, open).replace(/offset:\s*\d+/, '').trim())
    const end = closing(body, open)
    if (end === -1) break
    i = end + 1
  }
  return names
}

export function plural({ entries }) {
  const problems = []
  for (const entry of entries) {
    const text = entry.value
    const comma = /\{\s*[\w.]+\s*([،，、])/.exec(text)
    if (comma) {
      problems.push({
        ...entry,
        rule: 'plural-form',
        level: 'error',
        message: `uses "${comma[1]}" inside a placeholder, which needs a plain comma`,
      })
    }
    for (const match of text.matchAll(/\{\s*[\w.]+\s*,\s*(plural|selectordinal|select)\s*,/g)) {
      const end = closing(text, match.index)
      if (end === -1) {
        problems.push({
          ...entry,
          rule: 'plural-form',
          level: 'error',
          message: `has a ${match[1]} that is never closed`,
        })
        continue
      }
      const names = cases(text.slice(match.index + match[0].length, end))
      // `select` cases are free text, only plurals have fixed names.
      const fixed = match[1] === 'select' ? [] : names
      const unknown = fixed.filter((name) => !KEYWORDS.has(name) && !/^=\d+$/.test(name))
      if (unknown.length > 0) {
        problems.push({
          ...entry,
          rule: 'plural-form',
          level: 'error',
          message: `uses "${unknown.join('", "')}" as a plural form, only ${[...KEYWORDS].join(', ')} and =1 are allowed`,
        })
      } else if (!names.includes('other')) {
        problems.push({
          ...entry,
          rule: 'plural-form',
          level: 'error',
          message: `has a ${match[1]} without the required "other" form`,
        })
      }
    }
  }
  return problems
}
