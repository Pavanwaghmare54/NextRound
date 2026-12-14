# LiveKit interview services

The web app uses this Node service to issue candidate tokens and dispatch the
`nextround-interviewer` LiveKit Agent. The agent uses Gemini Live for realtime
voice and the Salesforce question bank in `../../agent/question_bank.json`.
See the project [README](../../README.md) for local and production setup.

Keep `.env` local. The web app never receives the Gemini or LiveKit API secrets.
