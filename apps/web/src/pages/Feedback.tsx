import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Download, RotateCcw } from 'lucide-react'
import { isInterviewReport, useInterviewStore } from '../store/interviewStore'

export default function Feedback() {
  const { sessionId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const name = useInterviewStore((s) => s.name)
  const reportValue = (location.state as { report?: unknown } | null)?.report
  const report = isInterviewReport(reportValue) ? reportValue : null

  if (!report) {
    return (
      <main className="feedback-page">
        <nav className="feedback-nav"><button className="brand" onClick={() => navigate('/')}><span className="brand-mark">NR</span>NextRound</button><span>Session {sessionId}</span></nav>
        <section className="feedback-header">
          <button className="back-button" onClick={() => navigate('/')}><ArrowLeft /> Dashboard</button>
          <div><span className="eyebrow">INTERVIEW COMPLETE</span><h1>Interview ended, {name || 'Candidate'}.</h1><p>The interviewer did not send a feedback report before the session ended.</p></div>
        </section>
        <section className="question-review"><h2>Feedback unavailable</h2><p>Your answers were not given a score. Start another interview and let the interviewer finish its review before ending the session.</p></section>
        <div className="feedback-actions"><button className="outline-button" onClick={() => navigate('/')}><ArrowLeft /> Dashboard</button><button className="primary-button" onClick={() => navigate('/lobby')}>Start new interview</button></div>
      </main>
    )
  }

  return (
    <main className="feedback-page">
      <nav className="feedback-nav"><button className="brand" onClick={() => navigate('/')}><span className="brand-mark">NR</span>NextRound</button><span>Session {sessionId}</span></nav>
      <section className="feedback-header">
        <button className="back-button" onClick={() => navigate('/')}><ArrowLeft /> Dashboard</button>
        <div><span className="eyebrow">INTERVIEW COMPLETE</span><h1>Interview feedback for {name || 'Candidate'}.</h1><p>{report.summary}</p></div>
        <button className="download-button" onClick={() => window.print()}><Download /> Download PDF</button>
      </section>

      <section className="feedback-grid">
        <aside className="score-card">
          <div className="score-ring"><div><strong>{report.score.toFixed(1)}</strong><span>/10</span></div></div>
          <span className="verdict">{report.verdict}</span>
          <p>Strongest area: {report.strongestArea}</p>
        </aside>

        <div className="area-card">
          <h2>Performance by area</h2>
          {report.areas.map(({ label, score }) => (
            <div className="area-row" key={label}><span>{label}</span><div><i style={{ width: `${score}%` }} /></div><strong>{score}%</strong></div>
          ))}
          {report.areas.length === 0 && <p>No area scores were provided.</p>}
        </div>
      </section>

      {report.questions.map((question, index) => (
        <section className="question-review" key={`${index}-${question.title}`}>
          <div className="section-title"><div><span>QUESTION {index + 1} OF {report.questions.length}</span><h2>{question.title}</h2></div><b>{question.score.toFixed(1)} / 10</b></div>
          <div className="review-columns">
            <div><h3><CheckCircle2 /> What went well</h3><ul>{question.wentWell.map((item, itemIndex) => <li key={`${itemIndex}-${item}`}>{item}</li>)}</ul></div>
            <div><h3>What to improve</h3><ul>{question.improve.map((item, itemIndex) => <li key={`${itemIndex}-${item}`}>{item}</li>)}</ul></div>
          </div>
        </section>
      ))}

      <section className="study-card"><div><span>RECOMMENDED NEXT STEPS</span><h2>Sharpen these areas</h2></div>{report.nextSteps.length > 0 ? <ol>{report.nextSteps.map((step, index) => <li key={`${index}-${step}`}><b>{step}</b></li>)}</ol> : <p>No study steps were provided.</p>}</section>
      <div className="feedback-actions"><button className="outline-button" onClick={() => navigate('/lobby')}><RotateCcw /> Retry interview</button><button className="primary-button" onClick={() => navigate('/lobby')}>Start new interview</button></div>
    </main>
  )
}
