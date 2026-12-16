# Lexicon artifact

The shareable, in-Claude version of Lexicon. It runs on claude.ai and asks
Claude **on the viewer's own plan** (the artifact `sample` capability): no API
key, no server, no cost to the author. Read aloud (`tts`), dictation and
desktop install light up where the viewer's app offers them.

- `src/index.html`: the page.
- `build.mjs`: copies the page plus the shared brain (`shared/brain/prompts.js`
  as `brain.js`, `shared/brain/lexicon.json`) and `shared/design/tokens.css`
  into `dist/`, unchanged, so the artifact and the mod run the same files.
- `test/e2e.mjs`: headless Chromium test with Claude mocked by the saved eval
  answers in `shared/brain/evals/sample-outputs/`.

```
node artifact/build.mjs
node artifact/test/e2e.mjs --shots /tmp/shots
node --test shared/brain/*.test.mjs
```

Publish `dist/` as the artifact's files (index.html, brain.js, lexicon.json,
tokens.css) with capabilities `sample`, `tts`, `dictation`, `desktop`.
