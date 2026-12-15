# LiveKit interview services

The web app uses this Node service to issue candidate tokens and dispatch the
`nextround-interviewer` LiveKit Agent. The agent uses Gemini Live for realtime
voice and the Salesforce question bank in `../../agent/question_bank.json`.
See the project [README](../../README.md) for local and production setup.

Michael's spoken interview questions are generated from the instructions in
`agent.ts` and adapt to the candidate's answers. The question bank supplies
editor-based coding exercises; a varied set is selected for each interview.

Keep `.env` local. The web app never receives the Gemini or LiveKit API secrets.
