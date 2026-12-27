import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkSource } from '../src/index.js'
import { distance } from '../src/rules/calendar.js'
import { placeholders } from '../src/rules/compare.js'

const check = (value, options) =>
  checkSource(JSON.stringify(value), options).map((p) => [p.path.join('.'), p.rule])

const french =
  'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ')

test('accepts correct month names', () => {
  assert.deepEqual(check({ months: french }, { locale: 'fr' }), [])
})

test('finds a month in the wrong place', () => {
  const months = french.with(5, 'juillet').with(6, 'juin')
  assert.deepEqual(check({ months }, { locale: 'fr' }), [
    ['months.5', 'calendar-order'],
    ['months.6', 'calendar-order'],
  ])
})

test('finds a misspelled month', () => {
  assert.deepEqual(check({ months: french.with(8, 'septembe') }, { locale: 'fr' }), [
    ['months.8', 'calendar-spelling'],
  ])
})

test('accepts a week that starts on Monday', () => {
  const days = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
  assert.deepEqual(check({ days }, { locale: 'fr' }), [])
})

test('accepts short forms that are cut at another letter', () => {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']
  assert.deepEqual(check({ months }, { locale: 'en' }), [])
})

test('ignores lists that are not months at all', () => {
  assert.deepEqual(check({ list: 'a b c d e f g h i j k l'.split(' ') }, { locale: 'fr' }), [])
})

test('finds a Latin letter inside a Cyrillic word', () => {
  assert.deepEqual(check({ a: 'филт\u0065ра', b: 'филтера' }, { locale: 'sr' }), [
    ['a', 'mixed-script'],
  ])
})

test('ignores markup and placeholders next to Cyrillic text', () => {
  assert.deepEqual(check({ a: '<b>{{name}}</b>а %sб' }, { locale: 'ru' }), [])
})

test('finds Persian letters in Arabic and the reverse', () => {
  assert.deepEqual(check({ a: 'عربی' }, { locale: 'ar' }), [['a', 'wrong-letter-form']])
  assert.deepEqual(check({ a: 'فارسي' }, { locale: 'fa' }), [['a', 'wrong-letter-form']])
})

test('allows zero-width spaces only where the language needs them', () => {
  const text = { a: 'x\u200by' }
  assert.deepEqual(check(text, { locale: 'km' }), [])
  assert.deepEqual(check(text, { locale: 'fr' }), [['a', 'invisible-character']])
})

test('finds a translated placeholder name', () => {
  const base = JSON.stringify({ a: 'No {{label}} selected' })
  const [problem] = checkSource(JSON.stringify({ a: 'Nessuna {{etichetta}}' }), { base })
  assert.equal(problem.level, 'error')
  assert.match(problem.message, /uses \{etichetta\}.*it has \{label\}/)
})

test('warns about a lost placeholder', () => {
  const base = JSON.stringify({ a: '{count} files' })
  const [problem] = checkSource(JSON.stringify({ a: 'fichiers' }), { base })
  assert.equal(problem.level, 'warning')
})

test('compares files that name the exported object differently', () => {
  const found = checkSource("export const it = { a: '{x}' }", {
    base: "export const en = { a: '{y}' }",
    format: 'code',
  })
  assert.equal(found.length, 1)
})

test('finds opposite buttons with the same text', () => {
  const base = JSON.stringify({ zoomIn: 'Zoom in', zoomOut: 'Zoom out' })
  assert.deepEqual(check({ zoomIn: 'Zoom', zoomOut: 'Zoom' }, { base }), [
    ['zoomOut', 'same-as-opposite'],
  ])
})

test('finds translated plural keywords', () => {
  assert.deepEqual(check({ a: '{n, plural, un {# usuari} altre {# usuaris}}' }), [
    ['a', 'plural-form'],
  ])
  assert.deepEqual(check({ a: '{n, plural, one {# user}}' }), [['a', 'plural-form']])
  assert.deepEqual(check({ a: '{n, plural, offset:1 =0 {none} one {{x} b} other {# c}}' }), [])
})

test('finds translated commas and a select without other', () => {
  assert.deepEqual(check({ a: '{n، plural، other {# x}}' }), [['a', 'plural-form']])
  assert.deepEqual(check({ a: '{g, select, male {x} female {y}}' }), [['a', 'plural-form']])
  assert.deepEqual(check({ a: '{g, select, male {x} other {y}}', b: 'a، {n}، b' }), [])
})

test('reads placeholders but not the text inside plurals', () => {
  assert.deepEqual([...placeholders('{{ a }} {b, plural, other {{c}}} %2$s 50% off')], ['{a}', '{b}', '%s'])
})

test('counts the edits between two words', () => {
  assert.equal(distance('kitten', 'sitting'), 3)
  assert.equal(distance('', 'abc'), 3)
})

test('reads Python and Symfony placeholders', () => {
  assert.deepEqual([...placeholders('%(name)s %count% 5% of 10%')], ['%(name)s', '%count%'])
})

test('compares YAML files with a language at the top', () => {
  const options = { format: 'yaml', locale: 'fr', base: 'en:\n  hi: "Hi %{name}"' }
  assert.equal(checkSource('fr:\n  hi: "Salut %{nom}"', options).length, 1)
  assert.equal(checkSource('fr:\n  hi: "Salut %{name}"', options).length, 0)
})

test('compares each PO entry with its original', () => {
  const source = `msgid ""
msgstr "Language: it\\n"

msgid "Hi %(name)s"
msgstr "Ciao %(nome)s"

#, fuzzy
msgid "Bye %s"
msgstr "Ciao"

msgid "%d file"
msgid_plural "%d files"
msgstr[0] "un file"
msgstr[1] "%d file"
`
  const found = checkSource(source, { format: 'po', locale: 'it' })
  assert.deepEqual(found.map((p) => [p.rule, p.line]), [['placeholder', 5]])
})

test('leaves date patterns and singular forms alone', () => {
  assert.deepEqual([...placeholders('%d.%m.%Y %H.%M')], [])
  const base = '{"file_one": "a file", "file": "a file"}'
  const found = checkSource('{"file_one": "{n} fil", "file": "{n} fil"}', { locale: 'da', base })
  assert.deepEqual(found.map((p) => p.path.join('.')), ['file'])
})

test('does not read Python placeholders as letters', () => {
  assert.deepEqual(checkSource('{"a": "%(link)sвлезте%(end)s"}', { locale: 'bg' }), [])
})

test('uses the English PO file when entries have an id', () => {
  const options = { format: 'po', locale: 'cs', base: 'msgid "a.title"\nmsgstr "{site} Admin"' }
  assert.deepEqual(checkSource('msgid "a.title"\nmsgstr "Web {site}"', options), [])
  assert.equal(checkSource('msgid "a.title"\nmsgstr "Web {web}"', options).length, 1)
})
