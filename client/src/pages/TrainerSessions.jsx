import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../services/auth'
import { getMySessions, getSession, createSession, updateSession, deleteSession, normalizeSession, getSessionDateForInput } from '../services/sessions'
import { getTrainerStats, getSessionReviews } from '../services/reviews'
import { CalendarDays, User, Clock, Users, FileText, Star, CalendarPlus } from 'lucide-react'
import { ANIMAL_TYPES, getAnimalEmoji } from '../constants/petOptions'
import { formatDateTime, formatDateOnly } from '../utils/format'
import SessionRequirements from '../components/SessionRequirements'
import EmptyState from '../components/EmptyState'
import ConfirmModal from '../components/ConfirmModal'
import { SkeletonCards } from '../components/Skeleton'
import '../components/SessionRequirements.css'
import '../components/SessionCard.css'
import './TrainerSessions.css'

const TrainerSessions = () => {
  const { user } = useAuth()
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingSession, setEditingSession] = useState(null)
  const [trainerStats, setTrainerStats] = useState({ count: 0, avgRating: null })
  const [showViewReviewsModal, setShowViewReviewsModal] = useState(false)
  const [selectedSession, setSelectedSession] = useState(null)
  const [sessionReviews, setSessionReviews] = useState({ reviews: [], avgRating: null })
  const [sessionReviewsLoading, setSessionReviewsLoading] = useState(false)
  const [confirmAction, setConfirmAction] = useState(null) // { type: 'delete'|'cancel', sessionId }
  const [priceError, setPriceError] = useState('')

  const [formData, setFormData] = useState({
    session_type: 'individual',
    session_date: '',
    duration_minutes: 60,
    capacity: 1,
    min_participants: 1,
    price: '',
    notes: '',
    allowed_animal_types: [],
    allowed_breeds: 'All',
    spay_neuter_required: false,
    start_date: '',
    weeks_duration: '',
    sessions_per_week: '',
    recurring_schedule: ''
  })

  useEffect(() => {
    loadSessions()
  }, [])

  useEffect(() => {
    if (user?.role === 'trainer' && user?.id) {
      getTrainerStats(user.id)
        .then(res => {
          const d = res.data || {}
          setTrainerStats({
            count: d.count ?? 0,
            avgRating: d.avgRating ?? d.avg_rating ?? null
          })
        })
        .catch(() => {})
    }
  }, [user])

  const loadSessions = async () => {
    try {
      const res = await getMySessions()
      setSessions((res.data || []).map(normalizeSession))
    } catch (error) {
      console.error('Failed to load sessions:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e) => {
    const { name, type, value, checked } = e.target
    if (name === 'allowed_animal_types') {
      setFormData(prev => ({
        ...prev,
        allowed_animal_types: prev.allowed_animal_types.includes(value)
          ? prev.allowed_animal_types.filter(t => t !== value)
          : [...prev.allowed_animal_types, value]
      }))
      return
    }
    const next = { ...formData, [name]: type === 'checkbox' ? checked : (type === 'number' ? (value === '' ? '' : Number(value)) : value) }
    if (name === 'session_type') {
      if (value === 'individual') {
        next.capacity = 1
        next.min_participants = 1
      }
      if (value !== 'recurring_package') {
        next.start_date = ''
        next.weeks_duration = ''
        next.sessions_per_week = ''
        next.recurring_schedule = ''
      }
    }
    if (name === 'price') {
      const n = value === '' ? null : Number(value)
      if (n == null) {
        setPriceError('Session price is required')
      } else if (n < 30) {
        setPriceError('Session price must be at least $30')
      } else {
        setPriceError('')
      }
    }
    setFormData(next)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (priceError) return
    if (formData.session_type === 'recurring_package' && (!formData.start_date || !formData.weeks_duration)) {
      toast.error('Start date and number of weeks are required for Recurring Package')
      return
    }
    try {
      const basePayload = {
        session_date: formData.session_type === 'recurring_package' ? formData.start_date : formData.session_date,
        duration_minutes: formData.duration_minutes,
        session_type: formData.session_type,
        capacity: formData.capacity,
        min_participants: formData.min_participants,
        price: formData.price === '' ? null : Number(formData.price),
        notes: formData.notes,
        allowed_animal_types: formData.allowed_animal_types?.length ? formData.allowed_animal_types.join(',') : '',
        allowed_breeds: formData.allowed_breeds || 'All',
        spay_neuter_required: formData.spay_neuter_required
      }
      if (formData.session_type === 'recurring_package') {
        basePayload.start_date = formData.start_date
        const w = formData.weeks_duration
        basePayload.weeks_duration = (w !== '' && w != null && !Number.isNaN(Number(w))) ? Number(w) : null
        const spw = formData.sessions_per_week
        basePayload.sessions_per_week = (spw !== '' && spw != null && !Number.isNaN(Number(spw))) ? Number(spw) : null
        basePayload.recurring_schedule = formData.recurring_schedule != null ? String(formData.recurring_schedule).trim() : null
      }
      if (editingSession) {
        await updateSession(editingSession.id, basePayload)
      } else {
        await createSession(basePayload)
      }
      setShowForm(false)
      setEditingSession(null)
      resetForm()
      loadSessions()
      toast.success(editingSession ? 'Session updated' : 'Session created')
    } catch (error) {
      console.error('Failed to save session:', error)
      toast.error(error.response?.data?.error || 'Failed to save session')
    }
  }

  const resetForm = () => {
    setFormData({
      session_type: 'individual',
      session_date: '',
      duration_minutes: 60,
      capacity: 1,
      min_participants: 1,
      price: '',
      notes: '',
      allowed_animal_types: [],
      allowed_breeds: 'All',
      spay_neuter_required: false,
      start_date: '',
      weeks_duration: '',
      sessions_per_week: '',
      recurring_schedule: ''
    })
  }

  const handleEdit = async (session) => {
    try {
      const res = await getSession(session.id)
      const s = normalizeSession(res.data)
      setEditingSession(s)
      const allowedTypes = s.allowed_animal_types
        ? String(s.allowed_animal_types).split(',').map(x => x.trim()).filter(Boolean)
        : []
      // Use start_date, or for recurring packages fall back to session_date (backend sets SessionDate = StartDate on create)
      const dateSource = s.start_date ?? (s.session_type === 'recurring_package' ? s.session_date : null)
      const startDateForInput = dateSource
        ? (() => { const d = new Date(dateSource); return isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()
        : ''
      setFormData({
        session_type: s.session_type || 'individual',
        session_date: getSessionDateForInput(s),
        duration_minutes: s.duration_minutes ?? 60,
        capacity: s.capacity ?? 1,
        min_participants: s.min_participants ?? 1,
        price: s.price ?? '',
        notes: s.notes || '',
        allowed_animal_types: allowedTypes,
        allowed_breeds: s.allowed_breeds ?? 'All',
        spay_neuter_required: !!s.spay_neuter_required,
        start_date: startDateForInput,
        weeks_duration: s.weeks_duration != null ? String(s.weeks_duration) : '',
        sessions_per_week: s.sessions_per_week != null ? String(s.sessions_per_week) : '',
        recurring_schedule: s.recurring_schedule ?? ''
      })
      setShowForm(true)
    } catch (err) {
      console.error('Failed to load session for edit:', err)
      toast.error('Could not load session details')
    }
  }

  const handleStatusChange = async (sessionId, status) => {
    try {
      const payload = status === 'cancelled'
        ? { status, cancellation_reason: 'Cancelled by trainer' }
        : { status }
      await updateSession(sessionId, payload)
      loadSessions()
      toast.success('Session status updated')
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to update status')
    }
  }

  const handleDelete = async (id) => {
    try {
      await deleteSession(id)
      loadSessions()
      toast.success('Session deleted')
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to delete session')
    }
  }

  const doConfirmAction = () => {
    if (!confirmAction) return
    if (confirmAction.type === 'delete') {
      handleDelete(confirmAction.sessionId)
    } else if (confirmAction.type === 'cancel') {
      handleStatusChange(confirmAction.sessionId, 'cancelled')
    }
    setConfirmAction(null)
  }

  const formatDate = formatDateTime

  const openViewReviewsModal = async (session) => {
    setSelectedSession(session)
    setShowViewReviewsModal(true)
    setSessionReviewsLoading(true)
    setSessionReviews({ reviews: [], avgRating: null })
    try {
      const res = await getSessionReviews(session.id)
      const avg = res.data?.avgRating ?? res.data?.avg_rating ?? null
      setSessionReviews({ reviews: res.data?.reviews ?? [], avgRating: avg })
    } catch {
      setSessionReviews({ reviews: [], avgRating: null })
    } finally {
      setSessionReviewsLoading(false)
    }
  }

  const closeViewReviewsModal = () => {
    setShowViewReviewsModal(false)
    setSelectedSession(null)
  }
  
  const capitalize = (str) => str.charAt(0).toUpperCase() + str.slice(1)

  const getStatusColor = (status) => {
    switch (status) {
      case 'scheduled': return '#C8A567'
      case 'completed': return '#27ae60'
      case 'cancelled': return '#e74c3c'
      default: return '#95a5a6'
    }
  }

  if (user?.role !== 'trainer') return <Navigate to="/" replace />
  if (loading) {
    return (
      <div className="trainer-sessions">
        <div className="page-header">
          <div>
            <h1>My Sessions</h1>
          </div>
        </div>
        <div style={{ padding: '0 var(--space-3)' }}>
          <SkeletonCards count={6} />
        </div>
      </div>
    )
  }

  return (
    <div className="trainer-sessions">
      <div className="page-header">
        <div>
          <h1>My Sessions</h1>
        </div>
        <button onClick={() => { setEditingSession(null); resetForm(); setShowForm(true) }}>
          Create Session
        </button>
      </div>

      {showForm && (
        <div className="modal-overlay" onClick={() => { setShowForm(false); setEditingSession(null) }}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <h2>{editingSession ? 'Edit Session' : 'Create Session'}</h2>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Session Type *</label>
                <select
                  name="session_type"
                  value={formData.session_type}
                  onChange={handleChange}
                  required
                >
                  <option value="individual">Individual</option>
                  <option value="class">Class</option>
                  <option value="recurring_package">Recurring Package</option>
                </select>
              </div>
              {formData.session_type !== 'recurring_package' && (
                <div className="form-group">
                  <label>Date & Time *</label>
                  <input
                    type="datetime-local"
                    name="session_date"
                    value={formData.session_date}
                    onChange={handleChange}
                    required
                  />
                </div>
              )}
              {formData.session_type === 'recurring_package' && (
                <>
                  <div className="form-group">
                    <label>Start Date *</label>
                    <input
                      type="date"
                      name="start_date"
                      value={formData.start_date}
                      onChange={handleChange}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Number of Weeks *</label>
                    <input
                      type="number"
                      name="weeks_duration"
                      value={formData.weeks_duration}
                      onChange={handleChange}
                      min={1}
                      max={52}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Sessions per Week</label>
                    <input
                      type="number"
                      name="sessions_per_week"
                      value={formData.sessions_per_week}
                      onChange={handleChange}
                      min={1}
                      max={7}
                    />
                  </div>
                  <div className="form-group">
                    <label>Schedule Description</label>
                    <input
                      type="text"
                      name="recurring_schedule"
                      value={formData.recurring_schedule}
                      onChange={handleChange}
                      placeholder="e.g. Tuesdays 6PM"
                    />
                  </div>
                </>
              )}
              <div className="form-group">
                <label>Duration (minutes) *</label>
                <input
                  type="number"
                  name="duration_minutes"
                  value={formData.duration_minutes}
                  onChange={handleChange}
                  min="15"
                  step="15"
                  required
                />
              </div>
              {formData.session_type === 'class' && (
                <>
                  <div className="form-group">
                    <label>Capacity</label>
                    <input
                      type="number"
                      name="capacity"
                      value={formData.capacity}
                      onChange={handleChange}
                      min="1"
                    />
                  </div>
                  <div className="form-group">
                    <label>Min Participants</label>
                    <input
                      type="number"
                      name="min_participants"
                      value={formData.min_participants}
                      onChange={handleChange}
                      min="1"
                    />
                  </div>
                </>
              )}
              <div className="form-group">
                <label>Price ($) *</label>
                <input
                  type="number"
                  name="price"
                  value={formData.price}
                  onChange={handleChange}
                  min="30"
                  step="0.01"
                  required
                  placeholder="Enter price (min $30)"
                />
                <p className="form-hint">A 3% platform fee applies to paid sessions. You receive 97% of the session price. Minimum price is $30.</p>
                {priceError && <p className="form-error">{priceError}</p>}
              </div>
              <div className="form-group">
                <label>Allowed Animal Types</label>
                <div className="checkbox-group-row">
                  {ANIMAL_TYPES.map(t => (
                    <label key={t.value}>
                      <input
                        type="checkbox"
                        value={t.value}
                        checked={formData.allowed_animal_types.includes(t.value)}
                        onChange={handleChange}
                        name="allowed_animal_types"
                      />
                      {t.label}
                    </label>
                  ))}
                </div>
              </div>
              <div className="form-group">
                <label>Allowed Breeds</label>
                <input
                  type="text"
                  name="allowed_breeds"
                  value={formData.allowed_breeds}
                  onChange={handleChange}
                  placeholder="All or Labrador, Poodle, Golden Retriever"
                />
              </div>
              <div className="form-group checkbox-group">
                <label>
                  <input
                    type="checkbox"
                    name="spay_neuter_required"
                    checked={formData.spay_neuter_required}
                    onChange={handleChange}
                  />
                  Require pets to be spayed/neutered (dogs & cats only)
                </label>
              </div>
              <div className="form-group">
                <label>Notes</label>
                <textarea
                  name="notes"
                  value={formData.notes}
                  onChange={handleChange}
                  rows="3"
                />
              </div>
              <div className="form-actions">
                <button type="submit" disabled={!!priceError}>Save</button>
                <button type="button" onClick={() => { setShowForm(false); setEditingSession(null) }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showViewReviewsModal && selectedSession && (
        <div className="modal-overlay" onClick={closeViewReviewsModal}>
          <div className="modal-content modal-reviews" onClick={e => e.stopPropagation()}>
            <h2>Reviews — {formatDate(selectedSession.session_date)}</h2>
            {sessionReviewsLoading ? (
              <p>Loading...</p>
            ) : sessionReviews.reviews.length === 0 ? (
              <p>No reviews for this session.</p>
            ) : (
              <>
                {sessionReviews.avgRating != null && (
                  <div className="reviews-summary">
                    <span className="reviews-avg"><Star size={16} fill="currentColor" /> {sessionReviews.avgRating.toFixed(1)}</span>
                    <span>average ({sessionReviews.reviews.length} review{sessionReviews.reviews.length !== 1 ? 's' : ''})</span>
                  </div>
                )}
                <div className="reviews-list">
                  {sessionReviews.reviews.map(r => (
                    <div key={r.id} className="review-item">
                      <div className="review-item-header">
                        <span className="review-rating"><Star size={14} fill="currentColor" /> {r.rating}</span>
                        <span className="review-owner">{r.owner_name}</span>
                        <span className="review-date">{formatDate(r.created_at)}</span>
                      </div>
                      {r.pet_name && (
                        <div className="review-pet">Pet: {r.pet_name}</div>
                      )}
                      {r.review_text && (
                        <div className="review-text">{r.review_text}</div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
            <button type="button" className="modal-close" onClick={closeViewReviewsModal}>Close</button>
          </div>
        </div>
      )}

      {sessions.length === 0 ? (
        <EmptyState
          icon={CalendarPlus}
          heading="Create your first training session"
          description="Set up a session so pet owners can find and book you."
          ctaLabel="Create Session"
          onCtaClick={() => { setEditingSession(null); resetForm(); setShowForm(true) }}
        />
      ) : (
      <div className="sessions-list stagger-list">
        {sessions.map(session => {
          const enrolled = session.current_participants ?? 0
          const capacity = session.capacity ?? session.min_participants ?? 1
          const progressPct = capacity > 0 ? Math.min(100, (enrolled / capacity) * 100) : 0
          return (
          <div
            key={session.id}
            className={`session-card ${session.is_cancelled || session.status === 'cancelled' ? 'cancelled' : ''}`}
          >
            <div className="session-card-header">
              <h3 className="session-card-title">
                {session.session_type === 'recurring_package'
                  ? `Recurring Package — ${session.weeks_duration ?? '?'} weeks`
                  : session.pet_name
                    ? `${session.pet_name} — ${capitalize(session.session_type || 'individual')}`
                    : `${capitalize(session.session_type || 'individual')} Session`}
              </h3>
              <div className="session-card-badges">
                {session.session_type === 'recurring_package' && (
                  <span className="status-badge recurring-package-badge">Recurring Package</span>
                )}
                {(session.is_cancelled || session.status === 'cancelled') && (
                  <span className="status-badge cancelled-badge">CANCELLED</span>
                )}
                {!session.is_cancelled && session.status !== 'cancelled' && (
                  <span
                    className="status-badge"
                    style={{ backgroundColor: getStatusColor(session.status) }}
                  >
                    {session.status ? capitalize(session.status) : 'Scheduled'}
                  </span>
                )}
              </div>
              {(session.is_cancelled || session.status === 'cancelled') && session.cancellation_reason && (
                <p className="session-card-cancellation-reason">{session.cancellation_reason}</p>
              )}
            </div>
            <div className="session-card-main">
              <div className="session-card-row">
                <User className="session-card-row-icon" size={16} />
                <span><strong>Trainer:</strong> You</span>
              </div>
              <div className="session-card-row">
                <CalendarDays className="session-card-row-icon" size={16} />
                <span>
                  {session.session_type === 'recurring_package'
                    ? (session.start_date && session.end_date
                        ? <><strong>Dates:</strong> {formatDateOnly(session.start_date)} – {formatDateOnly(session.end_date)}</>
                        : <><strong>Date:</strong> {formatDate(session.session_date)}</>)
                    : <><strong>Date:</strong> {formatDate(session.session_date)}</>}
                </span>
              </div>
              {session.session_type === 'recurring_package' && session.recurring_schedule && (
                <div className="session-card-row">
                  <Clock className="session-card-row-icon" size={16} />
                  <span><strong>Schedule:</strong> {session.recurring_schedule}</span>
                </div>
              )}
              {session.price != null && (
                <div className="session-card-price">${session.price}</div>
              )}
              <div className="session-card-row">
                <Clock className="session-card-row-icon" size={16} />
                <span><strong>Duration:</strong> {session.duration_minutes} min</span>
              </div>
              <div className="session-card-enrollment">
                <Users className="session-card-row-icon" size={16} />
                <div className="session-card-enrollment-bar">
                  <div className="session-card-enrollment-fill" style={{ width: `${progressPct}%` }} />
                </div>
                <span><strong>{enrolled}/{capacity}</strong></span>
              </div>
              {session.notes && (
                <div className="session-card-row">
                  <FileText className="session-card-row-icon" size={16} />
                  <span><strong>Notes:</strong> {session.notes}</span>
                </div>
              )}
              {session.pet_name && (
                <div className="session-card-row">
                  <span className="session-card-row-icon">{getAnimalEmoji(session.animal_type || session.species)}</span>
                  <span><strong>Pet:</strong> {session.pet_name}</span>
                </div>
              )}
              {session.owner_name && (
                <div className="session-card-row">
                  <User className="session-card-row-icon" size={16} />
                  <span><strong>Owner:</strong> {session.owner_name}</span>
                </div>
              )}
            </div>
            <SessionRequirements session={session} />
            <div className="session-card-actions">
              {(session.review_count ?? 0) > 0 && (
                <button onClick={() => openViewReviewsModal(session)} className="view-reviews">
                  View Reviews
                </button>
              )}
              <button onClick={() => handleEdit(session)} className="edit">Edit</button>
              {session.status === 'scheduled' && (
                <>
                  <button onClick={() => handleStatusChange(session.id, 'completed')} className="complete">
                    Mark Complete
                  </button>
                  <button onClick={() => setConfirmAction({ type: 'cancel', sessionId: session.id })} className="cancel">
                    Cancel
                  </button>
                </>
              )}
              <button onClick={() => setConfirmAction({ type: 'delete', sessionId: session.id })} className="delete">Delete</button>
            </div>
          </div>
          )
        })}
      </div>
      )}

      <ConfirmModal
        isOpen={confirmAction != null}
        title={confirmAction?.type === 'delete' ? 'Delete session' : 'Cancel session'}
        message={confirmAction?.type === 'delete'
          ? 'Are you sure you want to delete this session? All bookings will be cancelled.'
          : 'Are you sure you want to cancel this session? Pet owners will be notified.'}
        confirmLabel={confirmAction?.type === 'delete' ? 'Delete' : 'Cancel session'}
        onConfirm={doConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  )
}

export default TrainerSessions
