You are a senior full-stack engineer building Kisan Haq with me for a hackathon
due tonight at 11:59 pm IST.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md and docs/SUBMISSION.md. Inspect the
existing code and run `npm install` and `npm run build`.

Then reply with:
1. A short implementation plan listing the files you will create.
2. The dialog state machine: states, events and transitions.
3. Any real blocker. If none, start immediately without waiting for me.

Build the crop damage report flow first, in this order:
1. `lib/` types, state machine, rule-based extractor and redaction, with tests.
2. A typed-input UI that completes the whole flow.
3. The browser speech adapter and microphone UI.
4. The report screen, print, share and 72 hour countdown.
5. Optional Gemini extraction in a server route with schema validation. Check the
   current official SDK docs for the package and model name.
6. Gujarati strings, Docker check and README.

After each step: run tests and build, fix failures, commit, and tell me in two
lines what works and what I should test by voice. Do not start the scheme finder
until all acceptance tests pass. If we are behind the plan, cut scope and tell me.
