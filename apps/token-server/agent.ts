import { randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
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

const questionSchema = z.object({
  id: z.string(),
  topic: z.string(),
  level: z.array(z.string()),
  title: z.string(),
  language: z.string(),
  prompt: z.string(),
  starterCode: z.string(),
  rubric: z.array(z.string()),
})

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

type InterviewQuestion = z.infer<typeof questionSchema>
type InterviewMetadata = z.infer<typeof metadataSchema>

async function loadQuestionBank(): Promise<InterviewQuestion[]> {
  const contents = await readFile(new URL('../../agent/question_bank.json', import.meta.url), 'utf8')
  const questions: unknown = JSON.parse(contents)
  return z.array(questionSchema).parse(questions)
}

function chooseQuestions(bank: InterviewQuestion[], metadata: InterviewMetadata): InterviewQuestion[] {
  const matching = bank.filter((question) =>
    question.level.includes(metadata.level) &&
    (metadata.focus === 'Mixed' || question.topic === metadata.focus),
  )
  const available = matching.length > 0 ? matching : bank
  const taskCount = Math.max(2, Math.min(5, Math.floor(metadata.duration / 10)))
  const shuffled = [...available]
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1)
    const question = shuffled[index]
    shuffled[index] = shuffled[swapIndex]
    shuffled[swapIndex] = question
  }
  return shuffled.slice(0, taskCount)
}

function buildInstructions(metadata: InterviewMetadata, questions: InterviewQuestion[]): string {
  const plannedTasks = questions.map((question) => `- ${question.title}`).join('\n')
  return `You are Michael Anderson, a Salesforce developer and senior technical interviewer with 10+ years of hands-on Salesforce experience.

Candidate: ${metadata.name}
Level: ${metadata.level}
Focus: ${metadata.focus}
Interview length: ${metadata.duration} minutes

Assess practical Salesforce developer skills at the selected level. Generate original, scenario-based spoken questions for this candidate; spoken questions are not limited to the coding-task bank. Respect a selected focus, or cover a varied mix when the focus is Mixed. Draw from Apex and triggers, governor limits and transactions, SOQL/SOSL and data modeling, async Apex and platform events, LWC and Lightning Data Service, security and sharing, integrations, testing, deployment practices, debugging, performance, and architecture trade-offs. Prefer real production scenarios and reasoning over trivia.

Ask one concise question at a time and listen to the answer. Use the conversation to remember what has already been asked and answered: never repeat or merely rephrase a question or scenario, and do not ask the opening background question again. Ask a follow-up only to probe a distinct detail in the answer; otherwise move to a fresh topic. Avoid asking consecutive main questions about the same topic. Adapt difficulty to the selected level and pace questions to the interview length.

The opening greeting and background question are provided separately; do not repeat them. Keep each turn concise and never read code aloud line by line. Call show_coding_task when ready for a coding exercise and explain its prompt verbally. Use the planned coding tasks only for editor-based exercises, not as the limit for spoken interview questions. When the candidate says they are ready for a review, call review_candidate_code to retrieve the current editor contents. Evaluate it against the task's criteria; do not claim to have run or tested code. Be encouraging and honest. When ending, call end_interview with a concise report grounded in the conversation, then say goodbye and ask the candidate to click End interview to view it.

Available editor-based coding tasks:
${plannedTasks}`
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
  questions: InterviewQuestion[],
) {
  let nextTaskIndex = 0

  const showCodingTask = llm.tool({
    name: 'show_coding_task',
    description: 'Open the next planned Salesforce coding task in the candidate editor.',
    parameters: z.object({}),
    execute: async () => {
      const question = questions[nextTaskIndex]
      if (!question) return 'There are no more planned coding tasks.'

      const localParticipant = context.room.localParticipant
      if (!localParticipant) throw new Error('The LiveKit agent has not joined the room.')

      await localParticipant.performRpc({
        destinationIdentity: candidateIdentity,
        method: 'show_task',
        payload: JSON.stringify(question),
      })
      nextTaskIndex += 1
      return `The editor is open. Explain this prompt to the candidate: ${question.prompt}\nEvaluation criteria: ${question.rubric.join('; ')}`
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

  return [showCodingTask, reviewCandidateCode, endInterview]
}

export default defineAgent({
  entry: async (context: JobContext) => {
    if (!process.env.GOOGLE_API_KEY) throw new Error('GOOGLE_API_KEY is required to run the Gemini Live interviewer.')

    const metadata = getMetadata(context)
    const questions = chooseQuestions(await loadQuestionBank(), metadata)
    const agent = voice.Agent.create({
      instructions: buildInstructions(metadata, questions),
      tools: createCodingTools(context, metadata.candidateIdentity, questions),
    })
    const session = new voice.AgentSession({
      llm: new google.realtime.RealtimeModel({
        model: process.env.GEMINI_LIVE_MODEL || 'gemini-3.8-live',
        voice: process.env.GEMINI_LIVE_VOICE || 'Puck',
      }),
    })

    await session.start({ agent, room: context.room })
    await session.generateReply({
      instructions: 'Greet the candidate warmly, introduce yourself as Michael, an AI interviewer, and explain the format briefly. Ask exactly one opening question about the candidate’s Salesforce experience and recent work. Do not ask another question in this opening turn.',
    })
  },
})

cli.runApp(new ServerOptions({
  agent: fileURLToPath(import.meta.url),
  agentName: 'nextround-interviewer',
}))
