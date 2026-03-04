import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../services/auth'
import { getAdminRevenue, markPaymentPaid } from '../services/payments'
import { Navigate } from 'react-router-dom'
import { Skeleton, SkeletonTable } from '../components/Skeleton'
import { formatDateTime } from '../utils/format'
import './AdminRevenue.css'

const AdminRevenue = () => {
  const { user } = useAuth()
  const [data, setData] = useState({ pendingFees: 0, totalCollected: 0, pendingPayments: [] })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (user?.role === 'admin') {
      loadRevenue()
    }
  }, [user])

  const loadRevenue = async () => {
    try {
      const res = await getAdminRevenue()
      setData(res.data || { pendingFees: 0, totalCollected: 0, pendingPayments: [] })
    } catch (error) {
      console.error('Failed to load revenue:', error)
      setData({ pendingFees: 0, totalCollected: 0, pendingPayments: [] })
    } finally {
      setLoading(false)
    }
  }

  const handleMarkPaid = async (id) => {
    try {
      await markPaymentPaid(id)
      loadRevenue()
      toast.success('Payment marked as paid')
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to mark as paid')
    }
  }

  const formatDate = formatDateTime

  if (user?.role !== 'admin') return <Navigate to="/" replace />
  if (loading) {
    return (
      <div className="admin-revenue">
        <h1>Revenue Dashboard</h1>
        <section className="admin-revenue-stats" style={{ display: 'flex', gap: 24, marginBottom: 32 }}>
          <div className="admin-revenue-stat">
            <Skeleton height={32} width={100} style={{ marginBottom: 8 }} />
            <Skeleton height={16} width={220} />
          </div>
          <div className="admin-revenue-stat">
            <Skeleton height={32} width={100} style={{ marginBottom: 8 }} />
            <Skeleton height={16} width={200} />
          </div>
        </section>
        <section className="admin-revenue-payments">
          <Skeleton height={24} width={240} style={{ marginBottom: 16 }} />
          <SkeletonTable rows={6} cols={4} />
        </section>
      </div>
    )
  }

  const { pending_fees, total_collected, pending_payments } = data
  const pendingPayments = Array.isArray(pending_payments) ? pending_payments : []

  return (
    <div className="admin-revenue">
      <h1>Revenue Dashboard</h1>

      <section className="admin-revenue-stats">
        <div className="admin-revenue-stat">
          <span className="admin-revenue-value">${(total_collected ?? 0).toFixed(2)}</span>
          <span className="admin-revenue-label">Total Platform Revenue (Collected)</span>
        </div>
        <div className="admin-revenue-stat">
          <span className="admin-revenue-value">${(pending_fees ?? 0).toFixed(2)}</span>
          <span className="admin-revenue-label">Pending Fees (Unpaid Bookings)</span>
        </div>
      </section>

      <section className="admin-revenue-payments">
        <h2>Payments Owed to Trainers</h2>
        {pendingPayments.length === 0 ? (
          <p className="admin-revenue-empty">No pending payments.</p>
        ) : (
          <div className="admin-revenue-list">
            {pendingPayments.map(p => (
              <div key={p.id} className="admin-revenue-card">
                <div className="admin-revenue-card-main">
                  <span className="admin-revenue-trainer">{p.trainer_name}</span>
                  <span className="admin-revenue-amount">${(p.trainer_earnings ?? 0).toFixed(2)}</span>
                  <span className="admin-revenue-date">{formatDate(p.created_at)}</span>
                </div>
                <button
                  className="btn-mark-paid"
                  onClick={() => handleMarkPaid(p.id)}
                >
                  Mark Paid
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

export default AdminRevenue
