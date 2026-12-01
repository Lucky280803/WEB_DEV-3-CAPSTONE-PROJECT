import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';

function emptyQuestion(defaultTopic = '') {
  return {
    text: '',
    topic: defaultTopic,
    options: ['', '', '', ''],
    correctOptionIndex: 0,
  };
}

export default function QuizFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [questions, setQuestions] = useState([emptyQuestion()]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isEdit) return;
    apiFetch(`/api/quizzes/${id}`)
      .then((data) => {
        const qz = data.quiz;
        setTitle(qz.title);
        setTopic(qz.topic);
        setDescription(qz.description || '');
        setQuestions(
          qz.questions.map((q) => ({
            text: q.text,
            topic: q.topic || qz.topic,
            options: [...q.options],
            correctOptionIndex: q.correctOptionIndex,
          }))
        );
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, isEdit]);

  const updateQuestion = (qIdx, patch) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === qIdx ? { ...q, ...patch } : q))
    );
  };

  const updateOption = (qIdx, optIdx, value) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIdx) return q;
        const nextOptions = q.options.map((opt, oIdx) => (oIdx === optIdx ? value : opt));
        return { ...q, options: nextOptions };
      })
    );
  };

  const addQuestion = () => {
    setQuestions((prev) => [...prev, emptyQuestion(topic)]);
  };

  const removeQuestion = (qIdx) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, idx) => idx !== qIdx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        title,
        topic,
        description,
        questions: questions.map((q) => ({
          text: q.text,
          topic: q.topic.trim() || topic,
          options: q.options.map((o) => o.trim()).filter(Boolean),
          correctOptionIndex: Number(q.correctOptionIndex),
        })),
      };

      if (isEdit) {
        await apiFetch(`/api/quizzes/${id}`, { method: 'PUT', body: payload });
      } else {
        await apiFetch('/api/quizzes', { method: 'POST', body: payload });
      }
      navigate('/teacher');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="container">
        <div className="card">Loading quiz...</div>
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: 820 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h1 style={{ margin: 0 }}>{isEdit ? 'Edit Quiz' : 'Create New Quiz'}</h1>
        <Link to="/teacher" className="btn btn-secondary btn-sm">
          Back to Studio
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label" htmlFor="quiz-title">
                Quiz Title
              </label>
              <input
                id="quiz-title"
                className="input"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Web Development Midterm"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="quiz-topic">
                Default Topic
              </label>
              <input
                id="quiz-topic"
                className="input"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. JavaScript"
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="quiz-desc">
              Description (optional)
            </label>
            <textarea
              id="quiz-desc"
              className="textarea"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary for your students"
            />
          </div>
        </div>

        {questions.map((q, qIdx) => (
          <div key={qIdx} className="card card-elevated" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Question {qIdx + 1}</h3>
              {questions.length > 1 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => removeQuestion(qIdx)}
                >
                  Remove
                </button>
              )}
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Question Text</label>
                <input
                  className="input"
                  required
                  value={q.text}
                  onChange={(e) => updateQuestion(qIdx, { text: e.target.value })}
                  placeholder="Enter the question..."
                />
              </div>

              <div className="form-group">
                <label className="form-label">Question Topic (for aggregation report)</label>
                <input
                  className="input"
                  value={q.topic}
                  onChange={(e) => updateQuestion(qIdx, { topic: e.target.value })}
                  placeholder={topic || 'e.g. React Hooks'}
                />
              </div>
            </div>

            <div className="grid-2">
              {q.options.map((opt, optIdx) => (
                <div key={optIdx} className="form-group">
                  <label className="form-label">
                    Option {optIdx + 1}{' '}
                    {Number(q.correctOptionIndex) === optIdx && (
                      <span style={{ color: '#4ade80' }}>(Correct Answer)</span>
                    )}
                  </label>
                  <input
                    className="input"
                    required
                    value={opt}
                    onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                    placeholder={`Answer choice ${optIdx + 1}`}
                  />
                </div>
              ))}
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Correct Option</label>
              <select
                className="select"
                value={q.correctOptionIndex}
                onChange={(e) =>
                  updateQuestion(qIdx, { correctOptionIndex: Number(e.target.value) })
                }
              >
                {q.options.map((_, optIdx) => (
                  <option key={optIdx} value={optIdx}>
                    Option {optIdx + 1}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 20 }}>
          <button type="button" className="btn btn-secondary" onClick={addQuestion}>
            + Add Question
          </button>
          <button type="submit" className="btn btn-success" disabled={saving}>
            {saving ? 'Saving Quiz...' : isEdit ? 'Update Quiz' : 'Save Quiz'}
          </button>
        </div>
      </form>
    </div>
  );
}
