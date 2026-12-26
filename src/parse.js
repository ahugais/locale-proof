// Reads every string in a JSON, JS or TS file together with its key path and
// line number. The file is only read, never run, so it is safe to point this
// at code you don't trust.

const ESCAPES = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' }
const IDENT_START = /[\p{L}$_]/u
const IDENT = /[\p{L}\p{N}$_]/u
// A slash after one of these starts a regular expression, not a division.
const BEFORE_REGEX = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '>', ''])

/** @returns {{ path: string[], value: string, line: number }[]} */
export function parse(source) {
  const entries = []
  const stack = []
  let i = 0
  let line = 1
  let previous = ''
  let key = null

  const top = () => stack[stack.length - 1]
  const segment = (frame) => (frame.array ? String(frame.index) : frame.key)

  function currentPath() {
    const path = stack.map(segment).filter((part) => part !== null)
    if (stack.length === 0 && key !== null) path.push(key)
    return path
  }

  // `name:` or `'name':` is a key only right after `{` or `,` in an object.
  function takeKey(name) {
    const frame = top()
    if (!frame || frame.array || (previous !== '{' && previous !== ',')) return false
    let j = i
    while (/\s/.test(source[j] ?? '')) j++
    if (source[j] !== ':') return false
    frame.key = name
    return true
  }

  function readString(quote) {
    const start = line
    let value = ''
    let dynamic = false
    i++
    while (i < source.length && source[i] !== quote) {
      const char = source[i]
      if (char === '\\') {
        const next = source[i + 1]
        const hex =
          /^\\u\{([\da-f]+)\}/i.exec(source.slice(i, i + 12)) ??
          /^\\u([\da-f]{4})/i.exec(source.slice(i, i + 6)) ??
          /^\\x([\da-f]{2})/i.exec(source.slice(i, i + 4))
        if (hex) {
          value += String.fromCodePoint(parseInt(hex[1], 16))
          i += hex[0].length
          continue
        }
        if (next === '\n') line++
        else value += ESCAPES[next] ?? next
        i += 2
        continue
      }
      if (quote === '`' && char === '$' && source[i + 1] === '{') {
        dynamic = true
        let depth = 1
        let j = i + 2
        while (j < source.length && depth > 0) {
          if (source[j] === '{') depth++
          if (source[j] === '}') depth--
          j++
        }
        value += source.slice(i, j)
        line += source.slice(i, j).split('\n').length - 1
        i = j
        continue
      }
      if (char === '\n') line++
      value += char
      i++
    }
    i++
    return { value, line: start, dynamic }
  }

  while (i < source.length) {
    const char = source[i]
    if (char === '\n') line++
    if (/\s/.test(char)) {
      i++
      continue
    }
    if (source.startsWith('//', i)) {
      while (i < source.length && source[i] !== '\n') i++
      continue
    }
    if (source.startsWith('/*', i)) {
      const end = source.indexOf('*/', i + 2)
      const stop = end === -1 ? source.length : end + 2
      line += source.slice(i, stop).split('\n').length - 1
      i = stop
      continue
    }
    if (char === '/' && BEFORE_REGEX.has(previous)) {
      let inClass = false
      i++
      while (i < source.length && source[i] !== '\n' && (inClass || source[i] !== '/')) {
        if (source[i] === '\\') i++
        else if (source[i] === '[') inClass = true
        else if (source[i] === ']') inClass = false
        i++
      }
      i++
      previous = 'regex'
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      const string = readString(char)
      if (!takeKey(string.value)) {
        entries.push({ path: currentPath(), value: string.value, line: string.line })
      }
      previous = 'string'
      continue
    }
    if (IDENT_START.test(char)) {
      const start = i
      while (i < source.length && IDENT.test(source[i])) i++
      const name = source.slice(start, i)
      if (!takeKey(name)) {
        // `const months = [` names the array that follows.
        if (stack.length === 0 && /^(const|let|var)$/.test(previous)) key = name
      }
      previous = name
      continue
    }
    if (char === '{' || char === '[') {
      if (stack.length === 0 && key !== null) stack.push({ array: false, key, index: 0, root: true })
      stack.push({ array: char === '[', key: null, index: 0 })
    } else if (char === '}' || char === ']') {
      stack.pop()
      if (top()?.root) {
        stack.pop()
        key = null
      }
    } else if (char === ',' && top()) {
      top().index++
      if (!top().array) top().key = null
    }
    previous = char
    i++
  }
  return entries
}
