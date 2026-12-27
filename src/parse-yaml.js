// Reads the strings in a YAML translation file. This covers what translation
// files use: nested keys, lists, quoted and plain text, and `|` or `>` blocks.
// Anchors, tags and other rare features are skipped rather than guessed.

const ESCAPES = { n: '\n', t: '\t', r: '\r', 0: '\0', e: '\x1b' }

function unquote(text) {
  if (text[0] === "'") return text.slice(1, -1).replaceAll("''", "'")
  return text
    .slice(1, -1)
    .replace(/\\(?:x([\da-f]{2})|u([\da-f]{4})|U([\da-f]{8})|([\s\S]))/gi, (_, x, u, U, char) => {
      const code = x ?? u ?? U
      if (code) return String.fromCodePoint(parseInt(code, 16))
      return ESCAPES[char] ?? char
    })
}

/** Index just after the closing quote, or -1 when the string goes on. */
function quoteEnd(text) {
  const quote = text[0]
  for (let i = 1; i < text.length; i++) {
    if (quote === '"' && text[i] === '\\') i++
    else if (text[i] === quote) {
      if (quote === "'" && text[i + 1] === "'") i++
      else return i + 1
    }
  }
  return -1
}

const KEY = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s#'"[\]{},&*!|>%@`-][^#]*?|-?[\w.]+)\s*:(?=\s|$)/

const indentOf = (line) => line.length - line.trimStart().length

/** @returns {{ path: string[], value: string, line: number }[]} */
export function parseYaml(source) {
  const lines = source.replace(/^\ufeff/, '').split(/\r?\n/)
  const entries = []
  // Each level is a key or a list position, with the column it starts in.
  const stack = []

  const path = () => stack.map((level) => String(level.key))

  function readValue(text, i, indent) {
    const line = i + 1
    // `! 'text'` only says that the value is text.
    text = text.replace(/^!\s+/, '')
    if (text[0] === '"' || text[0] === "'") {
      let end = quoteEnd(text)
      while (end === -1 && i + 1 < lines.length) {
        const next = lines[++i].trim()
        text = next === '' ? `${text}\n` : `${text.trimEnd()} ${next}`
        end = quoteEnd(text)
      }
      if (end !== -1) entries.push({ path: path(), value: unquote(text.slice(0, end)), line })
      return i
    }
    const block = /^[|>][+-]?\d?[+-]?\s*(#.*)?$/.exec(text)
    if (block) {
      const found = []
      while (i + 1 < lines.length && (lines[i + 1].trim() === '' || indentOf(lines[i + 1]) > indent)) {
        found.push(lines[++i].trim())
      }
      entries.push({ path: path(), value: found.join(text[0] === '|' ? '\n' : ' ').trim(), line })
      return i
    }
    if (text[0] === '[') {
      while (!/\]\s*(#.*)?$/.test(text) && i + 1 < lines.length) text += ` ${lines[++i].trim()}`
      const items = text.slice(1, text.lastIndexOf(']')).match(/"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,\s][^,]*/g)
      items?.forEach((item, index) => {
        const value = /^['"]/.test(item) ? unquote(item) : item.trim()
        entries.push({ path: [...path(), String(index)], value, line })
      })
      return i
    }
    if (/^[&*!{[]/.test(text)) return i
    let value = text.replace(/\s+#.*$/, '')
    // Plain text can go on in deeper lines.
    while (i + 1 < lines.length && lines[i + 1].trim() !== '' && indentOf(lines[i + 1]) > indent) {
      const next = lines[i + 1].trim()
      if (next[0] === '#' || KEY.test(next)) break
      value += ` ${next}`
      i++
    }
    if (value !== '~' && value !== 'null') entries.push({ path: path(), value, line })
    return i
  }

  for (let i = 0; i < lines.length; i++) {
    let text = lines[i].trimEnd()
    if (/^(\s*(#.*)?|---.*|\.\.\.|%.*)$/.test(text)) continue
    let column = indentOf(text)
    text = text.trimStart()

    // `- - a` and `- key: value` open several levels on one line.
    while (/^-(\s|$)/.test(text)) {
      while (stack.length > 0 && stack.at(-1).column > column) stack.pop()
      const last = stack.at(-1)
      if (last?.list && last.column === column) last.key++
      else stack.push({ column, key: 0, list: true })
      const rest = text.slice(1).trimStart()
      column += text.length - rest.length
      text = rest
    }
    const key = KEY.exec(text)
    if (key) {
      while (stack.length > 0) {
        const last = stack.at(-1)
        // A list may start in the same column as the key above it.
        if (last.column > column || (last.column === column)) stack.pop()
        else break
      }
      const name = /^['"]/.test(key[1]) ? unquote(key[1]) : key[1]
      stack.push({ column, key: name, list: false })
      text = text.slice(key[0].length).trimStart()
    }
    if (text !== '' && text[0] !== '#') i = readValue(text, i, key ? column : column - 1)
  }
  return entries
}
