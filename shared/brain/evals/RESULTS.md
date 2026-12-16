# Eval results

There is no API key in this container, so the model was simulated. For four
cases (`angry-dev-bug`, `spanish-vent`, `swearing-at-ai`, `long-rambling`),
Claude was given the exact string each builder produces (saved as
`sample-outputs/<case>.read.prompt.txt` and `<case>.weave.prompt.txt`) and
answered it strictly as the model would. Raw answers are in
`sample-outputs/<case>.read.txt` and `<case>.weave.txt`.

`node shared/brain/evals/run.mjs` streams each answer through the real
parsers in random 1 to 40 character chunks and checks it against
`cases.json`. It also regenerates the prompt files.

## Final run: 69/69 checks pass

Read, per case: read line first with goal/vibe/gaps; 10 to 14 words; 3+
kinds; 3+ families; 2+ collaboration terms; every card has def/why/ex; short
defs; enough "good" terms; no "bad" terms; no moralizing about tone; Spanish
defs for the Spanish case.

| Case | Words | Good terms hit (needed) |
| --- | --- | --- |
| angry-dev-bug | 13 | 12 (4) |
| spanish-vent | 14 | 11 (4) |
| swearing-at-ai | 12 | 8 (4) |
| long-rambling | 13 | 12 (4) |

Weave, per case: streams without the separator or meta ever showing; meta
parses; length within budget; every must-keep fact survives; every picked
word used or listed as skipped; no unpicked suggested term slipped in;
insults at the AI removed.

Caveat: these outputs were written by the same model that wrote the prompts,
so they show the prompts are followable and the parsers hold, not how
Haiku or Sonnet behave at low effort. Rerun `run.mjs` against real outputs
once a key is available.

## What the first pass revealed, and what changed

1. **Weaves ran long.** The first Spanish weave was 93 words for a 50-word
   vent, the first bug-fix weave 88 for 54 (`angry-dev-bug.weave.v1.txt`).
   With four picked words, the model added each word next to the phrase it
   names instead of in place of it, and the acceptance-criteria line blew the
   ±30% budget. Change: the length rule now says each picked word must
   *replace* the loose phrase it names, and a closing criteria line may add
   up to 25 words on top of the budget. Second pass: 80 (incl. criteria) and
   54 words.
2. **Unpicked jargon crept in.** The v1 bug-fix weave used "regression" as a
   standalone word although only "regression test" was picked. Change: new
   rule 5, "the picked words are the only new vocabulary".
3. **Swearing.** The old rule lumped all swearing with insults. Change: insults
   at the AI or people go; swearing that isn't aimed at anyone may stay as
   voice; anger becomes a firm, specific instruction; never apologize for
   them.
4. **Runner fix.** Matching a pick to a card now prefers an exact term match
   ("regression test" was matching the "regression" card).

Nothing in the Read outputs needed a prompt change: the collaboration
floor, kind/family mix and "name the thing they're circling" rule all
produced on-target cards, and the swearing case got scope/literalness terms
with no tone advice.
