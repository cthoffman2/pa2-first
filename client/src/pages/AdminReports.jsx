import { useEffect, useState, useMemo } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../services/auth'
import { getReports } from '../services/reports'
import { deleteReview } from '../services/reviews'
import { formatDateTime } from '../utils/format'
import { Navigate } from 'react-router-dom'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts'
import { Skeleton, SkeletonTable, SkeletonChart } from '../components/Skeleton'
import './AdminReports.css'

const COLORS = ['#C8A567', '#1E3A5F', '#27ae60', '#f39c12', '#9b59b6', '#e74c3c', '#1abc9c', '#95a5a6']

const AdminReports = () => {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState({
    dateStart: '',
    dateEnd: '',
    trainerId: '',
    sessionType: '',
  })
  const [trainerSort, setTrainerSort] = useState({ key: 'name', dir: 1 })

  useEffect(() => {
    if (user?.role === 'admin') {
      loadReports()
    }
  }, [user, filters])

  const loadReports = async () => {
    setLoading(true)
    try {
      const res = await getReports({
        dateStart: filters.dateStart || undefined,
        dateEnd: filters.dateEnd || undefined,
        trainerId: filters.trainerId || undefined,
        sessionType: filters.sessionType || undefined,
      })
      setData(res.data)
    } catch (error) {
      console.error('Failed to load reports:', error)
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }))
  }

  const clearFilters = () => {
    setFilters({ dateStart: '', dateEnd: '', trainerId: '', sessionType: '' })
  }

  const handleTrainerSort = (key) => {
    setTrainerSort(prev => ({
      key,
      dir: prev.key === key ? -prev.dir : 1,
    }))
  }

  const sortedTrainers = useMemo(() => {
    if (!data?.trainers) return []
    const list = [...data.trainers]
    const { key, dir } = trainerSort
    list.sort((a, b) => {
      let va = a[key]
      let vb = b[key]
      if (key === 'name' || key === 'email') {
        va = (va || '').toString().toLowerCase()
        vb = (vb || '').toString().toLowerCase()
        return dir * (va < vb ? -1 : va > vb ? 1 : 0)
      }
      va = Number(va) ?? 0
      vb = Number(vb) ?? 0
      return dir * (va - vb)
    })
    return list
  }, [data?.trainers, trainerSort])

  const exportTrainersCSV = () => {
    if (!sortedTrainers.length) return
    const headers = ['Name', 'Email', 'Total Sessions', 'Total Bookings', 'Avg Rating', 'Review Count', 'Total Earnings', 'Pending Payments']
    const rows = sortedTrainers.map(t => [
      t.name ?? '',
      t.email ?? '',
      t.session_count ?? 0,
      t.booking_count ?? 0,
      t.avg_rating ?? '',
      t.review_count ?? 0,
      t.total_earnings ?? 0,
      t.pending_payments ?? 0,
    ])
    const csv = [headers.join(','), ...rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `trainers-report-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  if (user?.role !== 'admin') return <Navigate to="/" replace />
  if (loading) {
    return (
      <div className="admin-reports">
        <h1>Reports</h1>
        <section className="reports-filters" style={{ marginBottom: 24 }}>
          <div className="reports-filters-row">
            <Skeleton height={20} width={80} />
            <Skeleton height={36} width={140} style={{ marginRight: 12 }} />
            <Skeleton height={36} width={140} />
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
            <Skeleton height={36} width={120} />
            <Skeleton height={36} width={120} />
          </div>
        </section>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginBottom: 24 }}>
          <div>
            <Skeleton height={24} width={200} style={{ marginBottom: 16 }} />
            <SkeletonChart height={280} />
          </div>
          <div>
            <Skeleton height={24} width={180} style={{ marginBottom: 16 }} />
            <SkeletonChart height={280} />
          </div>
        </div>
        <Skeleton height={24} width={220} style={{ marginBottom: 16 }} />
        <SkeletonTable rows={8} cols={8} />
      </div>
    )
  }
  if (!data) return <div className="admin-reports">Failed to load reports.</div>

  const { revenue, trainers, pets, bookings, reviews } = data
  const hasFilters = filters.dateStart || filters.dateEnd || filters.trainerId || filters.sessionType

  const revenueByMonthChart = (revenue?.by_month || []).slice().reverse()
  const petsByTypeChart = (pets?.by_type || []).map((r, i) => ({ name: r.type || 'other', value: r.count, fill: COLORS[i % COLORS.length] }))

  const allReviews = reviews?.latest || []

  const handleDeleteReview = async (id) => {
    if (!window.confirm('Delete this review permanently?')) return
    try {
      await deleteReview(id)
      toast.success('Review deleted')
      loadReports()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete review')
    }
  }

  return (
    <div className="admin-reports">
      <h1>Reports</h1>

      <section className="reports-filters">
        <div className="reports-filters-row">
          <label>Date range</label>
          <input
            type="date"
            value={filters.dateStart}
            onChange={e => handleFilterChange('dateStart', e.target.value)}
          />
          <span>to</span>
          <input
            type="date"
            value={filters.dateEnd}
            onChange={e => handleFilterChange('dateEnd', e.target.value)}
          />
        </div>
        <div className="reports-filters-row">
          <label>Trainer</label>
          <select
            value={filters.trainerId}
            onChange={e => handleFilterChange('trainerId', e.target.value)}
          >
            <option value="">All</option>
            {(trainers || []).map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        <div className="reports-filters-row">
          <label>Session type</label>
          <select
            value={filters.sessionType}
            onChange={e => handleFilterChange('sessionType', e.target.value)}
          >
            <option value="">All</option>
            <option value="individual">Individual</option>
            <option value="class">Class</option>
          </select>
        </div>
        {hasFilters && (
          <button type="button" className="clear-filters-btn" onClick={clearFilters}>Clear filters</button>
        )}
      </section>

      {/* Revenue */}
      <section className="report-section">
        <h2>Revenue Reports</h2>
        <div className="report-cards">
          <div className="report-card">
            <span className="report-card-value">${revenue?.all_time_total != null ? Number(revenue.all_time_total).toFixed(2) : '0.00'}</span>
            <span className="report-card-label">Total platform revenue (all-time)</span>
          </div>
          <div className="report-card">
            <span className="report-card-value">${revenue?.by_date_range?.total_collected != null ? Number(revenue.by_date_range.total_collected).toFixed(2) : '0.00'}</span>
            <span className="report-card-label">Revenue in date range (collected)</span>
          </div>
          <div className="report-card">
            <span className="report-card-value">${revenue?.projected_fees != null ? Number(revenue.projected_fees).toFixed(2) : '0.00'}</span>
            <span className="report-card-label">Projected fees (scheduled sessions)</span>
          </div>
          <div className="report-card">
            <span className="report-card-value">${revenue?.all_time_pending != null ? Number(revenue.all_time_pending).toFixed(2) : '0.00'}</span>
            <span className="report-card-label">Payments owed (pending)</span>
          </div>
          <div className="report-card">
            <span className="report-card-value">{revenue?.completed_payments_count ?? 0}</span>
            <span className="report-card-label">Payments completed</span>
          </div>
        </div>
        {revenueByMonthChart.length > 0 && (
          <div className="report-chart">
            <h3>Revenue by month</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={revenueByMonthChart} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip formatter={(v) => [`$${Number(v).toFixed(2)}`, 'Collected']} />
                <Bar dataKey="collected" fill="#C8A567" name="Collected" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Trainers */}
      <section className="report-section">
        <h2>Trainer Reports</h2>
        <div className="report-table-actions">
          <button type="button" className="export-csv-btn" onClick={exportTrainersCSV}>Export to CSV</button>
        </div>
        <div className="report-table-wrapper">
          <table className="report-table">
            <thead>
              <tr>
                <th onClick={() => handleTrainerSort('name')} className="sortable">Name {trainerSort.key === 'name' && (trainerSort.dir === 1 ? '↑' : '↓')}</th>
                <th>Email</th>
                <th onClick={() => handleTrainerSort('session_count')} className="sortable">Sessions {trainerSort.key === 'session_count' && (trainerSort.dir === 1 ? '↑' : '↓')}</th>
                <th onClick={() => handleTrainerSort('booking_count')} className="sortable">Bookings {trainerSort.key === 'booking_count' && (trainerSort.dir === 1 ? '↑' : '↓')}</th>
                <th onClick={() => handleTrainerSort('avg_rating')} className="sortable">Avg rating {trainerSort.key === 'avg_rating' && (trainerSort.dir === 1 ? '↑' : '↓')}</th>
                <th onClick={() => handleTrainerSort('total_earnings')} className="sortable">Earnings {trainerSort.key === 'total_earnings' && (trainerSort.dir === 1 ? '↑' : '↓')}</th>
                <th onClick={() => handleTrainerSort('pending_payments')} className="sortable">Pending {trainerSort.key === 'pending_payments' && (trainerSort.dir === 1 ? '↑' : '↓')}</th>
              </tr>
            </thead>
            <tbody>
              {sortedTrainers.map(t => (
                <tr key={t.id}>
                  <td>{t.name}</td>
                  <td>{t.email}</td>
                  <td>{t.session_count ?? 0}</td>
                  <td>{t.booking_count ?? 0}</td>
                  <td>{t.avg_rating != null ? Number(t.avg_rating).toFixed(1) : '—'}</td>
                  <td>${(t.total_earnings ?? 0).toFixed(2)}</td>
                  <td>${(t.pending_payments ?? 0).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pets */}
      <section className="report-section">
        <h2>Pet Reports</h2>
        <div className="report-cards report-cards-inline">
          <div className="report-card">
            <span className="report-card-value">{pets?.spay_neuter?.neutered_count ?? 0} / {pets?.spay_neuter?.total ?? 0}</span>
            <span className="report-card-label">Spayed/neutered</span>
          </div>
          <div className="report-card">
            <span className="report-card-value">{pets?.active_owners ?? 0} / {pets?.total_owners ?? 0}</span>
            <span className="report-card-label">Active vs total pet owners</span>
          </div>
        </div>
        {petsByTypeChart.length > 0 && (
          <div className="report-chart report-chart-pie">
            <h3>Pets by animal type</h3>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={petsByTypeChart} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={({ name, value }) => `${name}: ${value}`}>
                  {petsByTypeChart.map((e, i) => (
                    <Cell key={i} fill={e.fill} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
        {pets?.top_breeds?.length > 0 && (
          <div className="report-table-wrapper">
            <h3>Most common breeds</h3>
            <table className="report-table">
              <thead>
                <tr><th>Breed</th><th>Count</th></tr>
              </thead>
              <tbody>
                {pets.top_breeds.map((r, i) => (
                  <tr key={i}><td>{r.breed}</td><td>{r.count}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Bookings */}
      <section className="report-section">
        <h2>Booking Reports</h2>
        <div className="report-cards report-cards-inline">
          <div className="report-card">
            <span className="report-card-value">{bookings?.total_completed_scheduled ?? 0}</span>
            <span className="report-card-label">Completed + scheduled</span>
          </div>
          <div className="report-card">
            <span className="report-card-value">{bookings?.total_cancelled ?? 0}</span>
            <span className="report-card-label">Cancelled</span>
          </div>
          <div className="report-card">
            <span className="report-card-value">{bookings?.cancellation_rate ?? 0}%</span>
            <span className="report-card-label">Cancellation rate</span>
          </div>
          <div className="report-card">
            <span className="report-card-value">{bookings?.repeat_customers ?? 0}</span>
            <span className="report-card-label">Repeat customers</span>
          </div>
        </div>
        {bookings?.by_status?.length > 0 && (
          <div className="report-chart">
            <h3>Bookings by status</h3>
            <div className="report-table-wrapper">
              <table className="report-table">
                <thead><tr><th>Status</th><th>Count</th></tr></thead>
                <tbody>
                  {bookings.by_status.map((r, i) => (
                    <tr key={i}><td>{r.status}</td><td>{r.count}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {bookings?.by_type?.length > 0 && (
          <div className="report-chart">
            <h3>Session types</h3>
            <div className="report-table-wrapper">
              <table className="report-table">
                <thead><tr><th>Type</th><th>Count</th></tr></thead>
                <tbody>
                  {bookings.by_type.map((r, i) => (
                    <tr key={i}><td>{r.session_type}</td><td>{r.count}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* All reviews (admin only) */}
      <section className="report-section">
        <h2>All Reviews</h2>
        {allReviews.length === 0 ? (
          <p>No reviews yet.</p>
        ) : (
          <div className="report-table-wrapper">
            <table className="report-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Trainer</th>
                  <th>Owner</th>
                  <th>Rating</th>
                  <th>Text</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {allReviews.map(r => (
                  <tr key={r.id}>
                    <td>{formatDateTime(r.created_at)}</td>
                    <td>{r.trainer_name}</td>
                    <td>{r.owner_name}</td>
                    <td>{r.rating}</td>
                    <td>{r.review_text || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-delete"
                        onClick={() => handleDeleteReview(r.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default AdminReports
