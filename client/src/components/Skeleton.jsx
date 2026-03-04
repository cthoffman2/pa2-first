/**
 * Reusable skeleton loaders with shimmer. Use during data fetch to show layout shape.
 */
import './Skeleton.css'

export function Skeleton({ className = '', style = {}, width, height }) {
  const s = { ...(width && { width }), ...(height && { height }), ...style }
  return <span className={`skeleton ${className}`.trim()} style={s} aria-hidden />
}

/** Row of stat cards (e.g. dashboard metrics) */
export function SkeletonStats({ count = 4 }) {
  return (
    <div className="skeleton-stats skeleton-stats--row">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-stat-card">
          <Skeleton className="skeleton-stat-value" height={32} />
          <Skeleton className="skeleton-stat-label" height={14} />
        </div>
      ))}
    </div>
  )
}

function SkeletonCardBlock() {
  return (
    <div className="skeleton-card">
      <Skeleton className="skeleton-card-title" height={22} />
      <Skeleton className="skeleton-card-line" height={14} />
      <Skeleton className="skeleton-card-line" height={14} />
      <Skeleton className="skeleton-card-line" height={14} />
      <Skeleton className="skeleton-card-line" height={14} />
    </div>
  )
}

/** Grid of card-shaped skeletons (sessions, bookings) */
export function SkeletonCards({ count = 6 }) {
  return (
    <div className="skeleton-cards">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCardBlock key={i} />
      ))}
    </div>
  )
}

/** Card blocks only (no grid wrapper) - for use inside parent grid e.g. pets-grid */
export function SkeletonCardItems({ count = 6 }) {
  return Array.from({ length: count }).map((_, i) => (
    <SkeletonCardBlock key={i} />
  ))
}

/** Table with header + rows */
export function SkeletonTable({ rows = 5, cols = 4 }) {
  return (
    <div className="skeleton-table-wrap">
      <table className="skeleton-table">
        <thead>
          <tr>
            {Array.from({ length: cols }).map((_, i) => (
              <th key={i}><Skeleton height={14} /></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, i) => (
            <tr key={i}>
              {Array.from({ length: cols }).map((_, j) => (
                <td key={j}><Skeleton height={14} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Chart placeholder */
export function SkeletonChart({ height = 260 }) {
  return <Skeleton className="skeleton-chart" height={height} style={{ width: '100%' }} />
}

/** List of line items (upcoming sessions, reviews) */
export function SkeletonList({ count = 5 }) {
  return (
    <ul className="skeleton-list">
      {Array.from({ length: count }).map((_, i) => (
        <li key={i} className="skeleton-list-item">
          <Skeleton height={14} />
          <Skeleton height={14} width={80} />
        </li>
      ))}
    </ul>
  )
}

/** Section with title + content area */
export function SkeletonSection({ hasTitle = true, children }) {
  return (
    <section className="dashboard-section dashboard-card">
      {hasTitle && <Skeleton className="skeleton-section-title" height={20} />}
      {children}
    </section>
  )
}

/** Pet quick cards grid */
export function SkeletonPetCards({ count = 4 }) {
  return (
    <div className="dashboard-pets-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 'var(--space-2)' }}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-pet-card">
          <Skeleton className="skeleton-pet-avatar" />
          <Skeleton className="skeleton-pet-name" />
          <Skeleton className="skeleton-pet-breed" />
        </div>
      ))}
    </div>
  )
}

/** Dashboard bottom mini stats (3 items) */
export function SkeletonStatsMini() {
  return (
    <section className="skeleton-stats-mini">
      {[1, 2, 3].map((i) => (
        <div key={i} className="skeleton-stat-mini">
          <Skeleton height={24} width={36} />
          <Skeleton height={12} width={48} />
        </div>
      ))}
    </section>
  )
}

/** Trainer earnings: 2 summary cards + breakdown + table */
export function SkeletonEarnings() {
  return (
    <div className="trainer-earnings">
      <Skeleton height={16} width={160} style={{ marginBottom: 8 }} />
      <Skeleton height={32} width={280} style={{ marginBottom: 24 }} />
      <div className="earnings-cards" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 24, marginBottom: 32 }}>
        <div className="skeleton-card">
          <Skeleton height={28} width={80} style={{ marginBottom: 8 }} />
          <Skeleton height={14} width={120} />
        </div>
        <div className="skeleton-card">
          <Skeleton height={28} width={80} style={{ marginBottom: 8 }} />
          <Skeleton height={14} width={160} />
        </div>
      </div>
      <div className="skeleton-card" style={{ marginBottom: 24, padding: 24 }}>
        <Skeleton height={20} width={200} style={{ marginBottom: 16 }} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <Skeleton height={48} />
          <Skeleton height={48} />
        </div>
      </div>
      <div className="skeleton-card" style={{ padding: 24 }}>
        <Skeleton height={20} width={180} style={{ marginBottom: 16 }} />
        <SkeletonTable rows={10} cols={4} />
      </div>
    </div>
  )
}

/** Admin reviews: list of review cards */
export function SkeletonReviewList({ count = 4 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
            <Skeleton height={14} width={140} />
            <Skeleton height={14} width={100} />
          </div>
          <Skeleton height={14} width="100%" style={{ marginBottom: 8 }} />
          <Skeleton height={14} width="80%" />
        </div>
      ))}
    </div>
  )
}
