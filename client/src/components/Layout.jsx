import { useState } from 'react'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../services/auth'
import { formatRole } from '../utils/format'
import Logo from './Logo'
import './Layout.css'

const Layout = ({ children }) => {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="layout">
      <nav className="navbar">
        <div className="nav-brand">
          <Logo size={40} />
          <span className="nav-brand-text">Legendary Training Services</span>
        </div>
        <button
          type="button"
          className="nav-toggle"
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span className="nav-toggle-bar" />
          <span className="nav-toggle-bar" />
          <span className="nav-toggle-bar" />
        </button>
        <div className={`nav-center ${menuOpen ? 'nav-center--open' : ''}`}>
          <div className="nav-links">
          <NavLink to="/" end className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} onClick={closeMenu}>Dashboard</NavLink>
            <span className="nav-sep">|</span>
            {user?.role === 'pet_owner' && (
              <>
                <NavLink to="/pets" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} onClick={closeMenu}>Pets</NavLink>
                <span className="nav-sep">|</span>
              </>
            )}
            <NavLink to="/sessions" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} onClick={closeMenu}>Sessions</NavLink>
            {user?.role === 'trainer' && (
              <>
                <span className="nav-sep">|</span>
                <NavLink to="/trainer/sessions" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} onClick={closeMenu}>My Sessions</NavLink>
              </>
            )}
            {user?.role === 'pet_owner' && (
              <>
                <span className="nav-sep">|</span>
                <NavLink to="/bookings" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} onClick={closeMenu}>My Bookings</NavLink>
              </>
            )}
            {user?.role === 'admin' && (
              <>
                <span className="nav-sep">|</span>
                <NavLink to="/admin/pet-owners" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} onClick={closeMenu}>Pet Owners</NavLink>
                <span className="nav-sep">|</span>
                <NavLink to="/admin/trainers" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} onClick={closeMenu}>Pet Trainers</NavLink>
                <span className="nav-sep">|</span>
                <NavLink to="/admin/revenue" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} onClick={closeMenu}>Revenue</NavLink>
                <span className="nav-sep">|</span>
                <NavLink to="/admin/reports" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} onClick={closeMenu}>Reports</NavLink>
                <span className="nav-sep">|</span>
                <NavLink to="/admin/reviews" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} onClick={closeMenu}>Flagged Reviews</NavLink>
              </>
            )}
            <span className="nav-sep">|</span>
            <NavLink to="/profile" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'} onClick={closeMenu}>Profile</NavLink>
          </div>
          <div className="nav-user">
            <span>{user?.name} ({formatRole(user?.role)})</span>
            <button onClick={handleLogout}>Logout</button>
          </div>
        </div>
      </nav>
      <main className="main-content">
        <div key={location.pathname} className="page-enter">
          {children}
        </div>
      </main>
    </div>
  )
}

export default Layout
