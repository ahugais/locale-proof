import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseYaml } from '../src/parse-yaml.js'

const flat = (source) => parseYaml(source).map((e) => [e.path.join('.'), e.value, e.line])

test('reads nested keys, comments and quotes', () => {
  const source = `---
# header
fr:
  hello: Bonjour # comment
  "on": 'l''heure'
  date:
    url: http://a.b/c#d
    tab: "a\\tb \\u00e9"
  empty:
  none: ~
  last: a: b
`
  assert.deepEqual(flat(source), [
    ['fr.hello', 'Bonjour', 4],
    ['fr.on', "l'heure", 5],
    ['fr.date.url', 'http://a.b/c#d', 7],
    ['fr.date.tab', 'a\tb é', 8],
    ['fr.last', 'a: b', 11],
  ])
})

test('reads lists in every layout', () => {
  assert.deepEqual(flat('a:\n- x\n- y\nb:\n  - z\nc: [one, "two, three"]\nd:\n  -\n  - q'), [
    ['a.0', 'x', 2],
    ['a.1', 'y', 3],
    ['b.0', 'z', 5],
    ['c.0', 'one', 6],
    ['c.1', 'two, three', 6],
    ['d.1', 'q', 9],
  ])
  assert.deepEqual(flat('- id: hi\n  text: Hallo\n- id: bye\n  text: Dag'), [
    ['0.id', 'hi', 1],
    ['0.text', 'Hallo', 2],
    ['1.id', 'bye', 3],
    ['1.text', 'Dag', 4],
  ])
})

test('reads text that spans lines', () => {
  assert.deepEqual(flat('a: |\n  one\n\n  two\nb: >-\n  three\n  four\nc: five\n  six\nd: "seven\n  eight"\ne: x'), [
    ['a', 'one\n\ntwo', 1],
    ['b', 'three four', 5],
    ['c', 'five six', 8],
    ['d', 'seven eight', 10],
    ['e', 'x', 12],
  ])
})

test('reads tagged text and lists over several lines', () => {
  assert.deepEqual(flat("a: ! 'x:'\nb:\n  [\n    ~,\n    \"one\",\n    two,\n  ]\nc: z"), [
    ['a', 'x:', 1],
    ['b.0', '~', 3],
    ['b.1', 'one', 3],
    ['b.2', 'two', 3],
    ['c', 'z', 8],
  ])
})
