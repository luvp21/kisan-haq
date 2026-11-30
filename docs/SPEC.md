# Spec

## Pitch
A farmer whose crop is damaged speaks what happened. Kisan Haq asks for what is
missing, reads it back, takes corrections and produces a report to submit.
Theme: Public infrastructure and civic services.

## Core flow
1. Pick language: Hindi, Gujarati or English.
2. Tap the mic. Farmer: "Kal baarish se do bigha kapas kharab ho gaya."
3. Extract: crop, cause, damage date, area, area unit.
4. Ask one question at a time for what is missing, in this order:
   crop, cause, date, time, area, unit, village, survey number, insured (yes/no/unsure).
5. Confirm relative dates with the exact calendar date.
6. Read the report back. "Nahi, teen bigha" changes only the area, then read back again.
7. Only "haan" or the Confirm button creates the report.
8. Report screen: all fields, created time, photo checklist, print and share buttons.
9. If insured under PMFBY and damage is local: show time left in the 72 hour window
   and tell the farmer to report through the Crop Insurance app or helpline 14447,
   and to verify coverage with the insurer. The app does not file claims.

## Voice behaviour
- States shown: idle, listening, thinking, speaking, error.
- Show the transcript. Questions are short and spoken aloud.
- Commands: repeat, go back, change, start again.
- Never ask again for a known field.
- Do not listen while speaking.

## Failures
| Case | Behaviour |
|---|---|
| Silence or noise | Ask again. After two failures offer typing. |
| Low confidence | Repeat the value and ask yes or no. |
| Mixed language | Accept it. Keep local crop names. |
| Unknown unit | Ask. Never convert bigha. |
| Future date | Ask again. |
| Over 72 hours | Say it may be late, advise contacting the insurer now. |
| Mic denied or unsupported browser | Explain once, switch to typing. |
| No internet or API failure | Keep answers, use rule-based extraction. |
| No Gujarati voice on device | Show large text. |

## Privacy
Redact long ID-like digit runs before storage or LLM calls, except the survey
number field. Say that browser speech recognition may send audio to its provider.
Provide "Delete my data".

## Stretch: scheme finder
Uses `data/schemes.json`. Only entries with `verified: true` may produce
"may qualify". Others are listed as "Not yet verified" with no claims.

## Acceptance tests
1. The demo sentence fills crop, cause, date, area and unit.
2. A spoken correction changes only that field.
3. No report without confirmation.
4. Typed input completes the whole flow.
5. App loads with no `.env` and shows "key not set" for AI extraction.
