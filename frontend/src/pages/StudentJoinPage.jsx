import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

const SHAPES = ['▲', '◆', '●', '■', '★', '✦'];

export default function StudentJoinPage() {
  const { user } = useAuth();
  const { socket, connected } = useSocket();

  const [pinInput, setPinInput] = useState('');
  const [sessionState, setSessionState] = useState(null);
  const [question, setQuestion] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [answerFeedback, setAnswerFeedback] = useState(null);
  const [revealData, setRevealData] = useState(null);
  const [score, setScore] = useState(0);
  const [finalResults, setFinalResults] = useState(null);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!socket) return undefined;

    const onParticipantsUpdated = ({ participantCount }) => {
      setSessionState((prev) => (prev ? { ...prev, participantCount } : prev));
    };

    const onQuestion = ({ question: q }) => {
      setSessionState((prev) => (prev ? { ...prev, status: 'active' } : prev));
      setQuestion(q);
      setSelectedIndex(null);
      setAnswerFeedback(null);
      setRevealData(null);
    };

    const onRevealed = ({ breakdown }) => {
      setRevealData(breakdown);
    };

    const onEnded = ({ sessionId, leaderboard }) => {
      setSessionState((prev) => (prev ? { ...prev, status: 'completed' } : prev));
      setFinalResults({ sessionId, leaderboard });
      const mine = leaderboard?.find((entry) => entry.studentId === user?.id);
      if (mine) setScore(mine.score);
    };

    socket.on('session:participants_updated', onParticipantsUpdated);
    socket.on('quiz:question', onQuestion);
    socket.on('quiz:question_revealed', onRevealed);
    socket.on('quiz:ended', onEnded);

    return () => {
      socket.off('session:participants_updated', onParticipantsUpdated);
      socket.off('quiz:question', onQuestion);
      socket.off('quiz:question_revealed', onRevealed);
      socket.off('quiz:ended', onEnded);
    };
  }, [socket, user?.id]);

  const handleJoin = (e) => {
    e.preventDefault();
    if (!socket || !connected) {
      setError('Connecting to real-time server... please try again in a moment.');
      return;
    }
    setError('');
    setJoining(true);

    socket.emit('student:join_room', { pin: pinInput.trim() }, (res) => {
      setJoining(false);
      if (!res?.ok) {
        setError(res?.message || 'Could not join session');
        return;
      }

      setSessionState({
        sessionId: res.sessionId,
        pin: res.pin,
        quizTitle: res.quizTitle,
        quizTopic: res.quizTopic,
        status: res.status,
        participantCount: res.participantCount,
      });
      setQuestion(res.currentQuestion || null);
      setScore(res.score || 0);
      setFinalResults(null);
      setRevealData(null);

      if (res.alreadyAnswered && res.lastAnswerResult) {
        setSelectedIndex(res.lastAnswerResult.selectedOptionIndex);
        setAnswerFeedback({
          isCorrect: res.lastAnswerResult.isCorrect,
          pointsEarned: res.lastAnswerResult.pointsEarned,
        });
      } else {
        setSelectedIndex(null);
        setAnswerFeedback(null);
      }
    });
  };

  const handleAnswer = (optIdx) => {
    if (!socket || !question || selectedIndex !== null) return;
    setSelectedIndex(optIdx);
    setError('');

    socket.emit(
      'student:submit_answer',
      {
        sessionId: sessionState.sessionId,
        questionId: question.questionId,
        selectedOptionIndex: optIdx,
      },
      (res) => {
        if (!res?.ok) {
          setError(res?.message || 'Failed to submit answer');
          return;
        }
        setScore(res.totalScore);
        setAnswerFeedback({
          isCorrect: res.isCorrect,
          pointsEarned: res.pointsEarned,
        });
      }
    );
  };

  // Screen 1: Enter PIN
  if (!sessionState) {
    return (
      <div className="container" style={{ maxWidth: 480 }}>
        <div className="card" style={{ textAlign: 'center' }}>
          <span className="tag" style={{ marginBottom: 10 }}>
            Student Live Arena
          </span>
          <h2>Join a Quiz Session</h2>
          <p className="muted" style={{ marginBottom: 20 }}>
            Enter the 6-digit PIN shared by your teacher.
          </p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleJoin}>
            <div className="form-group">
              <input
                className="input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="6-digit PIN (e.g. 482910)"
                style={{ textAlign: 'center', fontSize: '1.5rem', letterSpacing: '0.18em', fontWeight: 700 }}
              />
            </div>

            <button type="submit" className="btn" style={{ width: '100%' }} disabled={joining || !connected}>
              {joining ? 'Joining...' : 'Enter Game'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Screen 4: Final Score & Leaderboard
  if (sessionState.status === 'completed' || finalResults) {
    const myRank = finalResults?.leaderboard?.find((r) => r.studentId === user?.id)?.rank;
    return (
      <div className="container" style={{ maxWidth: 740 }}>
        <div className="card" style={{ textAlign: 'center', marginBottom: 24 }}>
          <span className="tag" style={{ marginBottom: 10 }}>
            Quiz Complete!
          </span>
          <h1 style={{ fontSize: '2.5rem', marginBottom: 8 }}>{score} Points</h1>
          <p className="muted" style={{ marginBottom: 20 }}>
            {myRank ? `You finished Rank #${myRank} in ` : 'Completed '}
            <strong>{sessionState.quizTitle}</strong> (+10 pts per correct answer).
          </p>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Link to={`/sessions/${sessionState.sessionId}/report`} className="btn">
              View Missed Questions Report
            </Link>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setSessionState(null);
                setFinalResults(null);
                setPinInput('');
              }}
            >
              Join Another Quiz
            </button>
          </div>
        </div>

        {finalResults?.leaderboard?.length > 0 && (
          <div className="card">
            <h3>Final Leaderboard</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Student</th>
                    <th>Correct</th>
                    <th>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {finalResults.leaderboard.map((row) => (
                    <tr key={row.studentId}>
                      <td>#{row.rank}</td>
                      <td>
                        <strong>{row.name}</strong>
                        {row.studentId === user?.id && ' (You)'}
                      </td>
                      <td>
                        {row.correctAnswers}/{row.totalAnswered}
                      </td>
                      <td>
                        <strong>{row.score}</strong> pts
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

  // Screen 2: Lobby Waiting
  if (sessionState.status === 'waiting' || !question) {
    return (
      <div className="container" style={{ maxWidth: 600 }}>
        <div className="card" style={{ textAlign: 'center', padding: '40px 24px' }}>
          <span className="tag" style={{ marginBottom: 12 }}>
            PIN: {sessionState.pin}
          </span>
          <h2>You&apos;re in, {user?.name}!</h2>
          <p className="muted" style={{ marginBottom: 18 }}>
            Waiting for the teacher to start <strong>{sessionState.quizTitle}</strong>...
          </p>
          <div className="chip" style={{ display: 'inline-block' }}>
            {sessionState.participantCount || 1} player(s) in lobby
          </div>
        </div>
      </div>
    );
  }

  // Screen 3: Active Question
  return (
    <div className="container" style={{ maxWidth: 840 }}>
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <span className="tag">
            Question {question.index + 1} / {question.totalQuestions} &bull; {question.topic}
          </span>
          <span className="chip">
            Score: <strong>{score}</strong> pts
          </span>
        </div>

        <h2 style={{ fontSize: '1.8rem', marginBottom: 10 }}>{question.text}</h2>

        {error && <div className="alert alert-error">{error}</div>}

        {answerFeedback && (
          <div className={`alert ${answerFeedback.isCorrect ? 'alert-success' : 'alert-info'}`}>
            {answerFeedback.isCorrect
              ? `Awesome! Correct answer (+${answerFeedback.pointsEarned} pts). Waiting for the next question...`
              : 'Answer submitted (+0 pts). Waiting for the teacher to move to the next question...'}
          </div>
        )}

        <div className="options-grid">
          {question.options.map((opt, idx) => {
            const isSelected = selectedIndex === idx;
            const isRevealedCorrect = revealData && revealData.correctOptionIndex === idx;
            const isDimmed =
              (selectedIndex !== null && !isSelected && !isRevealedCorrect) ||
              (revealData && !isRevealedCorrect);

            return (
              <button
                key={idx}
                type="button"
                disabled={selectedIndex !== null}
                onClick={() => handleAnswer(idx)}
                className={`option-tile color-${idx % 6} ${isSelected ? 'selected' : ''} ${isRevealedCorrect ? 'correct-reveal' : ''} ${isDimmed ? 'dimmed' : ''}`}
              >
                <span className="option-shape">{SHAPES[idx % SHAPES.length]}</span>
                <span>{opt}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
