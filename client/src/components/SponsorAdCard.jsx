/**
 * Thin horizontal sponsored banner. Icon | text | link. Pet owners and trainers only (not admin).
 */
import { ShoppingCart, ChevronRight } from 'lucide-react'
import './SponsorAdCard.css'

export default function SponsorAdCard({ title, description, shopUrl = '#', icon: Icon }) {
  const IconEl = Icon || ShoppingCart
  return (
    <div className="sponsor-ad-banner">
      <span className="sponsor-ad-badge">Sponsored</span>
      <div className="sponsor-ad-banner-inner">
        <span className="sponsor-ad-icon" aria-hidden>
          <IconEl size={18} strokeWidth={2} />
        </span>
        <div className="sponsor-ad-content">
          <span className="sponsor-ad-title">{title}</span>
          <span className="sponsor-ad-desc">{description}</span>
        </div>
        <a
          href={shopUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="sponsor-ad-link"
        >
          Shop Now <ChevronRight size={14} aria-hidden />
        </a>
      </div>
    </div>
  )
}
