// Letters that look right on screen but break search, sorting and fonts.

const LATIN_IN_CYRILLIC = /^[aceiopxyjsABCEHIKMOPTXJS]+$/
const LATIN_IN_GREEK = /^[ovABEZHIKMNOPTYX]+$/
const INVISIBLE = {
  '\u200b': 'zero-width space',
  '\u2060': 'word joiner',
  '\ufeff': 'byte order mark',
  '\u00ad': 'soft hyphen',
  '\ufffd': 'replacement character (the original letter was lost)',
}

// These languages are written without spaces and use U+200B to allow line breaks.
const NEEDS_ZERO_WIDTH_SPACE = new Set(['km', 'lo', 'my', 'th'])

// Markup and placeholders are not words.
const stripCode = (text) =>
  text.replace(/<[^>]*>|\$?\{+[^{}]*\}+|%\([\w.]+\)[sdif]|%\w|&\w+;|https?:\/\/\S+/g, ' ')

const codePoint = (char) => `U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`

function mixedScript(word) {
  const latin = (word.match(/\p{Script=Latin}/gu) ?? []).join('')
  if (!latin) return null
  const script =
    /\p{Script=Cyrillic}/u.test(word) && LATIN_IN_CYRILLIC.test(latin)
      ? 'Cyrillic'
      : /\p{Script=Greek}/u.test(word) && LATIN_IN_GREEK.test(latin)
        ? 'Greek'
        : null
  if (!script) return null
  const plural = latin.length > 1 ? 's' : ''
  return `"${word}" has the Latin letter${plural} ${[...latin].join(', ')} inside a ${script} word`
}

function wrongForm(text, language) {
  if (language === 'ar') return { char: /[یک]/u.exec(text)?.[0], owner: 'Persian and Urdu' }
  if (language === 'fa' || language === 'ur') return { char: /[يك]/u.exec(text)?.[0], owner: 'Arabic' }
  return {}
}

export function letters({ entries, locale }) {
  const language = locale?.split('-')[0]
  const problems = []
  for (const entry of entries) {
    const add = (rule, level, message) => problems.push({ ...entry, rule, level, message })
    const text = stripCode(entry.value)

    for (const word of text.match(/[\p{L}\p{M}]+/gu) ?? []) {
      const message = mixedScript(word)
      if (message) add('mixed-script', 'error', message)
    }
    for (const [char, name] of Object.entries(INVISIBLE)) {
      if (char === '\u200b' && NEEDS_ZERO_WIDTH_SPACE.has(language)) continue
      if (entry.value.includes(char)) add('invisible-character', 'warning', `contains a ${name}`)
    }
    if (/[ÃÂ][\u0080-\u00bf]|â€/.test(entry.value)) {
      add('broken-encoding', 'error', `"${entry.value}" was saved with the wrong encoding`)
    }
    const { char, owner } = wrongForm(text, language)
    if (char) {
      add('wrong-letter-form', 'warning', `"${entry.value}" uses ${char} (${codePoint(char)}), which belongs to ${owner}`)
    }
  }
  return problems
}
