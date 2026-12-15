# NextRound

NextRound is an AI-powered Salesforce interview practice app. The frontend is a
React/Vite single-page app; a Node service creates LiveKit room tokens, and a
LiveKit Agent uses Gemini Live for the interview.

## Local development

Requirements: Node.js 22 or newer.

1. Install each app's dependencies:

   ```sh
   npm ci --prefix apps/web
   npm ci --prefix apps/token-server
   ```

2. Copy `apps/token-server/.env.example` to `apps/token-server/.env` and set
   your LiveKit project URL, API key, API secret, and Gemini API key. Keep this
   file private; it is ignored by Git.
3. In separate terminals, run the token server, the interviewer agent, and the
   frontend:

   ```sh
   npm run token-server
   npm run agent
   npm run dev
   ```

The token server listens on port 3001. For local web development, the frontend
uses `http://localhost:3001/api/token` unless `VITE_TOKEN_URL` is set.

## Production layout

- **Frontend:** GitHub Pages (`.github/workflows/pages.yml`)
- **Token API:** Render (`render.yaml`)
- **Voice agent:** LiveKit Cloud, using the root `Dockerfile`

GitHub Pages only hosts the static frontend; it cannot run the token API or
agent worker. Configure the Render service with `LIVEKIT_URL`,
`LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `ALLOWED_ORIGINS`. The allowed
origin should be the exact GitHub Pages origin, such as
`https://<owner>.github.io`.

Deploy the agent from the repository root with the LiveKit CLI:

```sh
lk cloud auth
lk agent create
```

The agent deployment receives `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and
`LIVEKIT_API_SECRET` from LiveKit Cloud. Add `GOOGLE_API_KEY` to the agent's
LiveKit Cloud secrets; do not commit it or put it in GitHub Actions variables.
Michael generates fresh spoken questions and one editor-based coding exercise
at runtime; the exercise language is randomly selected from Apex, SOQL, LWC,
and JavaScript.

After the Render service is deployed, set the GitHub Actions repository
**variable** `VITE_TOKEN_URL` to its full token endpoint, for example
`https://<service>.onrender.com/api/token`. In GitHub, enable Pages with
**Build and deployment → GitHub Actions**. The workflow builds the frontend,
adds a SPA fallback for deep links, and deploys it automatically on pushes to
`main`.

The token endpoint allows only configured browser origins and limits each IP
to 10 token requests per 15 minutes. On Render's free plan, the API may sleep
when idle and take time to wake up.
