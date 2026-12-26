import assert from 'node:assert/strict'
import { test } from 'node:test'
import { localeOf } from '../src/locale.js'

test('finds the locale in common file layouts', () => {
  assert.equal(localeOf('lang/ar-EG.json'), 'ar-EG')
  assert.equal(localeOf('lang/pt_br.ts'), 'pt-BR')
  assert.equal(localeOf('locales/arDZ.ts'), 'ar-DZ')
  assert.equal(localeOf('messages.fr.json'), 'fr')
  assert.equal(localeOf('locales/zh-Hant/common.json'), 'zh-Hant')
})

test('returns null when there is no locale', () => {
  assert.equal(localeOf('src/index.js'), null)
})
