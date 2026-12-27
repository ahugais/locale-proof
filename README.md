# locale-proof

Finds mistakes in translation files that are easy to miss in review, because the reviewer rarely speaks the language.

```
$ npx github:ahugais/locale-proof src/locales

src/locales/it.json (it)
  12  error  table.empty: uses {etichetta}, which the base text does not have (it has {label})  [placeholder]
src/locales/sr.json (sr)
  40  error  filter.none: "филтeра" has the Latin letter e inside a Cyrillic word  [mixed-script]

24 files checked, 2 errors, 0 warnings
```

It has no dependencies and works with JSON, YAML, PO, JS and TS files. Files are read as text and never run, so it is safe to use on code you don't trust.

## What it checks

| Rule | Finds |
| :-- | :-- |
| `calendar-order` | Months or weekdays in the wrong place |
| `calendar-spelling` | Month or weekday names that are a letter or two off |
| `placeholder` | Placeholders that were lost, renamed or translated |
| `plural-form` | ICU plurals with translated keywords or no `other` form |
| `same-as-opposite` | Pairs like zoom in and zoom out that got the same text |
| `mixed-script` | Latin letters hidden inside Cyrillic or Greek words |
| `wrong-letter-form` | Persian letters in Arabic text, or Arabic letters in Persian and Urdu |
| `invisible-character` | Zero-width spaces, soft hyphens and lost letters |
| `broken-encoding` | Text saved with the wrong encoding |

Month and weekday names are compared with the Unicode data that comes with Node. The placeholder and opposite checks compare each file with the English one next to it. In a PO file the original text is already there.

## Options

```
--base <locale>   language to compare with (default: en)
--rule <name>     only report this rule, can be repeated
--json            print the problems as JSON
--strict          fail on warnings too
```

The exit code is 1 when there is an error, so it can run in CI.

The language comes from the file or folder name: `pt-BR.json`, `ptBR.ts`, `messages.pt.json` and `pt/common.json` all work.

## Limits

- A warning is a reason to look, not proof. Some spellings are correct in one country and unusual in another.
- It can't tell whether a translation is good, only whether something looks broken.
- YAML anchors and tags are skipped.

## Use it from code

```js
import { checkFile, checkSource } from 'locale-proof'

checkFile('locales/fr.json')
checkSource('{"hi": "Salut {nom}"}', { locale: 'fr', base: '{"hi": "Hi {name}"}' })
```

## License

MIT
