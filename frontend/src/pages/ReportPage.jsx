import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function ReportPage() {
  const { sessionId } = useParams();
  const { user } = useAuth();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch(`/api/sessions/${sessionId}/report`)
      .then((data) => setReport(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [sessionId]);

  if (loading) {
    return (
      <div className="container">
        <div className="card">Generating aggregation report...</div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="container">
        <div className="alert alert-error">{error || 'Report unavailable'}</div>
      </div>
    );
  }

  const { session, leaderboard, wrongQuestionsByTopic, myResult } = report;

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 22 }}>
        <div>
          <span className="tag" style={{ marginBottom: 8 }}>
            PIN {session.pin} &bull; {session.quizTopic}
          </span>
          <h1 style={{ marginBottom: 4 }}>{session.quizTitle} — Post-Quiz Report</h1>
          <p className="muted" style={{ margin: 0 }}>
            {session.participantCount} student(s) participated &bull; +10 pts per correct answer
          </p>
        </div>

        <Link
          to={user?.role === 'teacher' || user?.role === 'admin' ? '/teacher' : '/join'}
          className="btn btn-secondary btn-sm"
        >
          Back
        </Link>
      </div>

      {myResult && user?.role === 'student' && (
        <div className="card card-elevated" style={{ marginBottom: 24 }}>
          <h3 style={{ marginBottom: 6 }}>Your Final Score: {myResult.score} pts</h3>
          <p className="muted" style={{ margin: 0 }}>
            You answered {myResult.answers.filter((a) => a.isCorrect).length} out of{' '}
            {myResult.answers.length} questions correctly.
          </p>
        </div>
      )}

      {/* Unique Twist: Most Missed Questions Grouped by Topic (MongoDB Aggregation) */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div style={{ marginBottom: 16 }}>
          <span className="tag" style={{ marginBottom: 8 }}>
            Unique Twist &bull; MongoDB Aggregation Pipeline
          </span>
          <h2 style={{ marginBottom: 6 }}>Most Missed Questions Grouped by Topic</h2>
          <p className="muted" style={{ margin: 0 }}>
            Aggregated across all student submissions (`$unwind` &rarr; `$group` by question &rarr;
            `$sort` by wrong count &rarr; `$group` by topic).
          </p>
        </div>

        {wrongQuestionsByTopic.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No student answers have been recorded for this session yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {wrongQuestionsByTopic.map((topicGroup) => (
              <div
                key={topicGroup.topic}
                className="card card-elevated"
                style={{ padding: 18 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>{topicGroup.topic}</h3>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <span className="chip">
                      {topicGroup.topicWrongTotal} wrong / {topicGroup.topicAttempts} total answers
                    </span>
                    <span className="tag">{topicGroup.topicWrongRate}% miss rate</span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {topicGroup.questions.map((q) => (
                    <div
                      key={q.questionId}
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        background: 'rgba(0,0,0,0.2)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
                        <strong>{q.questionText}</strong>
                        <span style={{ color: q.wrongCount > 0 ? '#fca5a5' : '#86efac', fontWeight: 700, fontSize: '0.9rem' }}>
                          {q.wrongCount} wrong ({q.wrongRate}%) &bull; {q.correctCount} right
                        </span>
                      </div>
                      <div className="bar-track">
                        <div
                          className="bar-fill-wrong"
                          style={{ width: `${q.wrongRate}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Leaderboard */}
      <div className="card">
        <h2>Final Leaderboard</h2>
        {leaderboard.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>No scores recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Student</th>
                  <th>Correct Answers</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row) => (
                  <tr key={row.studentId}>
                    <td>#{row.rank}</td>
                    <td>
                      <strong>{row.name}</strong>
                      <div className="muted" style={{ fontSize: '0.8rem' }}>{row.email}</div>
                    </td>
                    <td>
                      {row.correctAnswers} / {row.totalAnswered}
                    </td>
                    <td>
                      <strong>{row.score}</strong> pts
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
