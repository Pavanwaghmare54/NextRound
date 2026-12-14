import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronDown, Home, Mic, MicOff, Video, VideoOff, Volume2 } from 'lucide-react'
import { INTERVIEWER } from '../config/interviewer'
import { useInterviewStore } from '../store/interviewStore'

export default function Lobby() {
  const location = useLocation()
  const navigate = useNavigate()
  const setSettings = useInterviewStore((s) => s.setSettings)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [name, setName] = useState('')
  const [level, setLevel] = useState('Senior')
  const [duration, setDuration] = useState(30)
  const [micOn, setMicOn] = useState(false)
  const [cameraOn, setCameraOn] = useState(() => location.state?.startCamera === true)
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState('')

  useEffect(() => {
    let active = true
    const mediaDevices = navigator.mediaDevices

    if (!cameraOn && !micOn) {
      return () => { active = false }
    }

    if (!mediaDevices?.getUserMedia) {
      console.warn('Camera and microphone access is not available in this browser.')
      setCameraOn(false)
      setMicOn(false)
      return () => { active = false }
    }

    mediaDevices.getUserMedia({ video: cameraOn, audio: micOn }).then((stream) => {
      if (!active) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      streamRef.current = stream
      if (videoRef.current) videoRef.current.srcObject = stream
    }).catch((error: unknown) => {
      if (!active) return
      console.warn('Camera or microphone access is unavailable in the lobby preview.', error)
      setCameraOn(false)
      setMicOn(false)
    })

    return () => {
      active = false
      const stream = streamRef.current
      streamRef.current = null
      stream?.getTracks().forEach((track) => track.stop())
      if (videoRef.current) videoRef.current.srcObject = null
    }
  }, [cameraOn, micOn])

  const join = async () => {
    setJoining(true)
    setJoinError('')
    setSettings({ name: name || 'Candidate', level, focus: 'Mixed', duration })

    try {
      const response = await fetch(import.meta.env.VITE_TOKEN_URL || 'http://localhost:3001/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name || 'Candidate', level, focus: 'Mixed', duration }),
      })
      const result: unknown = await response.json()
      if (!response.ok) {
        const message = typeof result === 'object' && result !== null && 'error' in result && typeof result.error === 'string'
          ? result.error
          : 'Could not start the interview.'
        throw new Error(message)
      }

      if (
        typeof result !== 'object' ||
        result === null ||
        !('token' in result) ||
        typeof result.token !== 'string' ||
        !('url' in result) ||
        typeof result.url !== 'string' ||
        !('roomName' in result) ||
        typeof result.roomName !== 'string'
      ) {
        throw new Error('The interview server returned an invalid room response.')
      }

      navigate(`/room/${result.roomName}`, {
        state: {
          token: result.token,
          url: result.url,
          cameraEnabled: cameraOn,
          micEnabled: micOn,
        },
      })
    } catch (error) {
      setJoinError(error instanceof Error ? error.message : 'Could not start the interview.')
      setJoining(false)
    }
  }

  return (
    <main className="lobby">
      <nav className="room-nav">
        <div className="brand"><span className="brand-mark"><Video size={21} /></span>NextRound</div>
        <button className="lobby-back" aria-label="Back to home" onClick={() => navigate('/')}>
          <span className="lobby-back-icon"><Home size={16} /></span>
          <span>Back to home</span>
        </button>
      </nav>
      <section className="lobby-grid">
        <div className="preview-column">
          <div className="camera-preview">
            <div className="preview-topline">
              <span><Video size={14} /> Camera preview</span>
              <span className={`preview-state${cameraOn ? ' is-on' : ''}`}><i />{cameraOn ? 'LIVE' : 'OFF'}</span>
            </div>
            {cameraOn ? <video ref={videoRef} autoPlay muted playsInline /> : <div className="camera-placeholder">Camera off</div>}
            <div className="preview-controls">
              <button type="button" aria-label={micOn ? 'Turn microphone off' : 'Turn microphone on'} title={micOn ? 'Turn microphone off' : 'Turn microphone on'} className={micOn ? '' : 'muted'} onClick={() => setMicOn(!micOn)}>{micOn ? <Mic /> : <MicOff />}</button>
              <button type="button" aria-label={cameraOn ? 'Turn camera off' : 'Turn camera on'} title={cameraOn ? 'Turn camera off' : 'Turn camera on'} className={cameraOn ? '' : 'muted'} onClick={() => setCameraOn(!cameraOn)}>{cameraOn ? <Video /> : <VideoOff />}</button>
            </div>
          </div>
        </div>

        <aside className="join-panel">
          <h2>Ready for your interview?</h2>
          <div className="interviewer-card">
            <img src={INTERVIEWER.avatar} alt={INTERVIEWER.name} />
            <div><strong>{INTERVIEWER.name}</strong><span>{INTERVIEWER.title}</span></div>
            <b>Interviewer</b>
          </div>
          <p className="ai-note">Your interviewer is an AI. You can speak naturally or use chat.</p>

          <label>Your name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="" /></label>
          <div className="field-row">
            <label>Level<div className="select-wrap"><select value={level} onChange={(e) => setLevel(e.target.value)}><option>Junior</option><option>Mid</option><option>Senior</option><option>Architect</option></select><ChevronDown /></div></label>
            <label>Duration<div className="select-wrap"><select value={duration} onChange={(e) => setDuration(Number(e.target.value))}><option value={15}>15 min</option><option value={30}>30 min</option><option value={45}>45 min</option></select><ChevronDown /></div></label>
          </div>
          <div className="device-row"><Volume2 /><div><span>Speaker</span><strong>Default — MacBook Speakers</strong></div><ChevronDown /></div>
          {joinError && <p className="join-error" role="alert">{joinError}</p>}
          <button className="join-button" onClick={join} disabled={joining}>{joining ? 'Connecting…' : 'Join now'} <ArrowRight size={18} /></button>
        </aside>
      </section>
    </main>
  )
}
