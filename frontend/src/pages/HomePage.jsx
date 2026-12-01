import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function HomePage() {
  const { user } = useAuth();

  return (
    <div className="container">
      <div className="card" style={{ padding: '44px 32px', textAlign: 'center', marginBottom: 24 }}>
        <span className="tag" style={{ marginBottom: 14 }}>
          Live Classroom Quiz Platform
        </span>
        <h1 style={{ fontSize: '3rem', marginBottom: 12 }}>
          QuizBlitz — Real-Time Kahoot Clone
        </h1>
        <p className="muted" style={{ maxWidth: 660, margin: '0 auto 28px', fontSize: '1.08rem', lineHeight: 1.6 }}>
          Teachers launch live sessions with a cryptographically generated 6-digit PIN, students
          join together in real time over Socket.IO, earn <strong>+10 points</strong> per correct
          answer, and unlock an instant post-quiz analytics report of the most missed questions
          grouped by topic.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 14, flexWrap: 'wrap' }}>
          {user ? (
            <>
              <Link to="/join" className="btn">
                Join Live Quiz with PIN
              </Link>
              {(user.role === 'teacher' || user.role === 'admin') && (
                <Link to="/teacher" className="btn btn-secondary">
                  Open Teacher Studio
                </Link>
              )}
              {user.role === 'admin' && (
                <Link to="/admin" className="btn btn-secondary">
                  Open Admin Panel
                </Link>
              )}
            </>
          ) : (
            <>
              <Link to="/register" className="btn">
                Get Started
              </Link>
              <Link to="/login" className="btn btn-secondary">
                Sign In
              </Link>
            </>
          )}
        </div>
      </div>

      <div className="grid-3">
        <div className="card">
          <h3>Crypto PIN Sessions</h3>
          <p className="muted">
            Every live game generates a secure 6-digit PIN via Node&apos;s <code>crypto</code>{' '}
            module so students join the exact classroom room in seconds.
          </p>
        </div>
        <div className="card">
          <h3>Synchronized Live Play</h3>
          <p className="muted">
            Teachers control the pace—broadcasting each question simultaneously via Socket.IO and
            saving every student answer with +10 scoring.
          </p>
        </div>
        <div className="card">
          <h3>Topic Miss Aggregation</h3>
          <p className="muted">
            After the quiz ends, MongoDB&apos;s aggregation pipeline surfaces the questions most
            students missed, grouped by topic.
          </p>
        </div>
      </div>
    </div>
  );
}
