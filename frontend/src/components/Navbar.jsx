import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand-logo">
          <span className="brand-badge">Q!</span>
          <span className="brand-font">QuizBlitz</span>
        </Link>

        <nav className="nav-links">
          {user ? (
            <>
              <NavLink to="/join" className="nav-link">
                Join Quiz
              </NavLink>
              {(user.role === 'teacher' || user.role === 'admin') && (
                <NavLink to="/teacher" className="nav-link">
                  Teacher Studio
                </NavLink>
              )}
              {user.role === 'admin' && (
                <NavLink to="/admin" className="nav-link">
                  Admin Panel
                </NavLink>
              )}
              <span className={`role-pill ${user.role}`}>
                {user.name} ({user.role})
              </span>
              <span
                title={connected ? 'Real-time Socket.IO connected' : 'Connecting...'}
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: connected ? '#22c55e' : '#f59e0b',
                  display: 'inline-block',
                }}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className="nav-link">
                Login
              </NavLink>
              <Link to="/register" className="btn btn-sm">
                Sign Up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
