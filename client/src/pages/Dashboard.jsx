import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../services/auth'
import { formatRole, formatDateTime } from '../utils/format'
import { getPets } from '../services/pets'
import { getMyBookings } from '../services/bookings'
import { getMySessions } from '../services/sessions'
import { getTrainerStats, getTrainerReviews } from '../services/reviews'
import { getTrainerEarnings } from '../services/payments'
import { getDashboardData } from '../services/reports'
import { Calendar, PawPrint, ClipboardList, Plus, ArrowRight, Star, DollarSign, Users, UserCircle, BookOpen, AlertCircle, FileText, ChevronUp, ChevronDown, CalendarX2 } from 'lucide-react'
import { getAnimalEmoji } from '../constants/petOptions'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import SponsorAdCard from '../components/SponsorAdCard'
import EmptyState from '../components/EmptyState'
import { Skeleton, SkeletonStats, SkeletonList, SkeletonSection, SkeletonPetCards, SkeletonStatsMini, SkeletonChart, SkeletonReviewList } from '../components/Skeleton'
import './Dashboard.css'

function AdminDashboardContent ({ user, loading, adminData }) {
  const m = adminData?.metrics || {}
  const formatDate = formatDateTime
  return (
    <div className="dashboard dashboard-admin">
      <section className="dashboard-hero dashboard-hero-admin admin-hero">
        <h1 className="dashboard-hero-title">Admin Dashboard</h1>
        <p className="dashboard-hero-tagline">Platform Overview & Management</p>
      </section>
      {loading && !adminData ? (
        <div className="dashboard dashboard-admin">
          <section className="dashboard-hero dashboard-hero-admin admin-hero">
            <Skeleton height={32} width={280} style={{ marginBottom: 8 }} />
            <Skeleton height={18} width={240} />
          </section>
          <section className="admin-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 16 }}>
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="admin-metric-card" style={{ minHeight: 100 }}>
                <Skeleton height={28} width={28} style={{ marginBottom: 8 }} />
                <Skeleton height={28} width={80} style={{ marginBottom: 4 }} />
                <Skeleton height={14} width={100} />
              </div>
            ))}
          </section>
          <section className="admin-section">
            <Skeleton className="skeleton-section-title" height={20} style={{ width: 140, marginBottom: 16 }} />
            <div className="admin-quick-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} height={72} width={160} style={{ borderRadius: 12 }} />
              ))}
            </div>
          </section>
          <div className="admin-grid">
            <SkeletonSection hasTitle>
              <SkeletonList count={5} />
            </SkeletonSection>
            <SkeletonSection hasTitle>
              <SkeletonList count={5} />
            </SkeletonSection>
          </div>
          <section className="admin-section admin-card">
            <Skeleton height={20} width={200} style={{ marginBottom: 16 }} />
            <SkeletonChart height={260} />
          </section>
        </div>
      ) : adminData ? (
        <>
          <section className="admin-metrics">
            <div className="admin-metric-card">
              <DollarSign className="admin-metric-icon" size={28} aria-hidden />
              <span className="admin-metric-value">${(m.total_revenue ?? 0).toFixed(2)}</span>
              <span className="admin-metric-label">Total Revenue</span>
              <span className={`admin-metric-trend ${(m.revenue_trend ?? 0) >= 0 ? 'up' : 'down'}`}>
                {(m.revenue_trend ?? 0) >= 0 ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                {Math.abs(m.revenue_trend ?? 0)}% vs last month
              </span>
            </div>
            <div className="admin-metric-card">
              <Users className="admin-metric-icon" size={28} aria-hidden />
              <span className="admin-metric-value">{m.active_trainers ?? 0}</span>
              <span className="admin-metric-label">Active Trainers</span>
            </div>
            <div className="admin-metric-card">
              <UserCircle className="admin-metric-icon" size={28} aria-hidden />
              <span className="admin-metric-value">{m.pet_owners ?? 0}</span>
              <span className="admin-metric-label">Pet Owners</span>
            </div>
            <div className="admin-metric-card">
              <BookOpen className="admin-metric-icon" size={28} aria-hidden />
              <span className="admin-metric-value">{m.bookings_this_month ?? 0}</span>
              <span className="admin-metric-label">Bookings (This Month)</span>
            </div>
            <div className="admin-metric-card metric-card-alert">
              {(m.pending_payments ?? 0) > 0 && <span className="admin-metric-badge">{m.pending_payments}</span>}
              <AlertCircle className="admin-metric-icon" size={28} aria-hidden />
              <span className="admin-metric-value">${(m.pending_payments_amount ?? 0).toFixed(2)}</span>
              <span className="admin-metric-label">Pending Payments</span>
            </div>
            <div className="admin-metric-card metric-card-alert">
              {(m.flagged_reviews ?? 0) > 0 && <span className="admin-metric-badge alert">{m.flagged_reviews}</span>}
              <FileText className="admin-metric-icon" size={28} aria-hidden />
              <span className="admin-metric-value">{m.flagged_reviews ?? 0}</span>
              <span className="admin-metric-label">Flagged Reviews</span>
            </div>
          </section>
          <section className="admin-section">
            <h2 className="admin-section-title">Quick Actions</h2>
            <div className="admin-quick-actions">
              <Link to="/admin/reports" className="admin-action-card primary">
                <FileText size={28} />
                <span>View Reports</span>
              </Link>
              <Link to="/admin/pet-owners" className="admin-action-card">
                <UserCircle size={28} />
                <span>Manage Pet Owners</span>
              </Link>
              {(m.flaggedReviews ?? 0) > 0 && (
                <Link to="/admin/reviews" className="admin-action-card alert">
                  <AlertCircle size={28} />
                  <span>Review Flagged Content</span>
                  <span className="admin-action-badge">{m.flaggedReviews}</span>
                </Link>
              )}
              <Link to="/admin/trainers" className="admin-action-card">
                <Users size={28} />
                <span>Manage Trainers</span>
              </Link>
              <Link to="/admin/revenue" className="admin-action-card">
                <DollarSign size={28} />
                <span>Revenue Management</span>
              </Link>
            </div>
          </section>
          <div className="admin-grid">
            <section className="admin-section admin-card">
              <div className="admin-section-header">
                <h2 className="admin-section-title">Recent Bookings</h2>
                <Link to="/admin/reports" className="admin-view-all">View All</Link>
              </div>
              {adminData.latest_bookings?.length > 0 ? (
                <ul className="admin-activity-list">
                  {adminData.latest_bookings.map(b => (
                    <li key={b.id} className="admin-activity-item">
                      <span className="admin-activity-date">{formatDate(b.session_date)}</span>
                      <span className="admin-activity-main">{b.owner_name} → {b.trainer_name}</span>
                      <span className={`admin-activity-status status-${(b.status || 'scheduled').toLowerCase()}`}>{b.status || 'scheduled'}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="admin-empty">No recent bookings</p>
              )}
            </section>
            <section className="admin-section admin-card">
              <div className="admin-section-header">
                <h2 className="admin-section-title">Recent Reviews</h2>
                <Link to="/admin/reports" className="admin-view-all">View All</Link>
              </div>
              {adminData.latest_reviews?.length > 0 ? (
                <ul className="admin-activity-list">
                  {adminData.latest_reviews.map(r => (
                    <li key={r.id} className="admin-activity-item">
                      <span className="admin-activity-rating"><Star size={12} fill="currentColor" /> {r.rating}</span>
                      <span className="admin-activity-main">{r.trainer_name}</span>
                      <span className="admin-activity-date">{formatDate(r.created_at)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="admin-empty">No recent reviews</p>
              )}
            </section>
          </div>
          {adminData.revenue_chart?.length > 0 && (
            <section className="admin-section admin-card">
              <h2 className="admin-section-title">Revenue (Last 30 Days)</h2>
              <div className="admin-chart-wrap">
                <AdminRevenueChart data={adminData.revenue_chart} />
              </div>
            </section>
          )}
          {(adminData.alerts?.pending_payments?.length > 0 || adminData.alerts?.flagged_reviews > 0 || adminData.alerts?.sessions_below_enrollment?.length > 0) && (
            <section className="admin-section admin-alerts">
              <h2 className="admin-section-title">Alerts</h2>
              <div className="admin-alerts-list">
                {adminData.alerts.pending_payments?.length > 0 && (
                  <div className="admin-alert">
                    <AlertCircle size={20} />
                    <span>Pending payments: ${adminData.metrics?.pending_payments_amount != null ? Number(adminData.metrics.pending_payments_amount).toFixed(2) : '0'} across {adminData.alerts.pending_payments.length} items</span>
                    <Link to="/admin/revenue" className="admin-alert-link">Review →</Link>
                  </div>
                )}
                {adminData.alerts.flagged_reviews > 0 && (
                  <div className="admin-alert">
                    <AlertCircle size={20} />
                    <span>{adminData.alerts.flagged_reviews} flagged review(s) require moderation</span>
                    <Link to="/admin/reviews" className="admin-alert-link">Review →</Link>
                  </div>
                )}
                {adminData.alerts.sessions_below_enrollment?.length > 0 && (
                  <div className="admin-alert">
                    <AlertCircle size={20} />
                    <span>{adminData.alerts.sessions_below_enrollment.length} class session(s) below minimum enrollment</span>
                    <Link to="/admin/reports" className="admin-alert-link">Reports →</Link>
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="admin-loading">Failed to load dashboard.</div>
      )}
    </div>
  )
}

function Dashboard() {
  const { user } = useAuth()
  const [pets, setPets] = useState([])
  const [bookings, setBookings] = useState([])
  const [sessions, setSessions] = useState([])
  const [trainerStats, setTrainerStats] = useState({ count: 0, avg_rating: null })
  const [trainerReviews, setTrainerReviews] = useState([])
  const [trainerEarnings, setTrainerEarnings] = useState({ pending_earnings: 0, total_earnings: 0 })
  const [adminData, setAdminData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadData()
  }, [user?.id, user?.role])

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAdminData()
    }
  }, [user?.role])

  const loadAdminData = async () => {
    setLoading(true)
    try {
      const res = await getDashboardData()
      setAdminData(res.data)
    } catch (err) {
      console.error('Failed to load admin dashboard:', err)
      setAdminData(null)
    } finally {
      setLoading(false)
    }
  }

  const loadData = async () => {
    try {
      if (user?.role === 'admin') {
        setLoading(false)
        return
      }
      if (user?.role === 'trainer' && user?.id) {
        const [sessRes, statsRes, reviewsRes, earningsRes] = await Promise.all([
          getMySessions(),
          getTrainerStats(user.id),
          getTrainerReviews(user.id),
          getTrainerEarnings()
        ])
        setSessions(Array.isArray(sessRes?.data) ? sessRes.data : [])
        setTrainerStats(statsRes?.data ?? { count: 0, avg_rating: null })
        setTrainerReviews(Array.isArray(reviewsRes?.data) ? reviewsRes.data : [])
        setTrainerEarnings(earningsRes?.data ?? { pending_earnings: 0, total_earnings: 0 })
        setLoading(false)
        return
      }
      const promises = [getPets()]
      if (user?.role === 'pet_owner') {
        promises.push(getMyBookings())
      }
      const results = await Promise.all(promises)
      setPets(Array.isArray(results[0]?.data) ? results[0].data : [])
      if (user?.role === 'pet_owner' && results[1]) {
        const data = Array.isArray(results[1].data) ? results[1].data : []
        setBookings(data)
      }
    } catch (error) {
      console.error('Failed to load dashboard data:', error)
    } finally {
      setLoading(false)
    }
  }

  const formatDate = formatDateTime
  const capitalize = (str) => str ? str.charAt(0).toUpperCase() + str.slice(1) : ''

  if (loading && user?.role !== 'admin') {
    const isTrainer = user?.role === 'trainer'
    return (
      <div className={`dashboard ${isTrainer ? 'dashboard-trainer' : 'dashboard-pet-owner'}`}>
        <section className={`dashboard-hero ${isTrainer ? 'dashboard-hero-trainer' : ''}`}>
          <Skeleton height={36} width={320} style={{ marginBottom: 8 }} />
          <Skeleton height={18} width={280} />
          {!isTrainer && <Skeleton height={44} width={160} style={{ marginTop: 16, borderRadius: 8 }} />}
        </section>
        <section className="dashboard-section">
          <Skeleton height={24} width={120} style={{ marginBottom: 16 }} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={88} width={140} style={{ borderRadius: 12 }} />
            ))}
            {isTrainer && <Skeleton height={88} width={140} style={{ borderRadius: 12 }} />}
          </div>
        </section>
        <div className="dashboard-grid">
          <SkeletonSection hasTitle>
            <SkeletonList count={4} />
          </SkeletonSection>
          <SkeletonSection hasTitle>
            {isTrainer ? <SkeletonReviewList count={3} /> : <SkeletonPetCards count={4} />}
          </SkeletonSection>
        </div>
        {isTrainer ? (
          <section className="dashboard-section dashboard-card">
            <Skeleton height={20} width={160} style={{ marginBottom: 12 }} />
            <div style={{ display: 'flex', gap: 24 }}>
              <Skeleton height={48} width={140} />
              <Skeleton height={48} width={140} />
            </div>
          </section>
        ) : (
          <SkeletonStatsMini />
        )}
      </div>
    )
  }

  // Admin dashboard
  if (user?.role === 'admin') {
    return <AdminDashboardContent user={user} loading={loading} adminData={adminData} />
  }

  // Pet owner dashboard
  if (user?.role === 'pet_owner') {
    const upcomingBookings = bookings
      .filter(b => !b.is_cancelled && b.status !== 'cancelled' && new Date(b.session_date) > new Date())
      .sort((a, b) => new Date(a.session_date) - new Date(b.session_date))
    const displayPets = pets.slice(0, 4)
    const hasMorePets = pets.length > 4

    return (
      <div className="dashboard dashboard-pet-owner">
        {/* Hero */}
        <section className="dashboard-hero">
          <h1 className="dashboard-hero-title">Find Your Perfect Training Session</h1>
          <p className="dashboard-hero-tagline">
            Connect with expert trainers and give your pets the best care
          </p>
          <Link to="/sessions" className="dashboard-hero-cta">
            <span>Browse Sessions</span>
            <ArrowRight className="hero-cta-icon" size={18} />
          </Link>
        </section>

        {/* Quick Actions */}
        <section className="dashboard-section">
          <h2 className="dashboard-section-title">Quick Actions</h2>
          <div className="dashboard-quick-actions">
            <Link to="/sessions" className="quick-action-card quick-action-book">
              <Calendar className="quick-action-icon" size={28} />
              <span className="quick-action-label">Book a Session</span>
              <span className="quick-action-desc">Find & book training</span>
            </Link>
            <Link to="/pets" className="quick-action-card quick-action-pets">
              <PawPrint className="quick-action-icon" size={28} />
              <span className="quick-action-label">Manage My Pets</span>
              <span className="quick-action-desc">Add or edit pets</span>
            </Link>
            <Link to="/bookings" className="quick-action-card quick-action-bookings">
              <ClipboardList className="quick-action-icon" size={28} />
              <span className="quick-action-label">View My Bookings</span>
              <span className="quick-action-desc">See all bookings</span>
            </Link>
          </div>
        </section>

        {/* Two-column: Upcoming + Pets */}
        <div className="dashboard-grid">
          {/* Upcoming Sessions */}
          <section className="dashboard-section dashboard-card">
            <h2 className="dashboard-section-title">Upcoming Sessions</h2>
            {upcomingBookings.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                heading="You haven't booked any sessions yet"
                description="Browse sessions and book your first training."
                ctaLabel="Browse Sessions"
                ctaTo="/sessions"
                className="inline"
              />
            ) : (
              <ul className="upcoming-list">
                {upcomingBookings.map(booking => (
                  <li key={booking.id} className="upcoming-item">
                    <div className="upcoming-details">
                      <span className="upcoming-trainer">{booking.trainer_name}</span>
                      <span className="upcoming-date">{formatDate(booking.session_date)}</span>
                      <span className="upcoming-pet">with {booking.pet_name}</span>
                    </div>
                    <Link to="/bookings" className="upcoming-link">View Details <ArrowRight size={14} className="inline-icon" /></Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* My Pets Quick View */}
          <section className="dashboard-section dashboard-card">
            <div className="dashboard-section-header">
              <h2 className="dashboard-section-title">My Pets</h2>
              {hasMorePets && <Link to="/pets" className="dashboard-view-all">View All</Link>}
            </div>
            {displayPets.length === 0 ? (
              <EmptyState
                icon={PawPrint}
                heading="Add your first pet to get started"
                description="Register your pet to book training sessions."
                ctaLabel="Add Pet"
                ctaTo="/pets"
                className="inline"
              />
            ) : (
              <>
                <div className="dashboard-pets-grid">
                  {displayPets.map(pet => (
                    <Link to="/pets" key={pet.id} className="pet-quick-card">
                      <div className="pet-quick-photo">{getAnimalEmoji(pet.animal_type || pet.species)}</div>
                      <span className="pet-quick-name">{pet.name}</span>
                      <span className="pet-quick-breed">{pet.breed || (pet.animal_type || pet.species || '').replace('_', ' ')}</span>
                    </Link>
                  ))}
                </div>
                <Link to="/pets" className="dashboard-add-pet">
                  + Add New Pet
                </Link>
              </>
            )}
          </section>
        </div>

        {/* Stats - smaller, at bottom */}
        <section className="dashboard-stats-bottom">
          <div className="stat-mini">
            <span className="stat-mini-value">{pets.length}</span>
            <span className="stat-mini-label">Pets</span>
          </div>
          <div className="stat-mini">
            <span className="stat-mini-value">{bookings.filter(b => !b.is_cancelled && b.status !== 'cancelled').length}</span>
            <span className="stat-mini-label">Total Bookings</span>
          </div>
          <div className="stat-mini">
            <span className="stat-mini-value">{upcomingBookings.length}</span>
            <span className="stat-mini-label">Upcoming</span>
          </div>
        </section>

        <section className="sponsor-ads-section" aria-label="Partner offers">
          <h2 className="sponsor-ads-section-title">Partner Offers</h2>
          <div className="sponsor-ads-grid">
            <SponsorAdCard
              title="Premium Dog Food"
              description="20% off for LTS members. Quality nutrition for active dogs."
              shopUrl="#"
            />
            <SponsorAdCard
              title="Healthy Treats for Training"
              description="Natural rewards that trainers and pets love. Shop now."
              shopUrl="#"
            />
          </div>
        </section>
      </div>
    )
  }

  // Trainer dashboard
  if (user?.role === 'trainer') {
    const now = new Date()
    const endOfWeek = new Date(now)
    endOfWeek.setDate(endOfWeek.getDate() + 7)
    const activeSessions = sessions.filter(s => !s.is_cancelled && s.status !== 'cancelled')
    const upcomingSessions = activeSessions
      .filter(s => new Date(s.session_date) > now)
      .sort((a, b) => new Date(a.session_date) - new Date(b.session_date))
    const upcomingThisWeek = upcomingSessions
      .filter(s => new Date(s.session_date) <= endOfWeek)
      .slice(0, 5)
    const totalBookings = activeSessions.filter(s =>
      (s.pet_id != null) || ((s.current_participants ?? 0) > 0)
    ).length
    const capitalize = (str) => str ? str.charAt(0).toUpperCase() + str.slice(1) : ''

    return (
      <div className="dashboard dashboard-trainer">
        <section className="dashboard-hero dashboard-hero-trainer">
          <h1 className="dashboard-hero-title">Welcome back, {user?.name}!</h1>
          <p className="dashboard-hero-tagline">Manage your sessions and grow your training business</p>
        </section>

        <section className="dashboard-section">
          <div className="dashboard-stats-row">
            <div className="stat-card stat-trainer">
              <span className="stat-value">{activeSessions.length}</span>
              <span className="stat-label">Total Sessions</span>
            </div>
            <div className="stat-card stat-trainer">
              <span className="stat-value">{upcomingSessions.length}</span>
              <span className="stat-label">Upcoming Sessions</span>
            </div>
            <div className="stat-card stat-trainer">
              <span className="stat-value">{totalBookings}</span>
              <span className="stat-label">Total Bookings</span>
            </div>
            <div className="stat-card stat-trainer stat-rating">
              <span className="stat-value"><Star size={18} className="inline-icon" fill="currentColor" /> {trainerStats.avg_rating != null ? Number(trainerStats.avg_rating).toFixed(1) : '—'}</span>
              <span className="stat-label">Average Rating</span>
            </div>
          </div>
        </section>

        <section className="dashboard-section">
          <h2 className="dashboard-section-title">Quick Actions</h2>
          <div className="dashboard-quick-actions trainer-quick-actions">
            <Link to="/trainer/sessions" className="quick-action-card trainer-quick-primary">
              <Plus className="quick-action-icon" size={28} />
              <span className="quick-action-label">Create New Session</span>
            </Link>
            <Link to="/trainer/sessions" className="quick-action-card trainer-quick-secondary">
              <Calendar className="quick-action-icon" size={28} />
              <span className="quick-action-label">View My Sessions</span>
            </Link>
            <Link to="/trainer/earnings" className="quick-action-card trainer-quick-secondary">
              <DollarSign className="quick-action-icon" size={28} />
              <span className="quick-action-label">Manage Earnings</span>
            </Link>
            <Link to="/profile" className="quick-action-card trainer-quick-secondary">
              <Star className="quick-action-icon" size={28} />
              <span className="quick-action-label">View My Reviews</span>
            </Link>
          </div>
        </section>

        <div className="dashboard-grid dashboard-grid-trainer">
          <section className="dashboard-section dashboard-card">
            <h2 className="dashboard-section-title">Upcoming Sessions This Week</h2>
            {upcomingThisWeek.length === 0 ? (
              <EmptyState
                icon={CalendarX2}
                heading="Create your first training session"
                description="Set up a session so pet owners can find and book you."
                ctaLabel="Create Session"
                ctaTo="/trainer/sessions"
                className="inline"
              />
            ) : (
              <ul className="upcoming-list">
                {upcomingThisWeek.map(session => {
                  const cap = session.capacity ?? session.min_participants ?? 1
                  const enrolled = session.current_participants ?? 0
                  return (
                    <li key={session.id} className="upcoming-item">
                      <div className="upcoming-details">
                        <span className="upcoming-date">{formatDate(session.session_date)}</span>
                        <span className="upcoming-trainer">{capitalize(session.session_type || 'individual')}</span>
                        <span className="upcoming-meta">Enrollment: {enrolled}/{cap}</span>
                      </div>
                      <Link to="/trainer/sessions" className="upcoming-link">View Details <ArrowRight size={14} className="inline-icon" /></Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="dashboard-section dashboard-card">
            <div className="dashboard-section-header">
              <h2 className="dashboard-section-title">Recent Reviews</h2>
              {trainerReviews.length > 0 && (
                <Link to="/profile" className="dashboard-view-all">View All Reviews</Link>
              )}
            </div>
            {trainerReviews.length === 0 ? (
              <EmptyState
                icon={Star}
                heading="No reviews yet"
                description="Complete sessions to receive reviews from pet owners."
                ctaLabel="View My Sessions"
                ctaTo="/trainer/sessions"
                className="inline"
              />
            ) : (
              <ul className="recent-reviews-list">
                {trainerReviews.slice(0, 3).map(r => (
                  <li key={r.id} className="recent-review-item">
                    <span className="recent-review-rating"><Star size={14} fill="currentColor" /> {r.rating}</span>
                    <span className="recent-review-owner">{r.owner_name}</span>
                    {r.review_text && (
                      <p className="recent-review-excerpt">{r.review_text.length > 80 ? r.review_text.slice(0, 80) + '…' : r.review_text}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className="dashboard-section dashboard-card dashboard-revenue">
          <h2 className="dashboard-section-title">Revenue Summary</h2>
          <div className="revenue-stats">
            <div className="revenue-stat">
              <span className="revenue-value">${trainerEarnings.pending_earnings != null ? Number(trainerEarnings.pending_earnings).toFixed(2) : '0.00'}</span>
              <span className="revenue-label">Pending Earnings</span>
            </div>
            <div className="revenue-stat">
              <span className="revenue-value">${trainerEarnings.total_earnings != null ? Number(trainerEarnings.total_earnings).toFixed(2) : '0.00'}</span>
              <span className="revenue-label">Total Earnings (Paid)</span>
            </div>
          </div>
          <p className="revenue-fee-info">Platform fee: 3% of session price. You receive 97%.</p>
        </section>

        <section className="sponsor-ads-section" aria-label="Partner offers">
          <h2 className="sponsor-ads-section-title">Partner Offers</h2>
          <div className="sponsor-ads-grid">
            <SponsorAdCard
              title="Premium Dog Food"
              description="20% off for LTS members. Quality nutrition for active dogs."
              shopUrl="#"
            />
            <SponsorAdCard
              title="Healthy Treats for Training"
              description="Natural rewards that trainers and pets love. Shop now."
              shopUrl="#"
            />
          </div>
        </section>
      </div>
    )
  }

}

function AdminRevenueChart({ data }) {
  const chartData = data.map(d => ({ ...d, name: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }))
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-neutral-200)" />
        <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="var(--color-neutral-500)" />
        <YAxis tick={{ fontSize: 12 }} stroke="var(--color-neutral-500)" tickFormatter={v => `$${v}`} />
        <Tooltip formatter={(value) => [`$${value ?? 0}`, 'Platform Fees']} labelFormatter={l => l} />
        <Line type="monotone" dataKey="fees" stroke="var(--color-primary)" strokeWidth={2} dot={{ r: 2 }} fill="var(--color-primary)" fillOpacity={0.1} />
      </LineChart>
    </ResponsiveContainer>
  )
}

export default Dashboard
