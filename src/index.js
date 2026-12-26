import { readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { localeOf } from './locale.js'
import { parse } from './parse.js'
import { calendar } from './rules/calendar.js'
import { compare } from './rules/compare.js'
import { letters } from './rules/letters.js'
import { plural } from './rules/plural.js'

export { localeOf, parse }

const EXTENSIONS = new Set(['.json', '.js', '.mjs', '.cjs', '.ts', '.mts'])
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

/** Checks the text of one file. `base` is the text of the same file in the base language. */
export function checkSource(source, { locale = null, base = null, isCode = false } = {}) {
  const input = {
    entries: parse(source),
    locale,
    base: base === null ? null : parse(base),
    isCode,
  }
  return [calendar, letters, plural, compare]
    .flatMap((rule) => rule(input))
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
  return checkSource(readFileSync(file, 'utf8'), {
    locale,
    base: readBase(file, base),
    isCode: extname(file) !== '.json',
  }).map((problem) => ({ file, locale, ...problem, path: problem.path.join('.') }))
}
