/**
 * Legendary Training Services: circle logo (same crop everywhere).
 * Usage: <Logo size={320} /> or <Logo size={40} />
 */
import './Logo.css'

const Logo = ({ size = 40, className = '' }) => (
  <div
    className={`app-logo-wrap ${className}`.trim()}
    style={{ width: size, height: size }}
  >
    <img
      src="/logo.png"
      alt="Legendary Training Services"
      className="app-logo-img"
    />
  </div>
)

export default Logo
