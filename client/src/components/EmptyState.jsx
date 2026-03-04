import { Link } from 'react-router-dom'
import './EmptyState.css'

/**
 * Reusable empty state: icon, heading, description, optional CTA (Link or button).
 * @param {React.Component} icon - Lucide icon component (e.g. Calendar)
 * @param {string} heading
 * @param {string} description
 * @param {string} [ctaLabel] - Button/link text
 * @param {string} [ctaTo] - If set, render <Link to={ctaTo}>
 * @param {function} [onCtaClick] - If set (and no ctaTo), render <button onClick={onCtaClick}>
 * @param {string} [className] - Extra class for wrapper
 */
export default function EmptyState({ icon: Icon, heading, description, ctaLabel, ctaTo, onCtaClick, className = '' }) {
  const hasCta = ctaLabel && (ctaTo || onCtaClick)
  return (
    <div className={`empty-state ${className}`.trim()} role="status" aria-live="polite">
      {Icon && (
        <div className="empty-state-icon" aria-hidden>
          <Icon size={48} strokeWidth={1.25} />
        </div>
      )}
      <h3 className="empty-state-heading">{heading}</h3>
      <p className="empty-state-description">{description}</p>
      {hasCta && (
        <div className="empty-state-cta">
          {ctaTo ? (
            <Link to={ctaTo} className="empty-state-btn">
              {ctaLabel}
            </Link>
          ) : (
            <button type="button" className="empty-state-btn" onClick={onCtaClick}>
              {ctaLabel}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
