import { create } from 'zustand'

export type InterviewSettings = {
  name: string
  level: string
  focus: string
  duration: number
}

export type InterviewTask = {
  id: string
  title: string
  prompt: string
  language: string
  starterCode: string
}

export type InterviewReport = {
  score: number
  verdict: string
  summary: string
  strongestArea: string
  areas: Array<{ label: string; score: number }>
  questions: Array<{
    title: string
    score: number
    wentWell: string[]
    improve: string[]
  }>
  nextSteps: string[]
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

export function isInterviewReport(value: unknown): value is InterviewReport {
  if (typeof value !== 'object' || value === null) return false
  if (
    !('score' in value) ||
    typeof value.score !== 'number' ||
    value.score < 0 ||
    value.score > 10 ||
    !('verdict' in value) ||
    typeof value.verdict !== 'string' ||
    !('summary' in value) ||
    typeof value.summary !== 'string' ||
    !('strongestArea' in value) ||
    typeof value.strongestArea !== 'string' ||
    !('areas' in value) ||
    !Array.isArray(value.areas) ||
    !('questions' in value) ||
    !Array.isArray(value.questions) ||
    !('nextSteps' in value) ||
    !isStringArray(value.nextSteps)
  ) return false

  const validAreas = value.areas.every((area) =>
    typeof area === 'object' &&
    area !== null &&
    'label' in area && typeof area.label === 'string' &&
    'score' in area && typeof area.score === 'number' && area.score >= 0 && area.score <= 100,
  )
  const validQuestions = value.questions.every((question) =>
    typeof question === 'object' &&
    question !== null &&
    'title' in question && typeof question.title === 'string' &&
    'score' in question && typeof question.score === 'number' && question.score >= 0 && question.score <= 10 &&
    'wentWell' in question && isStringArray(question.wentWell) &&
    'improve' in question && isStringArray(question.improve),
  )
  return validAreas && validQuestions
}

type Store = InterviewSettings & {
  codeOpen: boolean
  task: InterviewTask | null
  report: InterviewReport | null
  taskIndex: number
  submissions: Record<string, string>
  setSettings: (settings: InterviewSettings) => void
  setTask: (task: InterviewTask) => void
  setReport: (report: InterviewReport) => void
  toggleCode: () => void
  openCode: () => void
  setSubmission: (taskId: string, code: string) => void
}

export const useInterviewStore = create<Store>((set) => ({
  name: '',
  level: 'Senior',
  focus: 'Mixed',
  duration: 30,
  codeOpen: false,
  task: null,
  report: null,
  taskIndex: 0,
  submissions: {},
  setSettings: (settings) => set({
    ...settings,
    codeOpen: false,
    task: null,
    report: null,
    taskIndex: 0,
    submissions: {},
  }),
  setTask: (task) => set((state) => ({ task, codeOpen: true, taskIndex: state.taskIndex + 1 })),
  setReport: (report) => set({ report }),
  toggleCode: () => set((state) => ({ codeOpen: !state.codeOpen })),
  openCode: () => set({ codeOpen: true }),
  setSubmission: (taskId, code) => set((state) => ({ submissions: { ...state.submissions, [taskId]: code } })),
}))
