import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../services/auth'
import Logo from '../components/Logo'
import './Auth.css'

const Login = () => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await login(email, password)
      navigate('/')
    } catch (err) {
      const msg = err.response?.data?.error || 'Login failed'
      setError(msg)
      toast.error(msg)
    }
  }

  return (
    <div className="login-page">
      <div className="login-brand">
        <Logo size={320} className="login-brand-logo" />
      </div>
      <div className="login-form-side">
        <div className="auth-card login-card">
          <h1>Login</h1>
          {error && <div className="error">{error}</div>}
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@example.com"
              />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
              />
            </div>
            <button type="submit" className="login-btn">Login</button>
          </form>
          <p className="login-footer">
            Don't have an account? <Link to="/register">Register</Link>
          </p>
          <p className="login-demo">
            Demo: admin@petraining.com / admin123
          </p>
        </div>
      </div>
    </div>
  )
}

export default Login
