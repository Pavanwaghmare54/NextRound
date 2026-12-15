# LiveKit interview services

The web app uses this Node service to issue candidate tokens and dispatch the
`nextround-interviewer` LiveKit Agent. The agent uses Gemini Live to generate
Salesforce developer interview questions and coding tasks at runtime.
See the project [README](../../README.md) for local and production setup.

Michael asks 10–15 distinct spoken questions, then opens one randomly selected trigger, 
Apex, SOQL, LWC, or JavaScript exercise in the editor. Gemini generates the
questions and exercise from the candidate's level, focus, and answers.

Keep `.env` local. The web app never receives the Gemini or LiveKit API secrets.
