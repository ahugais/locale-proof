import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from '../src/parse.js'

const flat = (source) => parse(source).map((e) => [e.path.join('.'), e.value, e.line])

test('reads nested JSON with paths and line numbers', () => {
  assert.deepEqual(flat('{\n "a": {"b": "x"},\n "days": ["Sun", "Mon"]\n}'), [
    ['a.b', 'x', 2],
    ['days.0', 'Sun', 3],
    ['days.1', 'Mon', 3],
  ])
})

test('reads a TS module without running it', () => {
  const source = `import type { L } from './x'
const ar: L = {
  // a comment with 'quotes'
  open: 'فتح',
  'close-all': "It\\'s \\u0041",
  match: /['"]/g,
  label: (n) => \`\${n} files\`,
}
export default ar`
  assert.deepEqual(flat(source).slice(1), [
    ['ar.open', 'فتح', 4],
    ['ar.close-all', "It's A", 5],
    ['ar.label', '${n} files', 7],
  ])
})

test('names top-level arrays after their variable', () => {
  assert.deepEqual(flat("const months = ['Jan', 'Feb']\nconst x = 1"), [
    ['months.0', 'Jan', 1],
    ['months.1', 'Feb', 1],
  ])
})

test('does not take a ternary for a key', () => {
  assert.deepEqual(flat("const a = { b: n ? 'one' : 'many' }"), [
    ['a.b', 'one', 1],
    ['a.b', 'many', 1],
  ])
})
