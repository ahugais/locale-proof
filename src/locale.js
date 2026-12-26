import { basename, dirname } from 'node:path'

function canonical(text) {
  // arDZ, ar_DZ and ar-dz all mean ar-DZ.
  const tag = text.replace(/^([a-z]{2,3})([A-Z]{2})$/, '$1-$2').replaceAll('_', '-')
  if (!/^[a-z]{2,3}(-[a-z]{4})?(-([a-z]{2}|\d{3}))?$/i.test(tag)) return null
  try {
    const [locale] = Intl.getCanonicalLocales(tag)
    // `src` is an old code for Sardinian (`sc`), but far more often a folder name.
    if (locale.split('-')[0] !== tag.split('-')[0].toLowerCase()) return null
    return Intl.DisplayNames.supportedLocalesOf(locale).length > 0 ? locale : null
  } catch {
    return null
  }
}

/** Works out the language from `ar-EG.json`, `messages.ar.json` or `ar/common.json`. */
export function localeOf(file) {
  const name = basename(file).replace(/\.[^.]+$/, '')
  const direct = canonical(name) ?? canonical(name.split('.').at(-1))
  if (direct) return direct
  // Some projects split a language into folders, like `ar/_lib/localize/index.ts`.
  let folder = dirname(file)
  for (let depth = 0; depth < 4; depth++) {
    const found = canonical(basename(folder))
    if (found) return found
    folder = dirname(folder)
  }
  return null
}
