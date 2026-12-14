import { useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Code, Mic, Sparkles, Video } from 'lucide-react'

export default function Landing() {
  const navigate = useNavigate()
  return (
    <main className="landing">
      <nav className="landing-nav">
        <button className="brand" onClick={() => navigate('/')}>
          <span className="brand-mark"><Video size={21} /></span>
          NextRound
        </button>
        <div className="nav-links"><a href="#how">How it works</a><a href="#topics">Topics</a></div>
        <button className="text-button" onClick={() => navigate('/lobby')}>Sign in</button>
      </nav>

      <section className="hero-section">
        <div className="hero-copy">
          <div className="eyebrow"><Sparkles size={15} /> AI-POWERED SALESFORCE PRACTICE</div>
          <h1>Your next round<br /><span>starts here.</span></h1>
          <p>Practice Salesforce interviews with an AI architect who talks, listens and reviews your code.</p>
          <div className="hero-actions">
            <button className="primary-button" onClick={() => navigate('/lobby', { state: { startCamera: true } })}><Video size={19} /> Start now <ArrowRight size={18} /></button>
            <div className="join-field"><input aria-label="Interview code" placeholder="Enter interview code" /><button onClick={() => navigate('/lobby')}>Join</button></div>
          </div>
          <div className="trust"><span className="online-dot" /> No signup required · 15-minute starter sessions</div>
        </div>
        <div className="hero-visual">
          <div className="success-art">
            <img
              src={`${import.meta.env.BASE_URL}illustrations/nextround-success-hero.png`}
              alt="Interview-ready professionals, candidate feedback, and mock interview results"
            />
          </div>
        </div>
      </section>

      <section className="topic-strip" id="topics">
        <span>Apex</span><i /><span>SOQL</span><i /><span>LWC</span><i /><span>Triggers</span><i /><span>Integrations</span><i /><span>Security</span>
      </section>

      <section className="practice-section" id="how">
        <div className="practice-heading">
          <div className="eyebrow"><Sparkles size={15} /> PREPARE WITH PURPOSE</div>
          <h2>Practice the interview.<br /><span>Show up ready.</span></h2>
          <p>Get comfortable explaining your thinking, writing Salesforce code, and making the trade-offs real teams face.</p>
        </div>

        <div className="team-banner-image">
          <img
            src={`${import.meta.env.BASE_URL}illustrations/nextround-team-banner.png`}
            alt="NextRound team illustration encouraging Salesforce developers to practice for their next interview"
            loading="lazy"
          />
        </div>

        <div className="practice-features">
          <article>
            <span className="feature-icon"><Mic size={19} /></span>
            <h3>Talk it through</h3>
            <p>Practice a natural interview conversation with a clearly disclosed AI interviewer.</p>
          </article>
          <article>
            <span className="feature-icon"><Code size={19} /></span>
            <h3>Work through real skills</h3>
            <p>Explore Apex, SOQL, triggers, LWC, integrations, security, and architecture.</p>
          </article>
          <article>
            <span className="feature-icon"><CheckCircle2 size={19} /></span>
            <h3>Leave with next steps</h3>
            <p>Review strengths, improvement areas, and useful topics to study next.</p>
          </article>
        </div>

        <div className="practice-cta">
          <div><strong>Your next round starts with one practice session.</strong><span>Choose your level and duration before you join.</span></div>
          <button className="primary-button" onClick={() => navigate('/lobby')}>Start practicing <ArrowRight size={17} /></button>
        </div>
      </section>
    </main>
  )
}
