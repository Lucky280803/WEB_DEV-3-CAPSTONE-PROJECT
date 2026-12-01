import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';

export default function TeacherDashboard() {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [startingQuizId, setStartingQuizId] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [quizData, sessionData] = await Promise.all([
        apiFetch('/api/quizzes'),
        apiFetch('/api/sessions'),
      ]);
      setQuizzes(quizData.quizzes || []);
      setSessions(sessionData.sessions || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDeleteQuiz = async (quizId, title) => {
    if (!window.confirm(`Delete quiz "${title}"?`)) return;
    try {
      await apiFetch(`/api/quizzes/${quizId}`, { method: 'DELETE' });
      setQuizzes((prev) => prev.filter((q) => q._id !== quizId));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleStartLiveSession = async (quizId) => {
    setStartingQuizId(quizId);
    setError('');
    try {
      const data = await apiFetch('/api/sessions', {
        method: 'POST',
        body: { quizId },
      });
      navigate(`/host/${data.session._id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setStartingQuizId('');
    }
  };

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
        <div>
          <h1 style={{ marginBottom: 4 }}>Teacher Studio</h1>
          <p className="muted" style={{ margin: 0 }}>
            Create quizzes, launch PIN sessions, and inspect topic miss reports.
          </p>
        </div>
        <Link to="/teacher/quizzes/new" className="btn">
          + Create New Quiz
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card">Loading your quizzes and sessions...</div>
      ) : (
        <>
          <h2 style={{ marginBottom: 14 }}>Your Quizzes ({quizzes.length})</h2>
          {quizzes.length === 0 ? (
            <div className="card" style={{ marginBottom: 28 }}>
              <p className="muted">No quizzes yet. Create your first quiz to host a live game!</p>
              <Link to="/teacher/quizzes/new" className="btn btn-sm">
                Create Quiz
              </Link>
            </div>
          ) : (
            <div className="grid-2" style={{ marginBottom: 32 }}>
              {quizzes.map((quiz) => (
                <div key={quiz._id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start', marginBottom: 8 }}>
                      <h3 style={{ margin: 0 }}>{quiz.title}</h3>
                      <span className="tag">{quiz.topic}</span>
                    </div>
                    {quiz.description && (
                      <p className="muted" style={{ margin: '6px 0 10px', fontSize: '0.92rem' }}>
                        {quiz.description}
                      </p>
                    )}
                    <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>
                      {quiz.questions.length} question{quiz.questions.length === 1 ? '' : 's'}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      disabled={startingQuizId === quiz._id}
                      onClick={() => handleStartLiveSession(quiz._id)}
                    >
                      {startingQuizId === quiz._id ? 'Starting...' : 'Start Live Session'}
                    </button>
                    <Link to={`/teacher/quizzes/${quiz._id}/edit`} className="btn btn-secondary btn-sm">
                      Edit
                    </Link>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteQuiz(quiz._id, quiz.title)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <h2 style={{ marginBottom: 14 }}>Live &amp; Past Sessions ({sessions.length})</h2>
          {sessions.length === 0 ? (
            <div className="card">
              <p className="muted" style={{ margin: 0 }}>
                Start a live session on any quiz above to generate a PIN and collect student results.
              </p>
            </div>
          ) : (
            <div className="card table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Quiz</th>
                    <th>PIN</th>
                    <th>Status</th>
                    <th>Students</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s._id}>
                      <td>
                        <strong>{s.quiz?.title || 'Deleted Quiz'}</strong>
                        <div className="muted" style={{ fontSize: '0.82rem' }}>
                          {s.quiz?.topic}
                        </div>
                      </td>
                      <td>
                        <code style={{ fontSize: '1.05rem', color: '#fbbf24', fontWeight: 700 }}>
                          {s.pin}
                        </code>
                      </td>
                      <td>
                        <span className="tag">{s.status}</span>
                      </td>
                      <td>{s.participants?.length || 0}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {s.status !== 'completed' && (
                            <Link to={`/host/${s._id}`} className="btn btn-sm">
                              Open Host Room
                            </Link>
                          )}
                          <Link to={`/sessions/${s._id}/report`} className="btn btn-secondary btn-sm">
                            View Report
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
