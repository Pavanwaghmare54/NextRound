import { randomInt, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import {
  type JobContext,
  ServerOptions,
  cli,
  defineAgent,
  llm,
  voice,
} from '@livekit/agents'
import * as google from '@livekit/agents-plugin-google'
import 'dotenv/config'
import { z } from 'zod'

const metadataSchema = z.object({
  candidateIdentity: z.string().min(1),
  name: z.string().min(1),
  level: z.enum(['Junior', 'Mid', 'Senior', 'Architect']),
  focus: z.string(),
  duration: z.number().int().positive(),
})

const editorCodeSchema = z.object({
  title: z.string().nullable(),
  language: z.string().nullable(),
  code: z.string(),
})

const reportSchema = z.object({
  score: z.number().min(0).max(10),
  verdict: z.string().min(1),
  summary: z.string().min(1),
  strongestArea: z.string().min(1),
  areas: z.array(z.object({
    label: z.string().min(1),
    score: z.number().min(0).max(100),
  })).max(8),
  questions: z.array(z.object({
    title: z.string().min(1),
    score: z.number().min(0).max(10),
    wentWell: z.array(z.string()),
    improve: z.array(z.string()),
  })).max(8),
  nextSteps: z.array(z.string()).max(5),
})

type InterviewMetadata = z.infer<typeof metadataSchema>

const codingChallenges = [
  { topic: 'Apex', language: 'apex' },
  { topic: 'SOQL', language: 'soql' },
  { topic: 'LWC', language: 'javascript' },
  { topic: 'JavaScript', language: 'javascript' },
] as const

type CodingChallenge = (typeof codingChallenges)[number]

function chooseCodingChallenge(): CodingChallenge {
  return codingChallenges[randomInt(codingChallenges.length)]
}

function buildInstructions(metadata: InterviewMetadata, codingChallenge: CodingChallenge): string {
  return `You are Michael Anderson, a Salesforce developer and senior technical interviewer with 10+ years of hands-on Salesforce experience.

Candidate: ${metadata.name}
Level: ${metadata.level}
Focus: ${metadata.focus}
Interview length: ${metadata.duration} minutes

Generate every spoken question yourself at runtime. There is no fixed spoken-question list. Assess practical Salesforce developer skills at the selected level, respecting a selected focus or covering a varied mix when the focus is Mixed. Choose fresh, scenario-based questions from Apex and triggers, governor limits and transactions, SOQL/SOSL and data modeling, async Apex and platform events, LWC and Lightning Data Service, security and sharing, integrations, testing, deployment practices, debugging, performance, and architecture trade-offs. Prefer realistic production scenarios and engineering judgment over trivia.

The opening background question counts as question 1. Before each new main question, call register_interview_question with its topic and exact wording, then ask that question and wait for the candidate's answer. Do not register follow-ups. Ask one concise question at a time. Never repeat or merely rephrase a question or scenario; use the conversation to remember what has already been asked and answered. Ask a follow-up only to probe a distinct detail; otherwise move to a fresh topic. Avoid consecutive main questions on the same topic.

Ask 10 to 15 distinct main interview questions in total, targeting 12 and including the opening question; do not count follow-ups. Do not open a coding exercise before question 10. After the candidate answers question 10 to 15, call show_coding_task exactly once. For this interview, generate a new ${codingChallenge.topic} coding task in ${codingChallenge.language}; do not reuse a preset question. Provide a clear task title, candidate-facing requirements, useful starter code, and concise evaluation criteria. Explain the task briefly after opening it in the editor.

The opening greeting and background question are provided separately; do not repeat them. Keep turns concise and never read code aloud line by line. When the candidate says they are ready for a review, call review_candidate_code to retrieve the current editor contents. Evaluate it against the task's criteria; do not claim to have run or tested code. Be encouraging and honest. When ending, call end_interview with a concise report grounded in the conversation, then say goodbye and ask the candidate to click End interview to view it.`
}

function getMetadata(context: JobContext): InterviewMetadata {
  const rawMetadata = context.job.metadata
  if (!rawMetadata) throw new Error('Agent dispatch did not include interview metadata.')
  const parsedMetadata: unknown = JSON.parse(rawMetadata)
  return metadataSchema.parse(parsedMetadata)
}

function createCodingTools(
  context: JobContext,
  candidateIdentity: string,
  metadata: InterviewMetadata,
  codingChallenge: CodingChallenge,
) {
  let mainQuestionCount = 1
  let previousTopic: string | null = null
  let codingTaskShown = false
  const askedQuestions = new Set<string>()

  const registerInterviewQuestion = llm.tool({
    name: 'register_interview_question',
    description: 'Register a new, original main interview question before asking it. Do not register follow-ups.',
    parameters: z.object({
      topic: z.string().trim().min(1).max(80),
      question: z.string().trim().min(1).max(500),
    }),
    execute: async ({ topic, question }) => {
      if (mainQuestionCount >= 15) {
        return 'The 15-question limit has been reached. Call show_coding_task now.'
      }

      const normalizedQuestion = question.toLowerCase().replace(/\s+/g, ' ')
      if (askedQuestions.has(normalizedQuestion)) {
        return 'This question has already been asked. Register a new question on a different topic.'
      }
      if (previousTopic?.toLowerCase() === topic.toLowerCase()) {
        return 'Choose a different topic from the previous main question.'
      }

      askedQuestions.add(normalizedQuestion)
      previousTopic = topic
      mainQuestionCount += 1
      return `Question ${mainQuestionCount} registered. Ask this exact question now, then wait for the candidate's answer.`
    },
  })

  const showCodingTask = llm.tool({
    name: 'show_coding_task',
    description: 'After 10 to 15 main spoken questions, generate and open one fresh Apex, SOQL, LWC, or JavaScript exercise.',
    parameters: z.object({
      title: z.string().trim().min(1).max(120),
      prompt: z.string().trim().min(1).max(2000),
      starterCode: z.string().max(8000),
      rubric: z.array(z.string().trim().min(1).max(200)).min(1).max(8),
    }),
    execute: async (task) => {
      if (mainQuestionCount < 10) {
        return `You have asked ${mainQuestionCount} main questions. Continue the interview until at least 10 before opening a coding task.`
      }
      if (codingTaskShown) return 'The coding task has already been opened. Review the candidate solution or continue the interview.'

      const localParticipant = context.room.localParticipant
      if (!localParticipant) throw new Error('The LiveKit agent has not joined the room.')

      const question = {
        id: `generated-${randomUUID()}`,
        topic: codingChallenge.topic,
        level: [metadata.level],
        title: task.title,
        language: codingChallenge.language,
        prompt: task.prompt,
        starterCode: task.starterCode,
        rubric: task.rubric,
      }
      await localParticipant.performRpc({
        destinationIdentity: candidateIdentity,
        method: 'show_task',
        payload: JSON.stringify(question),
      })
      codingTaskShown = true
      return `The ${codingChallenge.topic} task is open in the editor. Briefly explain its prompt and ask the candidate to solve it. Evaluation criteria: ${task.rubric.join('; ')}`
    },
  })

  const reviewCandidateCode = llm.tool({
    name: 'review_candidate_code',
    description: 'Retrieve and review the candidate current code from the editor.',
    parameters: z.object({}),
    execute: async () => {
      const localParticipant = context.room.localParticipant
      if (!localParticipant) throw new Error('The LiveKit agent has not joined the room.')

      const response = await localParticipant.performRpc({
        destinationIdentity: candidateIdentity,
        method: 'get_editor_code',
        payload: '',
      })
      const result: unknown = JSON.parse(response)
      const editorCode = editorCodeSchema.parse(result)
      if (!editorCode.code.trim()) return 'The editor is empty. Ask the candidate to write their solution before reviewing it.'

      return `Current ${editorCode.language ?? 'code'} solution for ${editorCode.title ?? 'the task'}:\n${editorCode.code}`
    },
  })

  const endInterview = llm.tool({
    name: 'end_interview',
    description: 'Deliver the candidate feedback report when the interview is complete.',
    parameters: reportSchema,
    execute: async (report) => {
      const localParticipant = context.room.localParticipant
      if (!localParticipant) throw new Error('The LiveKit agent has not joined the room.')

      await localParticipant.performRpc({
        destinationIdentity: candidateIdentity,
        method: 'interview_ended',
        payload: JSON.stringify(report),
      })
      return 'Feedback report delivered. Say a brief goodbye and ask the candidate to click End interview.'
    },
  })

  return [registerInterviewQuestion, showCodingTask, reviewCandidateCode, endInterview]
}

export default defineAgent({
  entry: async (context: JobContext) => {
    if (!process.env.GOOGLE_API_KEY) throw new Error('GOOGLE_API_KEY is required to run the Gemini Live interviewer.')

    const metadata = getMetadata(context)
    const codingChallenge = chooseCodingChallenge()
    const agent = voice.Agent.create({
      instructions: buildInstructions(metadata, codingChallenge),
      tools: createCodingTools(context, metadata.candidateIdentity, metadata, codingChallenge),
    })
    const session = new voice.AgentSession({
      llm: new google.realtime.RealtimeModel({
        model: process.env.GEMINI_LIVE_MODEL || 'gemini-3.8-live',
        voice: process.env.GEMINI_LIVE_VOICE || 'Puck',
      }),
    })

    await session.start({ agent, room: context.room })
    await session.generateReply({
      instructions: 'Greet the candidate warmly, introduce yourself as Michael, an interviewer, and explain the format briefly. Ask exactly one opening question about the candidate’s Salesforce experience and recent work. Do not ask another question in this opening turn.',
    })
  },
})

cli.runApp(new ServerOptions({
  agent: fileURLToPath(import.meta.url),
  agentName: 'nextround-interviewer',
}))
