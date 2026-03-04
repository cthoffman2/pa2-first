import { useEffect, useState } from 'react'
import { Star, Users } from 'lucide-react'
import { useAuth } from '../services/auth'
import { getTrainersList, getTrainerDetail } from '../services/users'
import { Navigate } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import './AdminTrainers.css'

const BOOKINGS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'has', label: 'Has bookings' },
  { value: 'none', label: 'No bookings' },
]

const AdminTrainers = () => {
  const { user } = useAuth()
  const [trainers, setTrainers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [bookingsFilter, setBookingsFilter] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [selectedTrainer, setSelectedTrainer] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    if (user?.role === 'admin') {
      loadTrainers()
    }
  }, [user])

  const loadTrainers = async () => {
    setLoading(true)
    try {
      const res = await getTrainersList()
      setTrainers(res.data || [])
    } catch (error) {
      console.error('Failed to load trainers:', error)
      setTrainers([])
    } finally {
      setLoading(false)
    }
  }

  const openDetail = async (trainer) => {
    setSelectedTrainer(trainer)
    setDetail(null)
    setDetailLoading(true)
    try {
      const res = await getTrainerDetail(trainer.id)
      setDetail(res.data)
    } catch {
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const closeModal = () => {
    setSelectedTrainer(null)
    setDetail(null)
  }

  const matchesSearch = (t) => {
    if (!search.trim()) return true
    const q = search.trim().toLowerCase()
    return (t.name || '').toLowerCase().includes(q) || (t.email || '').toLowerCase().includes(q)
  }

  const matchesBookings = (t) => {
    if (!bookingsFilter) return true
    const has = (t.booking_count ?? 0) > 0
    if (bookingsFilter === 'has') return has
    if (bookingsFilter === 'none') return !has
    return true
  }

  const filtered = (trainers || []).filter(t => matchesSearch(t) && matchesBookings(t))

  if (user?.role !== 'admin') return <Navigate to="/" replace />
  if (loading) return <div className="admin-trainers">Loading...</div>

  return (
    <div className="admin-trainers">
      <h1>Pet Trainers</h1>

      <div className="trainers-toolbar">
        <input
          type="search"
          className="trainers-search"
          placeholder="Search by name or email..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <button
          type="button"
          className={`filter-toggle ${bookingsFilter ? 'active' : ''}`}
          onClick={() => setShowFilters(!showFilters)}
        >
          Filters { bookingsFilter ? '(on)' : '' }
        </button>
      </div>

      {showFilters && (
        <div className="trainers-filters">
          <div className="filter-group">
            <label>Bookings</label>
            <select value={bookingsFilter} onChange={e => setBookingsFilter(e.target.value)}>
              {BOOKINGS_FILTERS.map(f => (
                <option key={f.value || 'all'} value={f.value}>{f.label}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {(trainers || []).length === 0 ? (
        <EmptyState
          icon={Users}
          heading="No trainers registered yet"
          description="Trainer accounts will appear here once they sign up."
        />
      ) : (
      <div className="trainers-table-wrap">
        <table className="trainers-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th># Sessions</th>
              <th># Bookings</th>
              <th>Avg Rating</th>
              <th>Earnings</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(t => (
              <tr key={t.id} onClick={() => openDetail(t)} className="clickable">
                <td className="name-cell">{t.name || '—'}</td>
                <td>{t.email || '—'}</td>
                <td>{t.phone || '—'}</td>
                <td>{t.session_count ?? 0}</td>
                <td>{t.booking_count ?? 0}</td>
                <td>{t.avg_rating != null ? Number(t.avg_rating).toFixed(1) : '—'}</td>
                <td>${(t.total_earnings ?? 0).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="trainers-empty">No trainers match your filters.</p>
        )}
      </div>
      )}

      {selectedTrainer && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content trainer-detail-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{selectedTrainer.name || 'Trainer'}</h2>
              <button type="button" className="modal-close-btn" onClick={closeModal}>×</button>
            </div>
            {detailLoading ? (
              <p>Loading...</p>
            ) : detail ? (
              <>
                <section className="detail-section">
                  <h3>Contact</h3>
                  <p><strong>Name:</strong> {detail.name || '—'}</p>
                  <p><strong>Email:</strong> {detail.email || '—'}</p>
                  <p><strong>Phone:</strong> {detail.phone || '—'}</p>
                  {detail.bio && <p><strong>Bio:</strong> {detail.bio}</p>}
                  {detail.specialties && <p><strong>Specialties:</strong> {detail.specialties}</p>}
                </section>
                <section className="detail-section">
                  <h3>Summary</h3>
                  <p><strong>Sessions:</strong> {detail.session_count ?? 0}</p>
                  <p><strong>Bookings:</strong> {detail.booking_count ?? 0}</p>
                  <p><strong>Reviews:</strong> {detail.review_count ?? 0} (avg {detail.avg_rating != null ? Number(detail.avg_rating).toFixed(1) : '—'})</p>
                  <p><strong>Total earned:</strong> ${(detail.total_earnings ?? 0).toFixed(2)}</p>
                  <p><strong>Pending:</strong> ${(detail.pending_payments ?? 0).toFixed(2)}</p>
                </section>
                {detail.recent_sessions?.length > 0 && (
                  <section className="detail-section">
                    <h3>Recent sessions</h3>
                    <ul className="detail-list">
                      {detail.recent_sessions.map(s => (
                        <li key={s.id}>
                          {new Date(s.session_date).toLocaleDateString()} — {s.session_type || 'session'} ${s.price ?? 0} ({s.status || '—'})
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {detail.reviews?.length > 0 && (
                  <section className="detail-section">
                    <h3>Recent reviews</h3>
                    <ul className="detail-reviews-list">
                      {detail.reviews.map(r => (
                        <li key={r.id}>
                          <strong><Star size={12} fill="currentColor" /> {r.rating}</strong> — {r.owner_name} — {new Date(r.created_at).toLocaleDateString()}
                          {r.review_text && <div className="review-text">{r.review_text}</div>}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            ) : (
              <p>Could not load details.</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminTrainers
