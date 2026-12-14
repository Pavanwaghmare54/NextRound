import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import Editor, { type Monaco } from '@monaco-editor/react'
import { Captions, Code, Hand, MessageSquare, Mic, MicOff, Moon, PhoneOff, Sun, Video, VideoOff, X } from 'lucide-react'
import { Room, RoomEvent, Track } from 'livekit-client'
import { INTERVIEWER } from '../config/interviewer'
import { isInterviewReport, useInterviewStore, type InterviewTask } from '../store/interviewStore'

let apexLanguageConfigured = false

function configureApexEditor(monaco: Monaco) {
  if (apexLanguageConfigured) return

  monaco.languages.register({ id: 'apex', extensions: ['.cls', '.trigger'], aliases: ['Apex', 'apex'] })
  monaco.languages.setLanguageConfiguration('apex', {
    comments: { lineComment: '//', blockComment: ['/*', '*/'] },
    brackets: [['{', '}'], ['[', ']'], ['(', ')']],
    autoClosingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
  })
  monaco.languages.setMonarchTokensProvider('apex', {
    ignoreCase: true,
    keywords: 'abstract activate after before break by case catch class commit continue delete do else end enum extends final finally for from get global group having if implements in insert instanceof interface limit merge new null nulls offset on or order private protected public return rollback savepoint select sharing static super switch testmethod this throw transient try undelete update upsert virtual webservice when where while with without'.split(' '),
    types: 'account aggregateResult boolean blob calloutcallback calloutresponse contentversion contact date datetime decimal double email id integer lead list location long map object opportunity pagereference set sobject string time type user void'.split(' '),
    constants: 'true false null'.split(' '),
    tokenizer: {
      root: [
        [/\/\/.*$/, 'comment'],
        [/\/\*/, 'comment', '@comment'],
        [/@[a-zA-Z_$][\w$]*/, 'annotation'],
        [/[a-zA-Z_$][\w$]*(?=\s*\()/, {
          cases: {
            '@keywords': 'keyword',
            '@types': 'type.identifier',
            '@constants': 'constant.language',
            '@default': 'function',
          },
        }],
        [/[a-zA-Z_$][\w$]*/, {
          cases: {
            '@keywords': 'keyword',
            '@types': 'type.identifier',
            '@constants': 'constant.language',
            '@default': 'identifier',
          },
        }],
        [/\d+\.\d+([eE][\-+]?\d+)?/, 'number.float'],
        [/\d+/, 'number'],
        [/"/, 'string', '@stringDouble'],
        [/'/, 'string', '@stringSingle'],
        [/[{}()[\]]/, '@brackets'],
        [/[;,.]/, 'delimiter'],
        [/[=><!~?:&|+\-*\/\^%]+/, 'operator'],
      ],
      comment: [
        [/[^/*]+/, 'comment'],
        [/\*\//, 'comment', '@pop'],
        [/[/*]/, 'comment'],
      ],
      stringDouble: [
        [/[^\\"]+/, 'string'],
        [/\\./, 'string.escape'],
        [/"/, 'string', '@pop'],
      ],
      stringSingle: [
        [/[^\\']+/, 'string'],
        [/\\./, 'string.escape'],
        [/'/, 'string', '@pop'],
      ],
    },
  })
  monaco.editor.defineTheme('nextround-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '008000', fontStyle: 'italic' },
      { token: 'keyword', foreground: '0000FF' },
      { token: 'type.identifier', foreground: '267F99' },
      { token: 'function', foreground: '795E26' },
      { token: 'string', foreground: 'A31515' },
      { token: 'number', foreground: '098658' },
      { token: 'annotation', foreground: '795E26' },
      { token: 'constant.language', foreground: '0000FF' },
    ],
    colors: {
      'editor.background': '#FFFFFF',
      'editor.foreground': '#1F2328',
      'editorLineNumber.foreground': '#8B949E',
      'editorLineNumber.activeForeground': '#57606A',
      'editor.lineHighlightBackground': '#F6F8FA',
      'editor.selectionBackground': '#ADD6FF',
    },
  })
  monaco.editor.defineTheme('nextround-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6A9955', fontStyle: 'italic' },
      { token: 'keyword', foreground: '569CD6' },
      { token: 'type.identifier', foreground: '4EC9B0' },
      { token: 'function', foreground: 'DCDCAA' },
      { token: 'string', foreground: 'CE9178' },
      { token: 'number', foreground: 'B5CEA8' },
      { token: 'annotation', foreground: 'DCDCAA' },
      { token: 'constant.language', foreground: '569CD6' },
    ],
    colors: {
      'editor.background': '#1E1E1E',
      'editor.foreground': '#D4D4D4',
      'editorLineNumber.foreground': '#858585',
      'editorLineNumber.activeForeground': '#C6C6C6',
      'editor.lineHighlightBackground': '#2A2D2E',
      'editor.selectionBackground': '#264F78',
    },
  })
  apexLanguageConfigured = true
}

type RoomLocationState = {
  token?: string
  url?: string
  cameraEnabled?: boolean
  micEnabled?: boolean
}

function isInterviewTask(value: unknown): value is InterviewTask {
  return typeof value === 'object' &&
    value !== null &&
    'id' in value && typeof value.id === 'string' &&
    'title' in value && typeof value.title === 'string' &&
    'prompt' in value && typeof value.prompt === 'string' &&
    'language' in value && typeof value.language === 'string' &&
    'starterCode' in value && typeof value.starterCode === 'string'
}

export default function InterviewRoom() {
  const { roomName } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { duration, codeOpen, toggleCode, task, taskIndex, setTask, setSubmission } = useInterviewStore()
  const joinState = location.state as RoomLocationState | null
  const token = joinState?.token
  const liveKitUrl = joinState?.url
  const selfVideoRef = useRef<HTMLVideoElement>(null)
  const audioContainerRef = useRef<HTMLDivElement>(null)
  const roomRef = useRef<Room | null>(null)
  const [seconds, setSeconds] = useState(duration * 60)
  const [mic, setMic] = useState(joinState?.micEnabled === true)
  const [camera, setCamera] = useState(joinState?.cameraEnabled === true)
  const [cameraError, setCameraError] = useState('')
  const [roomError, setRoomError] = useState(() =>
    token && liveKitUrl ? '' : 'Missing LiveKit room credentials. Return to the lobby and join again.',
  )
  const [captionText, setCaptionText] = useState('')
  const [captions, setCaptions] = useState(false)
  const [code, setCode] = useState('')
  const [editorDark, setEditorDark] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'error'>(() =>
    token && liveKitUrl ? 'connecting' : 'error',
  )

  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!token || !liveKitUrl) return

    let active = true
    const room = new Room({ adaptiveStream: true, dynacast: true })
    const audioContainer = audioContainerRef.current
    roomRef.current = room

    room.on(RoomEvent.TrackSubscribed, (track) => {
      if (active && track.kind === Track.Kind.Audio && audioContainerRef.current) {
        const element = track.attach()
        element.autoplay = true
        audioContainerRef.current.appendChild(element)
      }
    })
    room.on(RoomEvent.TrackUnsubscribed, (track) => {
      track.detach().forEach((element) => element.remove())
    })
    room.on(RoomEvent.TranscriptionReceived, (segments, participant) => {
      if (!active || participant?.identity === room.localParticipant.identity) return
      const text = segments.map((segment) => segment.text).join(' ').trim()
      if (text) setCaptionText(text)
    })
    room.on(RoomEvent.Disconnected, () => {
      if (active) {
        setConnectionStatus('error')
        setRoomError('The LiveKit connection was closed.')
      }
    })

    room.localParticipant.registerRpcMethod('show_task', async ({ payload }) => {
      const receivedTask: unknown = JSON.parse(payload)
      if (!isInterviewTask(receivedTask)) throw new Error('The interviewer sent an invalid coding task.')
      setTask(receivedTask)
      setCode(receivedTask.starterCode)
      setSubmission(receivedTask.id, receivedTask.starterCode)
      return 'Coding task opened in the editor.'
    })
    room.localParticipant.registerRpcMethod('get_editor_code', async () => {
      const { task: currentTask, submissions } = useInterviewStore.getState()
      return JSON.stringify({
        title: currentTask?.title ?? null,
        language: currentTask?.language ?? null,
        code: currentTask ? submissions[currentTask.id] ?? '' : '',
      })
    })
    room.localParticipant.registerRpcMethod('interview_ended', async ({ payload }) => {
      const receivedReport: unknown = JSON.parse(payload)
      if (!isInterviewReport(receivedReport)) throw new Error('The interviewer sent an invalid feedback report.')
      useInterviewStore.getState().setReport(receivedReport)
      return 'Feedback report received.'
    })

    room.connect(liveKitUrl, token)
      .then(() => {
        if (active) {
          setConnectionStatus('connected')
          setRoomError('')
        }
      })
      .catch((error: unknown) => {
        if (!active) return
        setConnectionStatus('error')
        setRoomError(error instanceof Error ? error.message : 'Could not connect to the interview room.')
      })

    return () => {
      active = false
      room.localParticipant.unregisterRpcMethod('show_task')
      room.localParticipant.unregisterRpcMethod('get_editor_code')
      room.localParticipant.unregisterRpcMethod('interview_ended')
      void room.disconnect()
      if (roomRef.current === room) roomRef.current = null
      audioContainer?.replaceChildren()
    }
  }, [liveKitUrl, setSubmission, setTask, token])

  useEffect(() => {
    const room = roomRef.current
    if (!room || connectionStatus !== 'connected') return
    let active = true

    room.localParticipant.setCameraEnabled(camera)
      .then(() => {
        if (!active) return
        setCameraError('')
        const track = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track
        if (camera && track && selfVideoRef.current) track.attach(selfVideoRef.current)
        if (!camera && selfVideoRef.current) selfVideoRef.current.srcObject = null
      })
      .catch((error: unknown) => {
        if (active) setCameraError(error instanceof Error ? error.message : 'Camera access was blocked or unavailable.')
      })

    return () => { active = false }
  }, [camera, connectionStatus])

  useEffect(() => {
    const room = roomRef.current
    if (!room || connectionStatus !== 'connected') return
    let active = true

    room.localParticipant.setMicrophoneEnabled(mic)
      .then(() => {
        if (active) setRoomError('')
      })
      .catch((error: unknown) => {
        if (active) setRoomError(error instanceof Error ? error.message : 'Microphone access was blocked or unavailable.')
      })

    return () => { active = false }
  }, [connectionStatus, mic])

  useEffect(() => {
    const videoElement = selfVideoRef.current
    const track = roomRef.current?.localParticipant.getTrackPublication(Track.Source.Camera)?.track
    if (codeOpen && videoElement && track) track.attach(videoElement)
  }, [codeOpen, connectionStatus])

  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
  const endInterview = () => {
    const report = useInterviewStore.getState().report
    navigate('/feedback/nr-session', { state: { duration, roomName, report } })
  }
  const connectionLabel = connectionStatus === 'connected'
    ? 'Interview live'
    : connectionStatus === 'connecting'
      ? 'Connecting…'
      : 'Connection issue'
  const videoTiles = (
    <div className="video-tiles">
      <div className="interviewer-tile">
        <div className="speaking-ring"><img src={INTERVIEWER.avatar} alt={INTERVIEWER.name} /></div>
        <div className="tile-label"><strong>Michael</strong></div>
        <div className="voice-bars"><i /><i /><i /><i /><i /></div>
      </div>
      <div className="self-tile">
        {camera
          ? cameraError
            ? <div className="self-camera-error">{cameraError}</div>
            : <video ref={selfVideoRef} autoPlay muted playsInline aria-label="Your camera preview" />
          : <div className="self-camera-off"><VideoOff /><span>Camera off</span></div>}
        <span>You</span>
      </div>
    </div>
  )

  return (
    <main className={`interview-room${codeOpen ? ' editor-open' : ''}`}>
      <div ref={audioContainerRef} aria-hidden="true" style={{ display: 'none' }} />
      <header className="topbar">
        <div className="room-brand"><span className="brand-mark small">NR</span><strong>NextRound</strong><span className="top-divider" /><span>{duration}-minute Salesforce interview</span></div>
        <div className={`room-status${connectionStatus === 'connected' ? ' is-connected' : ''}`} aria-live="polite"><span>{time}</span><i /><b>{task ? `Task ${taskIndex}` : connectionLabel}</b></div>
      </header>

      {roomError && <div className="room-alert" role="alert">{roomError}</div>}
      <section className={`room-content ${codeOpen ? 'with-code' : ''}`}>
        {!codeOpen && (
          <div className="video-stage">
            {videoTiles}
            {captions && captionText && <div className="caption-line"><b>Michael</b> {captionText}</div>}
          </div>
        )}

        {codeOpen && (
          <aside className={`code-panel${editorDark ? ' dark-editor' : ''}`}>
            <div className="code-header">
              <div className="editor-header-title">
                <Code size={16} />
                <strong>Code editor</strong>
              </div>
              <div className="editor-header-actions">
                <button className="editor-theme-toggle" title={editorDark ? 'Switch to light theme' : 'Switch to dark theme'} aria-label={editorDark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => setEditorDark(!editorDark)}>
                  {editorDark ? <Sun size={16} /> : <Moon size={16} />}
                </button>
                <button className="editor-close" title="Hide code editor" aria-label="Hide code editor" onClick={toggleCode}><X size={17} /></button>
              </div>
            </div>
            <div className="editor-wrap"><Editor height="100%" defaultLanguage={task?.language || 'apex'} beforeMount={configureApexEditor} theme={editorDark ? 'nextround-dark' : 'nextround-light'} value={code} onChange={(value) => {
              const nextCode = value || ''
              setCode(nextCode)
              if (task) setSubmission(task.id, nextCode)
            }} options={{ minimap: { enabled: false }, fontSize: 14, lineHeight: 22, fontFamily: "'SF Mono', Menlo, Monaco, Consolas, monospace", lineNumbersMinChars: 3, scrollBeyondLastLine: false, smoothScrolling: true, renderLineHighlight: 'line', wordWrap: 'on', padding: { top: 16, bottom: 16 } }} /></div>
          </aside>
        )}
      </section>

      <footer className={`control-bar${codeOpen ? ' editor-control-bar' : ''}`}>
        {codeOpen ? <div className="control-video-stage">{videoTiles}</div> : <div className="control-spacer" />}
        <div className="controls">
          <button className={!mic ? 'control muted' : 'control'} title="Microphone" onClick={() => setMic(!mic)}>{mic ? <Mic /> : <MicOff />}</button>
          <button className={!camera ? 'control muted' : 'control'} title="Camera" onClick={() => setCamera(!camera)}>{camera ? <Video /> : <VideoOff />}</button>
          <button className={captions ? 'control active' : 'control'} title="Captions" onClick={() => setCaptions(!captions)}><Captions /></button>
          <button className={`control code-toggle${codeOpen ? ' active' : ''}`} title={codeOpen ? 'Hide code editor' : 'Show code editor'} aria-label={codeOpen ? 'Hide code editor' : 'Show code editor'} onClick={toggleCode}><Code /><span>Editor</span></button>
          <button className="control" title="Raise hand"><Hand /></button>
          <button className="control" title="Chat"><MessageSquare /></button>
        </div>
        <button className="end-button" onClick={endInterview}><PhoneOff size={18} /> End interview</button>
      </footer>
    </main>
  )
}
