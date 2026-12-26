#!/usr/bin/env node
import { relative } from 'node:path'
import { parseArgs } from 'node:util'
import { checkFile, findFiles } from '../src/index.js'

const HELP = `Usage: locale-proof [options] <file or folder> ...

Options:
  --base <locale>   language to compare with (default: en)
  --rule <name>     only report this rule, can be repeated
  --json            print the problems as JSON
  --strict          fail on warnings too
  -h, --help        show this help`

function fail(message) {
  console.error(message)
  process.exit(2)
}

function readArgs() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        base: { type: 'string', default: 'en' },
        rule: { type: 'string', multiple: true },
        json: { type: 'boolean' },
        strict: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    })
  } catch (error) {
    return fail(`${error.message}\n\n${HELP}`)
  }
}

function listFiles(targets) {
  try {
    return [...new Set(targets.flatMap(findFiles))]
  } catch (error) {
    return fail(`Cannot read ${error.path}`)
  }
}

const { values, positionals } = readArgs()
if (values.help) {
  console.log(HELP)
  process.exit(0)
}
if (positionals.length === 0) fail(HELP)

const files = listFiles(positionals)
const problems = files
  .flatMap((file) => checkFile(file, { base: values.base }))
  .filter((problem) => !values.rule || values.rule.includes(problem.rule))
const errors = problems.filter((problem) => problem.level === 'error').length

if (values.json) {
  console.log(JSON.stringify(problems, null, 2))
} else {
  for (const [file, list] of Map.groupBy(problems, (problem) => problem.file)) {
    console.log(`\n${relative(process.cwd(), file)} (${list[0].locale ?? 'unknown language'})`)
    for (const { line, level, path, message, rule } of list) {
      console.log(`  ${line}  ${level}  ${path}: ${message}  [${rule}]`)
    }
  }
  console.log(`\n${files.length} files checked, ${errors} errors, ${problems.length - errors} warnings`)
}
process.exitCode = errors > 0 || (values.strict && problems.length > 0) ? 1 : 0
