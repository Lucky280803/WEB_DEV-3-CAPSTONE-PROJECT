import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function AdminDashboard() {
  const { user: currentUser } = useAuth();
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAdminData = async () => {
    setLoading(true);
    setError('');
    try {
      const [ovData, usersData] = await Promise.all([
        apiFetch('/api/admin/overview'),
        apiFetch('/api/admin/users'),
      ]);
      setOverview(ovData);
      setUsers(usersData.users || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const handleRoleChange = async (userId, role) => {
    setError('');
    try {
      const data = await apiFetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: { role },
      });
      setUsers((prev) => prev.map((u) => (u._id === userId ? data.user : u)));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteUser = async (userId, name) => {
    if (!window.confirm(`Delete user "${name}"?`)) return;
    setError('');
    try {
      await apiFetch(`/api/admin/users/${userId}`, { method: 'DELETE' });
      setUsers((prev) => prev.filter((u) => u._id !== userId));
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="container">
        <div className="card">Loading admin panel...</div>
      </div>
    );
  }

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 22 }}>
        <div>
          <h1 style={{ marginBottom: 4 }}>Admin Control Panel</h1>
          <p className="muted" style={{ margin: 0 }}>
            Manage user roles, monitor live sessions, and inspect classroom analytics.
          </p>
        </div>
        <Link to="/teacher" className="btn btn-secondary btn-sm">
          Open Teacher Studio
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {overview && (
        <div className="grid-3" style={{ marginBottom: 24 }}>
          <div className="card">
            <div className="muted">Total Users</div>
            <h2 style={{ fontSize: '2rem', margin: '6px 0' }}>{overview.stats.totalUsers}</h2>
            <div className="muted" style={{ fontSize: '0.84rem' }}>
              {overview.stats.roles.teacher} teachers &bull; {overview.stats.roles.student} students &bull;{' '}
              {overview.stats.roles.admin} admins
            </div>
          </div>
          <div className="card">
            <div className="muted">Total Quizzes</div>
            <h2 style={{ fontSize: '2rem', margin: '6px 0' }}>{overview.stats.totalQuizzes}</h2>
          </div>
          <div className="card">
            <div className="muted">Live &amp; Completed Sessions</div>
            <h2 style={{ fontSize: '2rem', margin: '6px 0' }}>{overview.stats.totalSessions}</h2>
          </div>
        </div>
      )}

      <div className="card table-wrap" style={{ marginBottom: 24 }}>
        <h2>User &amp; Role Management</h2>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u._id}>
                <td><strong>{u.name}</strong></td>
                <td className="muted">{u.email}</td>
                <td>
                  <select
                    className="select"
                    style={{ width: 140, padding: '6px 10px' }}
                    value={u.role}
                    disabled={u._id === currentUser?.id}
                    onChange={(e) => handleRoleChange(u._id, e.target.value)}
                  >
                    <option value="student">student</option>
                    <option value="teacher">teacher</option>
                    <option value="admin">admin</option>
                  </select>
                </td>
                <td>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={u._id === currentUser?.id}
                    onClick={() => handleDeleteUser(u._id, u.name)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {overview?.recentSessions?.length > 0 && (
        <div className="card table-wrap">
          <h2>Recent Sessions</h2>
          <table>
            <thead>
              <tr>
                <th>Quiz</th>
                <th>Host</th>
                <th>PIN</th>
                <th>Status</th>
                <th>Report</th>
              </tr>
            </thead>
            <tbody>
              {overview.recentSessions.map((s) => (
                <tr key={s._id}>
                  <td>{s.quiz?.title || 'Quiz'}</td>
                  <td>{s.host?.name || 'Host'}</td>
                  <td><code>{s.pin}</code></td>
                  <td><span className="tag">{s.status}</span></td>
                  <td>
                    <Link to={`/sessions/${s._id}/report`} className="btn btn-secondary btn-sm">
                      Open Report
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
