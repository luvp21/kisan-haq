# Kisan Haq

Voice-first web app for Indian farmers. Hackathon: Scaler x Wispr Flow, Round 2.
Deadline: 30 Nov 2026, 11:59 pm IST. One submission only.

Read `docs/SPEC.md` (what to build) and `docs/PLAN.md` (order and time boxes) before coding.

## Priority
1. Crop damage report by voice, end to end. This is the product.
2. `docker compose up` works with no `.env` and no keys.
3. README, tests, demo readiness.
4. Scheme finder, only after 1 to 3 pass.

## Stack
Next.js (App Router), TypeScript strict, plain CSS in `app/globals.css`.
Browser Web Speech API for speech in and out. Gemini on the server only, optional.
No database, no login. localStorage for saved reports.

## Layout
- `app/` pages and API routes
- `lib/` pure logic: dialog state machine, extraction, validation, redaction
- `lib/speech/` speech adapter (browser APIs only here)
- `lib/i18n/` strings for hi, gu, en
- `data/` JSON data
- `tests/` unit tests for `lib/`

## Rules
- The dialog is a state machine in code. The LLM only extracts fields.
- A rule-based extractor must handle the demo sentences with no API key.
- Validate every LLM response. Unknown fields stay null. Never guess.
- No report without an explicit spoken or tapped yes.
- Never request Aadhaar, bank details, OTP, PIN or password.
- Never invent scheme rules, amounts, links or dates.
- Keys stay server-side. Never commit `.env`.
- Keep dependencies minimal. Ask before adding one.

## Working style
- Work through `docs/PLAN.md` one step at a time. After each step run
  `npm test` and `npm run build`, then commit with a short message.
- If a step runs over its time box, cut scope and say what was cut.
- Report untested behaviour as untested.

## Commands
`npm run dev`, `npm test`, `npm run build`, `docker compose up --build`
