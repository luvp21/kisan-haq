# Kisan Haq

Voice-first crop damage reporting for Indian farmers. A farmer describes the
damage by speaking or typing. The app asks only for what is missing, reads the
answers back, and creates a report only after an explicit yes.

**Status: crop damage report flow built. Voice, report screen, optional AI
extraction and Hindi/Gujarati strings are in. Not yet tested by voice on a real
phone. See "Not built" below.**

## Run

With Docker (no `.env` needed):

```bash
docker compose up --build
```

Open http://localhost:3000. The page shows "AI extraction: key not set" and the
built-in rules run.

Local development:

```bash
npm install
npm run dev
```

## Environment

Copy `.env.example` to `.env` to enable optional AI extraction. Never commit `.env`.

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | No | Enables AI extraction on the server. Without it the rules run alone. |
| `GEMINI_MODEL` | No | Gemini model ID. Defaults to `gemini-2.5-flash`. Check the current ID at https://ai.google.dev/gemini-api/docs/models before a demo. |

## How it works

1. Choose English, Hindi or Gujarati. Tap "Speak your answers" or "Type your answers".
2. The app asks one question at a time: crop, cause, damage date, time, area,
   unit, village, survey number, insured (PMFBY).
3. Rule-based extraction reads each answer first. Hindi, Gujarati and English
   words work, including "kal", "parso", "do bigha" and "dedh bigha".
4. The app reads the report back. "Nahi, teen bigha" changes only the area.
5. Only "haan" or the Confirm button creates the report.
6. The report screen shows all fields, the photo checklist, print and share.
   If the farmer is insured, it also shows the 72 hour window and tells the
   farmer to report through the Crop Insurance app or helpline 14447.

## Design

- The dialog is a state machine in `lib/dialog/machine.ts`. It is a pure
  reducer. Neither the rules nor the model decide the next step.
- `lib/extract/` is the rule-based extractor. It works offline.
- `lib/llm/` is optional Gemini extraction. It runs on the server only
  (`app/api/extract`). The model response is validated on the server and again
  in the browser. Unknown or invalid values are dropped, so they stay null.
- `lib/speech/adapter.ts` is the only module that uses the Web Speech API.
- `lib/i18n/` holds the English, Hindi and Gujarati strings.
- Reports are saved only in this browser's `localStorage`. Nothing is stored
  on the server. "Delete my data" removes them (tap twice).

## Privacy

- Long digit runs (8 or more) are redacted from free text before storage and
  before any text goes to the AI service. Survey numbers are not redacted.
- The app never asks for Aadhaar, bank details, OTP, PIN or password.
- Browser speech recognition may send your voice to the browser's speech
  provider. The app itself keeps nothing on a server.
- AI extraction sends the redacted answer text to Google's Gemini API when a
  key is set.

## Tests

```bash
npm test     # unit tests for lib/ (dialog, extraction, redaction, window, storage, validation)
npm run build
```

## Not built (cut for time)

- Low-confidence confirmation ("did you mean X?"). Unclear answers ask again.
- Voice is not tested by voice on a real phone. Only unit tests and a build
  check were run. Chrome on Android or desktop is the target.
- Native speaker check of the Hindi and Gujarati wording.
- Large-text fallback when the device has no Gujarati or Hindi voice.
- Docker build was not run on this machine because the Docker daemon is not
  running. The same steps (clean clone, `npm ci`, `npm run build`, standalone
  server with no `.env`) were run and pass.
- Scheme finder. `data/schemes.json` has no verified entries, so nothing is
  shown for schemes.

## Limits

The app prepares a report. It does not file or approve claims, and does not
decide eligibility.
