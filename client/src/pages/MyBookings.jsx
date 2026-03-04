import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../services/auth'
import { getMyBookings, cancelBooking } from '../services/bookings'
import { getPets } from '../services/pets'
import { createReview } from '../services/reviews'
import { Calendar, User, Clock, DollarSign, FileText, Star, ClipboardList } from 'lucide-react'
import { getAnimalEmoji } from '../constants/petOptions'
import { Navigate } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import ConfirmModal from '../components/ConfirmModal'
import { SkeletonCards } from '../components/Skeleton'
import { formatDateTime } from '../utils/format'
import './MyBookings.css'

const MyBookings = () => {
  const { user } = useAuth()
  const [bookings, setBookings] = useState([])
  const [pets, setPets] = useState([])
  const [petFilter, setPetFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [showReviewModal, setShowReviewModal] = useState(false)
  const [showViewReviewModal, setShowViewReviewModal] = useState(false)
  const [reviewBooking, setReviewBooking] = useState(null)
  const [reviewData, setReviewData] = useState({ rating: 5, review_text: '' })
  const [cancelBookingId, setCancelBookingId] = useState(null)

  useEffect(() => {
    if (user?.role === 'pet_owner') {
      loadBookings()
    }
  }, [user])

  const loadBookings = async () => {
    try {
      const [bookingsRes, petsRes] = await Promise.all([getMyBookings(), getPets()])
      const bookingsData = Array.isArray(bookingsRes?.data) ? bookingsRes.data : []
      const petsData = Array.isArray(petsRes?.data) ? petsRes.data : []
      setBookings(bookingsData)
      setPets(petsData)
    } catch (error) {
      console.error('Failed to load bookings:', error)
      if (error.response) {
        console.error('Error response:', error.response.data)
      }
      setBookings([])
      setPets([])
    } finally {
      setLoading(false)
    }
  }

  const handleCancelBooking = async (bookingId) => {
    try {
      await cancelBooking(bookingId)
      loadBookings()
      toast.success('Booking cancelled')
    } catch (error) {
      console.error('Failed to cancel booking:', error)
      toast.error(error.response?.data?.error || 'Failed to cancel booking')
    }
  }

  const doCancelBooking = () => {
    if (cancelBookingId) {
      handleCancelBooking(cancelBookingId)
      setCancelBookingId(null)
    }
  }

  const formatDate = formatDateTime

  const capitalize = (str) => {
    if (!str) return ''
    return str.charAt(0).toUpperCase() + str.slice(1)
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'scheduled': return '#C8A567'
      case 'completed': return '#27ae60'
      case 'cancelled': return '#e74c3c'
      default: return '#95a5a6'
    }
  }

  const canLeaveReview = (booking) => {
    if (booking.has_review) return false
    if (booking.is_cancelled || booking.status === 'cancelled') return false
    return new Date(booking.session_date) < new Date()
  }

  const openReviewModal = (booking) => {
    setReviewBooking(booking)
    setReviewData({ rating: 5, review_text: '' })
    setShowReviewModal(true)
  }

  const openViewReviewModal = (booking) => {
    setReviewBooking(booking)
    setShowViewReviewModal(true)
  }

  const handleReviewSubmit = async (e) => {
    e.preventDefault()
    if (!reviewBooking || !reviewData.rating) return
    try {
      await createReview({
        booking_id: reviewBooking.id,
        rating: reviewData.rating,
        review_text: reviewData.review_text.trim() || undefined,
      })
      setShowReviewModal(false)
      setReviewBooking(null)
      loadBookings()
      toast.success('Review submitted')
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to submit review')
    }
  }

  if (user?.role !== 'pet_owner') return <Navigate to="/" replace />
  if (loading) {
    return (
      <div className="my-bookings">
        <div className="page-header">
          <h1>My Bookings</h1>
        </div>
        <div className="bookings-list" style={{ marginTop: 24 }}>
          <SkeletonCards count={4} />
        </div>
      </div>
    )
  }

  const filteredBookings = petFilter
    ? bookings.filter(b => String(b.pet_id) === String(petFilter))
    : bookings

  return (
    <div className="my-bookings">
      <div className="page-header">
        <h1>My Bookings</h1>
      </div>

      {bookings.length > 0 && (
        <div className="bookings-filters-card">
          <div className="bookings-filters">
            <label htmlFor="pet-filter" className="filter-label">Filter by Pet:</label>
            <select
              id="pet-filter"
              value={petFilter}
              onChange={e => setPetFilter(e.target.value)}
              className="pet-filter-select"
            >
              <option value="">All Pets</option>
              {pets.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <span className="bookings-count">Showing {filteredBookings.length} booking{filteredBookings.length !== 1 ? 's' : ''}</span>
        </div>
      )}

      {bookings.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          heading="You haven't booked any sessions yet"
          description="Book a session from the Sessions page to see your bookings here."
          ctaLabel="Browse Sessions"
          ctaTo="/sessions"
        />
      ) : (
        <div className="bookings-list stagger-list">
          {filteredBookings.map(booking => (
            <div key={booking.id} className={`booking-card ${booking.is_cancelled || booking.status === 'cancelled' ? 'cancelled' : ''}`}>
              <div className="booking-card-header">
                <h3 className="booking-card-title">{booking.pet_name} — {capitalize(booking.session_type || 'individual')} Session</h3>
                <div className="booking-card-badges">
                  {(booking.is_cancelled || booking.status === 'cancelled') ? (
                    <span className="status-badge cancelled-badge">CANCELLED</span>
                  ) : (
                    <span
                      className="status-badge"
                      style={{ backgroundColor: getStatusColor(booking.status) }}
                    >
                      {booking.status}
                    </span>
                  )}
                </div>
              </div>
              <div className="booking-card-main">
                <div className="booking-card-row">
                  <User className="booking-card-icon" size={16} />
                  <span>{booking.trainer_name}</span>
                </div>
                <div className="booking-card-row">
                  <Calendar className="booking-card-icon" size={16} />
                  <span>{formatDate(booking.session_date)}</span>
                </div>
                <div className="booking-card-row">
                  <Clock className="booking-card-icon" size={16} />
                  <span>{booking.duration_minutes} min</span>
                </div>
                {booking.price != null && (
                  <div className="booking-card-row booking-card-price">
                    <DollarSign className="booking-card-icon" size={16} />
                    <span>{booking.price}</span>
                  </div>
                )}
                <div className="booking-card-row">
                  <span className="booking-card-icon">{getAnimalEmoji(booking.animal_type || booking.species)}</span>
                  <span>{booking.pet_name} ({booking.species})</span>
                </div>
                {booking.notes && (
                  <div className="booking-card-row booking-card-notes">
                    <FileText className="booking-card-icon" size={16} />
                    <span>{booking.notes}</span>
                  </div>
                )}
              </div>
              {(booking.is_cancelled || booking.status === 'cancelled') && booking.cancellation_reason && (
                <p className="booking-card-cancellation-reason">{booking.cancellation_reason}</p>
              )}
              <div className="booking-card-actions">
                {booking.has_review && (
                  <button onClick={() => openViewReviewModal(booking)} className="btn-view-review">View Review</button>
                )}
                {canLeaveReview(booking) && (
                  <button onClick={() => openReviewModal(booking)} className="btn-review"><Star size={14} fill="currentColor" /> Leave a Review</button>
                )}
                {booking.status === 'scheduled' && !booking.is_cancelled && (
                  <button onClick={() => setCancelBookingId(booking.id)} className="btn-cancel">Cancel Booking</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showViewReviewModal && reviewBooking?.review && (
        <div className="modal-overlay" onClick={() => setShowViewReviewModal(false)}>
          <div className="modal-content view-review-modal" onClick={e => e.stopPropagation()}>
            <h2>Your Review</h2>
            <p className="review-modal-trainer">Review for session with {reviewBooking.trainer_name}</p>
            <div className="view-review-content">
              <div className="view-review-rating">
                {[1, 2, 3, 4, 5].map(star => (
                  <span key={star} className={`star-display ${reviewBooking.review.rating >= star ? 'active' : ''}`}><Star size={20} fill="currentColor" /></span>
                ))}
              </div>
              {reviewBooking.review.review_text && (
                <p className="view-review-text">{reviewBooking.review.review_text}</p>
              )}
              <p className="view-review-date">Submitted {formatDate(reviewBooking.review.created_at)}</p>
            </div>
            <div className="form-actions">
              <button type="button" onClick={() => setShowViewReviewModal(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {showReviewModal && reviewBooking && (
        <div className="modal-overlay" onClick={() => setShowReviewModal(false)}>
          <div className="modal-content review-modal" onClick={e => e.stopPropagation()}>
            <h2>Leave a Review</h2>
            <p className="review-modal-trainer">Reviewing session with {reviewBooking.trainer_name}</p>
            <form onSubmit={handleReviewSubmit}>
              <div className="form-group">
                <label>Rating *</label>
                <div className="star-rating">
                  {[1, 2, 3, 4, 5].map(star => (
                    <button
                      key={star}
                      type="button"
                      className={`star-btn ${reviewData.rating >= star ? 'active' : ''}`}
                      onClick={() => setReviewData({ ...reviewData, rating: star })}
                    >
                      <Star size={24} fill="currentColor" />
                    </button>
                  ))}
                </div>
              </div>
              <div className="form-group">
                <label>Review (optional)</label>
                <textarea
                  value={reviewData.review_text}
                  onChange={e => setReviewData({ ...reviewData, review_text: e.target.value })}
                  rows="4"
                  placeholder="Share your experience..."
                />
              </div>
              <div className="form-actions">
                <button type="submit">Submit Review</button>
                <button type="button" onClick={() => setShowReviewModal(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={cancelBookingId != null}
        title="Cancel booking"
        message="Are you sure you want to cancel this booking?"
        confirmLabel="Cancel booking"
        onConfirm={doCancelBooking}
        onCancel={() => setCancelBookingId(null)}
      />
    </div>
  )
}

export default MyBookings
