import { Navigate, Route, Routes } from 'react-router-dom'
import Landing from './pages/Landing'
import Lobby from './pages/Lobby'
import InterviewRoom from './pages/InterviewRoom'
import Feedback from './pages/Feedback'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/lobby" element={<Lobby />} />
      <Route path="/room/:roomName" element={<InterviewRoom />} />
      <Route path="/feedback/:sessionId" element={<Feedback />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
