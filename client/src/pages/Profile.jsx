import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Star } from 'lucide-react'
import { useAuth } from '../services/auth'
import { formatRole } from '../utils/format'
import { getTrainerReviews } from '../services/reviews'
import './Profile.css'

const Profile = () => {
  const { user, updateProfile, fetchUser } = useAuth()
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    bio: '',
    specialties: '',
    hourly_rate: ''
  })
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [reviews, setReviews] = useState([])

  useEffect(() => {
    if (user?.role === 'trainer') {
      getTrainerReviews(user.id)
        .then(res => setReviews(res.data || []))
        .catch(() => setReviews([]))
    }
  }, [user])

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || '',
        phone: user.phone || '',
        address: user.address || '',
        bio: user.bio || '',
        specialties: user.specialties || '',
        hourly_rate: user.hourly_rate ?? ''
      })
    }
  }, [user])

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      await updateProfile({
        ...formData,
        hourly_rate: formData.hourly_rate === '' ? null : Number(formData.hourly_rate)
      })
      setEditing(false)
      setMessage('Profile updated')
      toast.success('Profile updated')
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update profile'
      setMessage(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  if (!user) return null

  const isTrainer = user.role === 'trainer'

  return (
    <div className="profile">
      <h1>Profile</h1>
      {!editing ? (
        <div className="profile-view">
          <div className="profile-card">
            <p><strong>Name:</strong> {user.name}</p>
            <p><strong>Email:</strong> {user.email}</p>
            <p><strong>Role:</strong> {formatRole(user.role)}</p>
            {user.phone && <p><strong>Phone:</strong> {user.phone}</p>}
            {user.address && <p><strong>Address:</strong> {user.address}</p>}
            {isTrainer && (
              <>
                {user.bio && <p><strong>Bio:</strong><br />{user.bio}</p>}
                {user.specialties && <p><strong>Specialties:</strong> {user.specialties}</p>}
                {user.hourly_rate != null && <p><strong>Hourly Rate:</strong> ${user.hourly_rate}</p>}
              </>
            )}
          </div>
          {isTrainer && reviews.length > 0 && (
            <div className="profile-card profile-reviews">
              <p>
                <strong>Reviews:</strong>{' '}
                <Star size={14} fill="currentColor" className="profile-star" />{' '}
                {(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)} ({reviews.length})
              </p>
              {reviews.slice(0, 3).map(r => (
                <div key={r.id} className="profile-review-item">
                  <span className="profile-review-rating">
                    <Star size={14} fill="currentColor" /> {r.rating}
                  </span>
                  {r.review_text && <p className="profile-review-text">{r.review_text}</p>}
                  <span className="profile-review-by">— {r.owner_name}</span>
                </div>
              ))}
            </div>
          )}
          <button className="btn-edit" onClick={() => setEditing(true)}>Edit Profile</button>
        </div>
      ) : (
        <form className="profile-form" onSubmit={handleSubmit}>
          {message && <div className={message.includes('Failed') ? 'error' : 'success'}>{message}</div>}
          <div className="form-group">
            <label>Name</label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              required
            />
          </div>
          <div className="form-group">
            <label>Phone</label>
            <input type="tel" name="phone" value={formData.phone} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label>Address</label>
            <input
              type="text"
              name="address"
              value={formData.address}
              onChange={handleChange}
              placeholder="Street, city, state, zip"
            />
          </div>
          {isTrainer && (
            <>
              <div className="form-group">
                <label>Bio</label>
                <textarea
                  name="bio"
                  value={formData.bio}
                  onChange={handleChange}
                  rows={3}
                  placeholder="Tell clients about your experience..."
                />
              </div>
              <div className="form-group">
                <label>Specialties</label>
                <input
                  type="text"
                  name="specialties"
                  value={formData.specialties}
                  onChange={handleChange}
                  placeholder="e.g. obedience, agility, behavioral"
                />
              </div>
              <div className="form-group">
                <label>Hourly Rate ($)</label>
                <input
                  type="number"
                  name="hourly_rate"
                  value={formData.hourly_rate}
                  onChange={handleChange}
                  min="0"
                  step="0.01"
                  placeholder="50.00"
                />
              </div>
            </>
          )}
          <div className="form-actions">
            <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
            <button type="button" onClick={() => setEditing(false)} disabled={saving}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  )
}

export default Profile
