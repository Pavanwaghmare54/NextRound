import express from 'express'
import cors from 'cors'
import crypto from 'node:crypto'
import 'dotenv/config'
import rateLimit from 'express-rate-limit'
import { AccessToken, LiveKitAPI } from 'livekit-server-sdk'
import { z } from 'zod'

const app = express()
const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
)

if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1)
}

app.use(cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
}))
app.use(express.json())

const tokenRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
})

const tokenRequestSchema = z.object({
  name: z.string().trim().min(1).max(80).default('Candidate'),
  level: z.enum(['Junior', 'Mid', 'Senior', 'Architect']).default('Senior'),
  duration: z.union([z.literal(15), z.literal(30), z.literal(45)]).default(30),
})

const agentName = 'nextround-interviewer'

app.get('/healthz', (_req, res) => {
  res.json({ status: 'ok' })
})

app.post('/api/token', tokenRateLimit, async (req, res) => {
  try {
    const settings = tokenRequestSchema.safeParse(req.body)
    if (!settings.success) {
      res.status(400).json({ error: 'Invalid interview settings.', details: settings.error.issues })
      return
    }

    const liveKitUrl = process.env.LIVEKIT_URL
    const apiKey = process.env.LIVEKIT_API_KEY
    const apiSecret = process.env.LIVEKIT_API_SECRET
    if (!liveKitUrl || !apiKey || !apiSecret) {
      res.status(500).json({ error: 'LiveKit server credentials are not configured.' })
      return
    }

    const { name, level, duration } = settings.data
    const roomName = `nr-${crypto.randomUUID().slice(0, 8)}`
    const candidateIdentity = `candidate-${crypto.randomUUID().slice(0, 6)}`
    const at = new AccessToken(apiKey, apiSecret, {
      identity: candidateIdentity,
      name,
      attributes: { level, focus: 'Mixed', duration: String(duration) },
    })
    at.addGrant({ room: roomName, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true })

    const serverUrl = new URL(liveKitUrl)
    if (serverUrl.protocol === 'wss:') serverUrl.protocol = 'https:'
    else if (serverUrl.protocol === 'ws:') serverUrl.protocol = 'http:'
    else if (serverUrl.protocol !== 'https:' && serverUrl.protocol !== 'http:') {
      throw new Error('LIVEKIT_URL must use ws://, wss://, http://, or https://.')
    }

    const liveKit = new LiveKitAPI({ host: serverUrl.origin, apiKey, secret: apiSecret })
    await liveKit.agentDispatch.createDispatch(roomName, agentName, {
      metadata: JSON.stringify({
        candidateIdentity,
        name,
        level,
        focus: 'Mixed',
        duration,
      }),
    })

    res.json({ token: await at.toJwt(), url: liveKitUrl, roomName })
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Could not create token' })
  }
})

app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (error instanceof SyntaxError && 'status' in error && error.status === 400) {
    res.status(400).json({ error: 'Request body must be valid JSON.' })
    return
  }
  next(error)
})

const port = Number.parseInt(process.env.PORT || '3001', 10)
app.listen(port, '0.0.0.0', () => console.log(`NextRound token server listening on port ${port}`))
