import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import TeacherDashboard from './pages/TeacherDashboard';
import QuizFormPage from './pages/QuizFormPage';
import HostSessionPage from './pages/HostSessionPage';
import StudentJoinPage from './pages/StudentJoinPage';
import ReportPage from './pages/ReportPage';
import AdminDashboard from './pages/AdminDashboard';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SocketProvider>
          <Navbar />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route
              path="/join"
              element={
                <ProtectedRoute roles={['student', 'teacher', 'admin']}>
                  <StudentJoinPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/teacher"
              element={
                <ProtectedRoute roles={['teacher', 'admin']}>
                  <TeacherDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/quizzes/new"
              element={
                <ProtectedRoute roles={['teacher', 'admin']}>
                  <QuizFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/quizzes/:id/edit"
              element={
                <ProtectedRoute roles={['teacher', 'admin']}>
                  <QuizFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/host/:sessionId"
              element={
                <ProtectedRoute roles={['teacher', 'admin']}>
                  <HostSessionPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/sessions/:sessionId/report"
              element={
                <ProtectedRoute roles={['student', 'teacher', 'admin']}>
                  <ReportPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
