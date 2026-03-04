import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Star, CheckCircle } from 'lucide-react'
import { useAuth } from '../services/auth'
import { getFlaggedReviews, approveReview, deleteReview } from '../services/reviews'
import { Navigate } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import ConfirmModal from '../components/ConfirmModal'
import { SkeletonReviewList } from '../components/Skeleton'
import { formatDateTime } from '../utils/format'
import './AdminReviews.css'

const AdminReviews = () => {
  const { user } = useAuth()
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)

  useEffect(() => {
    if (user?.role === 'admin') {
      loadFlagged()
    }
  }, [user])

  const loadFlagged = async () => {
    try {
      const res = await getFlaggedReviews()
      setReviews(res.data || [])
    } catch (error) {
      console.error('Failed to load flagged reviews:', error)
      setReviews([])
    } finally {
      setLoading(false)
    }
  }

  const handleApprove = async (id) => {
    try {
      await approveReview(id)
      loadFlagged()
      toast.success('Review approved')
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to approve')
    }
  }

  const handleDelete = async (id) => {
    try {
      await deleteReview(id)
      loadFlagged()
      toast.success('Review deleted')
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete')
    }
  }

  const doDeleteReview = () => {
    if (confirmDeleteId) {
      handleDelete(confirmDeleteId)
      setConfirmDeleteId(null)
    }
  }

  const formatDate = formatDateTime

  if (user?.role !== 'admin') return <Navigate to="/" replace />
  if (loading) {
    return (
      <div className="admin-reviews">
        <h1>Flagged Reviews</h1>
        <SkeletonReviewList count={4} />
      </div>
    )
  }

  return (
    <div className="admin-reviews">
      <h1>Flagged Reviews</h1>
      {reviews.length === 0 ? (
        <EmptyState
          icon={CheckCircle}
          heading="No flagged reviews"
          description="You're all caught up! No reviews need moderation right now."
        />
      ) : (
        <div className="flagged-reviews-list">
          {reviews.map(review => (
            <div key={review.id} className="flagged-review-card">
              <div className="flagged-review-header">
                <span className="flagged-review-trainer">Trainer: {review.trainer_name}</span>
                <span className="flagged-review-date">{formatDate(review.created_at)}</span>
              </div>
              <div className="flagged-review-body">
                <div className="flagged-review-rating"><Star size={14} fill="currentColor" /> {review.rating}/5</div>
                {review.review_text && <p className="flagged-review-text">{review.review_text}</p>}
                <p className="flagged-review-by">— {review.owner_name}</p>
              </div>
              <div className="flagged-review-actions">
                <button className="btn-approve" onClick={() => handleApprove(review.id)}>
                  Approve
                </button>
                <button className="btn-delete" onClick={() => setConfirmDeleteId(review.id)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmDeleteId != null}
        title="Delete review"
        message="Are you sure you want to permanently delete this review?"
        confirmLabel="Delete"
        onConfirm={doDeleteReview}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  )
}

export default AdminReviews
