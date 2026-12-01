import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { useSocket } from '../context/SocketContext';

const SHAPES = ['▲', '◆', '●', '■', '★', '✦'];

export default function HostSessionPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { socket, connected } = useSocket();

  const [session, setSession] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [status, setStatus] = useState('waiting');
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [breakdown, setBreakdown] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch(`/api/sessions/${sessionId}`)
      .then((data) => {
        setSession(data.session);
        setParticipants(data.session.participants || []);
        setStatus(data.session.status);
        setCurrentIndex(data.session.currentQuestionIndex);
        setLeaderboard(data.leaderboard || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [sessionId]);

  useEffect(() => {
    if (!socket || !connected) return undefined;

    socket.emit('host:join_room', { sessionId }, (res) => {
      if (!res?.ok) {
        setError(res?.message || 'Failed to join host room');
        return;
      }
      setParticipants(res.participants || []);
      setStatus(res.status);
      setCurrentIndex(res.currentQuestionIndex);
      setAnsweredCount(res.answeredCount || 0);
      setLeaderboard(res.leaderboard || []);
    });

    const onParticipantsUpdated = ({ participants: list }) => {
      setParticipants(list || []);
    };

    const onAnswerProgress = ({ answeredCount: count }) => {
      setAnsweredCount(count);
    };

    const onRevealed = ({ breakdown: b, leaderboard: lb }) => {
      setBreakdown(b);
      setLeaderboard(lb || []);
    };

    const onEnded = () => {
      navigate(`/sessions/${sessionId}/report`);
    };

    socket.on('session:participants_updated', onParticipantsUpdated);
    socket.on('session:answer_progress', onAnswerProgress);
    socket.on('quiz:question_revealed', onRevealed);
    socket.on('quiz:ended', onEnded);

    return () => {
      socket.off('session:participants_updated', onParticipantsUpdated);
      socket.off('session:answer_progress', onAnswerProgress);
      socket.off('quiz:question_revealed', onRevealed);
      socket.off('quiz:ended', onEnded);
    };
  }, [socket, connected, sessionId, navigate]);

  const handleStartQuiz = () => {
    if (!socket) return;
    setError('');
    socket.emit('host:start_quiz', { sessionId }, (res) => {
      if (!res?.ok) {
        setError(res?.message || 'Failed to start quiz');
        return;
      }
      setStatus('active');
      setCurrentIndex(0);
      setAnsweredCount(0);
      setBreakdown(null);
    });
  };

  const handleReveal = () => {
    if (!socket) return;
    setError('');
    socket.emit('host:reveal_question', { sessionId }, (res) => {
      if (!res?.ok) {
        setError(res?.message || 'Failed to reveal question');
        return;
      }
      setBreakdown(res.breakdown);
      setLeaderboard(res.leaderboard || []);
    });
  };

  const handleNextQuestion = () => {
    if (!socket) return;
    setError('');
    socket.emit('host:next_question', { sessionId }, (res) => {
      if (!res?.ok) {
        setError(res?.message || 'Failed to advance question');
        return;
      }
      if (res.finished) {
        navigate(`/sessions/${sessionId}/report`);
      } else {
        setCurrentIndex(res.question.index);
        setAnsweredCount(0);
        setBreakdown(null);
      }
    });
  };

  const handleEndQuiz = () => {
    if (!socket) return;
    socket.emit('host:end_quiz', { sessionId }, (res) => {
      if (!res?.ok) {
        setError(res?.message || 'Failed to end quiz');
        return;
      }
      navigate(`/sessions/${sessionId}/report`);
    });
  };

  if (loading) {
    return (
      <div className="container">
        <div className="card">Loading live host room...</div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="container">
        <div className="alert alert-error">{error || 'Session not found'}</div>
      </div>
    );
  }

  const questions = session.quiz?.questions || [];
  const activeQuestion = currentIndex >= 0 ? questions[currentIndex] : null;
  const isLastQuestion = currentIndex === questions.length - 1;

  return (
    <div className="container">
      <div className="card" style={{ textAlign: 'center', marginBottom: 24 }}>
        <span className="tag" style={{ marginBottom: 10 }}>
          {session.quiz?.topic} &bull; Host Control Room
        </span>
        <h1 style={{ marginBottom: 14 }}>{session.quiz?.title}</h1>

        <div className="pin-banner" style={{ marginBottom: 18 }}>
          <span className="muted" style={{ fontSize: '0.85rem', fontWeight: 700, textTransform: 'uppercase' }}>
            Join with Game PIN
          </span>
          <span className="pin-digits">{session.pin}</span>
        </div>

        <p className="muted" style={{ marginBottom: 0 }}>
          Status: <strong style={{ color: '#fff' }}>{status.toUpperCase()}</strong> &bull;{' '}
          Joined Students: <strong style={{ color: '#67e8f9' }}>{participants.length}</strong>
        </p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {status === 'waiting' && (
        <div className="card" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
            <h2 style={{ margin: 0 }}>Lobby ({participants.length} joined)</h2>
            <button
              type="button"
              className="btn btn-success"
              onClick={handleStartQuiz}
              disabled={!connected || questions.length === 0}
            >
              Start Quiz Now
            </button>
          </div>

          {participants.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Waiting for students to enter PIN <strong>{session.pin}</strong> on their Join Quiz page...
            </p>
          ) : (
            <div className="chip-list">
              {participants.map((p) => (
                <span key={p.user} className="chip">
                  {p.name}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {status === 'active' && activeQuestion && (
        <div className="card" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
            <span className="tag">
              Question {currentIndex + 1} of {questions.length} &bull; {activeQuestion.topic}
            </span>
            <span className="chip">
              Answers received: <strong>{answeredCount}</strong> / {participants.length}
            </span>
          </div>

          <h2 style={{ fontSize: '1.75rem', marginBottom: 18 }}>{activeQuestion.text}</h2>

          <div className="options-grid">
            {activeQuestion.options.map((opt, idx) => {
              const isCorrect = idx === activeQuestion.correctOptionIndex;
              const count = breakdown?.optionCounts?.[idx];
              return (
                <div
                  key={idx}
                  className={`option-tile color-${idx % 6} ${breakdown && isCorrect ? 'correct-reveal' : ''} ${breakdown && !isCorrect ? 'dimmed' : ''}`}
                >
                  <span className="option-shape">{SHAPES[idx % SHAPES.length]}</span>
                  <div style={{ flex: 1 }}>
                    <div>{opt}</div>
                    {breakdown && (
                      <div style={{ fontSize: '0.82rem', opacity: 0.9, marginTop: 4 }}>
                        {count} vote{count === 1 ? '' : 's'} {isCorrect ? '• Correct' : ''}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary" onClick={handleReveal}>
                Reveal Answers
              </button>
              <button type="button" className="btn btn-danger" onClick={handleEndQuiz}>
                End Quiz Early
              </button>
            </div>

            <button type="button" className="btn btn-success" onClick={handleNextQuestion}>
              {isLastQuestion ? 'Finish Quiz & View Report' : 'Next Question →'}
            </button>
          </div>
        </div>
      )}

      {status === 'completed' && (
        <div className="card" style={{ textAlign: 'center' }}>
          <h2>This quiz session has finished!</h2>
          <Link to={`/sessions/${sessionId}/report`} className="btn">
            View Leaderboard &amp; Topic Miss Report
          </Link>
        </div>
      )}

      {leaderboard.length > 0 && status === 'active' && (
        <div className="card">
          <h3>Live Standings</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Student</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.slice(0, 8).map((entry) => (
                  <tr key={entry.studentId}>
                    <td>#{entry.rank}</td>
                    <td>{entry.name}</td>
                    <td>
                      <strong>{entry.score}</strong> pts
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
