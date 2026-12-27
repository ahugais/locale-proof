import { readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { localeOf } from './locale.js'
import { parsePo } from './parse-po.js'
import { parseYaml } from './parse-yaml.js'
import { parse } from './parse.js'
import { calendar } from './rules/calendar.js'
import { compare } from './rules/compare.js'
import { letters } from './rules/letters.js'
import { plural } from './rules/plural.js'

export { localeOf, parse }

const EXTENSIONS = new Set(['.json', '.js', '.mjs', '.cjs', '.ts', '.mts', '.yml', '.yaml', '.po'])
const FORMATS = { '.json': 'json', '.yml': 'yaml', '.yaml': 'yaml', '.po': 'po' }
const SKIP = new Set(['node_modules', '.git', 'dist'])

/** Lists the translation files in a folder. A single file is returned as it is. */
export function findFiles(target) {
  if (!statSync(target).isDirectory()) return [target]
  return readdirSync(target, { withFileTypes: true })
    .flatMap((item) => {
      if (SKIP.has(item.name)) return []
      const path = join(target, item.name)
      if (item.isDirectory()) return findFiles(path)
      return item.isFile() && EXTENSIONS.has(extname(path)) && localeOf(path) ? [path] : []
    })
    .sort()
}

function read(source, format) {
  if (format === 'po') return parsePo(source)
  return { entries: format === 'yaml' ? parseYaml(source) : parse(source), base: null }
}

// Every language is compared with the same file, so the last one read is kept.
let lastBase = {}

function readBaseText(source, format) {
  if (lastBase.source !== source || lastBase.format !== format) {
    lastBase = { source, format, entries: read(source, format).entries }
  }
  return lastBase.entries
}

/**
 * Checks the text of one file. `base` is the text of the same file in the base
 * language, `format` is json, code, yaml or po.
 */
export function checkSource(source, { locale = null, base = null, format = 'json' } = {}) {
  const input = read(source, format)
  if (base !== null) {
    // Some PO files use an id such as "menu.title" in place of the original
    // text, so the text of the base language comes last and wins.
    input.base = [...(input.base ?? []), ...readBaseText(base, format)]
  }
  return [calendar, letters, plural, compare]
    .flatMap((rule) => rule({ ...input, locale, format }))
    .sort((a, b) => a.line - b.line)
}

function readBase(file, wanted) {
  const name = basename(file)
  const extension = extname(name)
  const prefix = name.split('.').slice(0, -2)
  for (const tag of [wanted, 'en', 'en-US', 'en_US', 'enUS']) {
    for (const path of [
      join(dirname(file), [...prefix, tag].join('.') + extension),
      join(dirname(dirname(file)), tag, name),
    ]) {
      if (path === file) return null
      try {
        return readFileSync(path, 'utf8')
      } catch {
        // Not this layout, try the next one.
      }
    }
  }
  return null
}

/** Checks one file and finds its base language file by itself. */
export function checkFile(file, { base = 'en' } = {}) {
  const locale = localeOf(file)
  const format = FORMATS[extname(file)] ?? 'code'
  return checkSource(readFileSync(file, 'utf8'), {
    locale,
    base: readBase(file, base),
    format,
  }).map((problem) => ({ file, locale, ...problem, path: problem.path.join('.') }))
}
