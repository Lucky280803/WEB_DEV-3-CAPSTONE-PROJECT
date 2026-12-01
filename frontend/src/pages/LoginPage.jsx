import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedInUser = await login({ email, password });
      if (loggedInUser.role === 'admin') navigate('/admin');
      else if (loggedInUser.role === 'teacher') navigate('/teacher');
      else navigate('/join');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: 460 }}>
      <div className="card">
        <h2>Welcome back</h2>
        <p className="muted" style={{ marginBottom: 20 }}>
          Sign in with your QuizBlitz account to host or join live quizzes.
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">
              Email
            </label>
            <input
              id="login-email"
              className="input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-password">
              Password
            </label>
            <input
              id="login-password"
              className="input"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
            />
          </div>

          <button type="submit" className="btn" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="muted" style={{ marginTop: 18, fontSize: '0.9rem', textAlign: 'center' }}>
          Need an account?{' '}
          <Link to="/register" style={{ color: '#67e8f9', fontWeight: 700 }}>
            Register here
          </Link>
        </p>

        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: '1px solid var(--border-subtle)',
            fontSize: '0.84rem',
          }}
        >
          <div className="muted" style={{ marginBottom: 8 }}>
            Quick-fill Demo Accounts (<code>Password123!</code>):
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setEmail('teacher@quizblitz.dev');
                setPassword('Password123!');
              }}
            >
              Teacher
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setEmail('student1@quizblitz.dev');
                setPassword('Password123!');
              }}
            >
              Student
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setEmail('admin@quizblitz.dev');
                setPassword('Password123!');
              }}
            >
              Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
