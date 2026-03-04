import { Toaster } from 'react-hot-toast'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './services/auth'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import Pets from './pages/Pets'
import Sessions from './pages/Sessions'
import TrainerSessions from './pages/TrainerSessions'
import TrainerEarnings from './pages/TrainerEarnings'
import MyBookings from './pages/MyBookings'
import Profile from './pages/Profile'
import AdminReviews from './pages/AdminReviews'
import AdminRevenue from './pages/AdminRevenue'
import AdminReports from './pages/AdminReports'
import AdminPetOwners from './pages/AdminPetOwners'
import AdminTrainers from './pages/AdminTrainers'
import PrivateRoute from './components/PrivateRoute'
import Layout from './components/Layout'

const toastOptions = {
  position: 'top-right',
  duration: 3500,
  style: {
    background: 'var(--color-neutral-50)',
    color: 'var(--color-secondary)',
    border: '1px solid var(--color-neutral-200)',
    borderRadius: 'var(--radius-md)',
    boxShadow: 'var(--shadow-lg)',
  },
  success: {
    iconTheme: { primary: 'var(--color-success)' },
  },
  error: {
    iconTheme: { primary: 'var(--color-error)' },
  },
  loading: {
    iconTheme: { primary: 'var(--color-primary)' },
  },
}

function App() {
  return (
    <AuthProvider>
      <Toaster toastOptions={toastOptions} />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/" element={
          <PrivateRoute>
            <Layout>
              <Dashboard />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="/pets" element={
          <PrivateRoute>
            <Layout>
              <Pets />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="/sessions" element={
          <PrivateRoute>
            <Layout>
              <Sessions />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="/trainer/sessions" element={
          <PrivateRoute>
            <Layout>
              <TrainerSessions />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="/trainer/earnings" element={
          <PrivateRoute>
            <Layout>
              <TrainerEarnings />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="/bookings" element={
          <PrivateRoute>
            <Layout>
              <MyBookings />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="/profile" element={
          <PrivateRoute>
            <Layout>
              <Profile />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="/admin/reviews" element={
          <PrivateRoute>
            <Layout>
              <AdminReviews />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="/admin/revenue" element={
          <PrivateRoute>
            <Layout>
              <AdminRevenue />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="/admin/reports" element={
          <PrivateRoute>
            <Layout>
              <AdminReports />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="/admin/pet-owners" element={
          <PrivateRoute>
            <Layout>
              <AdminPetOwners />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="/admin/trainers" element={
          <PrivateRoute>
            <Layout>
              <AdminTrainers />
            </Layout>
          </PrivateRoute>
        } />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  )
}

export default App
