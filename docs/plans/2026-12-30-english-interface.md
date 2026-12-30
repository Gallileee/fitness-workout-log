# The interface in English, next to Czech

The live demo is the first thing a visitor from abroad opens, and they couldn't read it.

## Done when

- Every text is in English when chosen: pages, dialogs, errors, import messages, notifications, what a screen reader says, plurals, dates and numbers. Workout types stay as they are in both.
- The language is found on its own (the browser's; `?lang=en` in a link wins), can be changed on the sign-in page and in Settings, and is kept. Whoever is signed in already stays with Czech.
- Changing it keeps the page, the focus and a running rest. In the demo it survives a reload.
- Those who use Czech don't download the English texts.
- A forgotten text fails a test.

## How

- **The Czech text is the key** (as in gettext): `t("Uložit")`, with the English in `lib/english.js`. The alternative, invented keys (`form.save`) with two catalogs, would have changed every test and hidden the texts from whoever reads a component. The price: changing a Czech sentence means changing its key, which the test points out, and one Czech text can't have two translations, so such a text needs two sentences.
- **No library.** The app needs a lookup, two plural rules and `Intl`: about 100 lines. react-i18next would be larger than all the texts.
- **One place renders again.** `App` has the language as the `key` of its screen, so nothing below has to know that the language can change, and memoized cards can't keep an old text. State in `App` (page, data, rest) stays.
- Constants made before the language is known hold the Czech text marked by `msg()`, and go through `t()` where they are shown.
- `src/i18n.test.js` reads the source as a syntax tree: a text in JSX, a spoken label or a Czech string that doesn't go through `t`, `msg`, `plural` or `rich` fails, and so does a missing, unused or incomplete translation.
