// Reads a gettext PO file. Each entry holds the original text and its
// translation, so the original is returned as the base to compare with.

import { parse } from './parse.js'

/** @returns {{ entries: object[], base: object[] }} */
export function parsePo(source) {
  const entries = []
  const base = []
  let current = null
  let field = null

  function finish() {
    const done = current
    current = null
    field = null
    // The first entry has an empty msgid and holds the file's own settings.
    if (!done || done.fuzzy || !done.msgid?.value) return
    const key = done.msgctxt?.value ? `${done.msgctxt.value}|${done.msgid.value}` : done.msgid.value
    for (const [name, { value, line }] of Object.entries(done)) {
      if (!name.startsWith('msgstr') || value === '') continue
      const index = /\[(\d+)\]/.exec(name)?.[1]
      const path = index === undefined ? [key] : [key, index]
      // Languages may spell out "one file", so only the plural text is a fair base.
      const original = index === undefined ? done.msgid : done.msgid_plural
      entries.push({ path, value, line, plural: index !== undefined })
      base.push({ path, value: original?.value ?? done.msgid.value, line: done.msgid.line })
    }
  }

  source.split(/\r?\n/).forEach((text, i) => {
    if (/^#~/.test(text)) return
    if (/^\s*$/.test(text)) return finish()
    if (text[0] === '#') {
      if (current?.msgid) finish()
      current ??= {}
      if (/^#,.*\bfuzzy\b/.test(text)) current.fuzzy = true
      return
    }
    const match = /^(msgctxt|msgid_plural|msgid|msgstr(?:\[\d+\])?)?\s*(".*")\s*$/.exec(text)
    if (!match) return
    if (match[1]) {
      const starts = match[1] === 'msgctxt' || (match[1] === 'msgid' && !current?.msgctxt)
      if (starts && current?.msgid) finish()
      if (match[1] === 'msgid' && current?.msgid) finish()
      current ??= {}
      field = match[1]
      current[field] = { value: '', line: i + 1 }
    }
    if (current && field) current[field].value += parse(match[2])[0]?.value ?? ''
  })
  finish()
  return { entries, base }
}
