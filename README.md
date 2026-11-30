# Kisan Haq

Voice-first crop damage reporting for Indian farmers.

**Status: starter skeleton. The voice flow is not built yet.**

## Run
```bash
docker compose up --build
```
Open http://localhost:3000. No keys are needed to start.

## Local development
```bash
npm install
npm run dev
```

## Environment
Copy `.env.example` to `.env` to enable optional AI extraction.

## Build with Claude Code
Run `claude` in this folder and paste the contents of `STARTER_PROMPT.md`.

## Limits
The app prepares a report. It does not file or approve claims or decide eligibility.
