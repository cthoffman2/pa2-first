import { useEffect, useState } from 'react'
import { Navigate, Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../services/auth'
import { getTrainerEarnings } from '../services/payments'
import { DollarSign, Clock, Wallet, PieChart } from 'lucide-react'
import EmptyState from '../components/EmptyState'
import { SkeletonEarnings } from '../components/Skeleton'
import { formatDateTime } from '../utils/format'
import './TrainerEarnings.css'

const formatDate = (d) => (!d ? '—' : formatDateTime(d))

const formatMoney = (n) => (n != null ? `$${Number(n).toFixed(2)}` : '—')

export default function TrainerEarnings() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (user?.role !== 'trainer') return
    getTrainerEarnings()
      .then((res) => setData(res.data))
      .catch((err) => {
        setError(err.response?.data?.error || 'Failed to load earnings')
        toast.error(err.response?.data?.error || 'Failed to load earnings')
      })
      .finally(() => setLoading(false))
  }, [user?.role])

  if (user?.role !== 'trainer') {
    return <Navigate to="/" replace />
  }

  if (loading) {
    return (
      <div className="trainer-earnings">
        <SkeletonEarnings />
      </div>
    )
  }

  if (error) {
    return (
      <div className="trainer-earnings">
        <div className="earnings-error">{error}</div>
      </div>
    )
  }

  const payments = data?.payments ?? []
  const pending = payments
    .filter((p) => (p.status || 'pending').toLowerCase() === 'pending')
    .reduce((sum, p) => sum + (p.trainer_earnings ?? 0), 0)
  const total = payments
    .filter((p) => (p.status || 'pending').toLowerCase() === 'paid')
    .reduce((sum, p) => sum + (p.trainer_earnings ?? 0), 0)
  const breakdown = payments.reduce(
    (acc, p) => {
      const type = (p.session_type || 'individual').toLowerCase()
      const amt = p.trainer_earnings ?? 0
      if (type === 'class') acc.class += amt
      else acc.individual += amt
      return acc
    },
    { class: 0, individual: 0 }
  )

  return (
    <div className="trainer-earnings">
      <Link to="/" className="earnings-back-link"><span className="earnings-back-arrow" aria-hidden>←</span> Back to Dashboard</Link>
      <section className="earnings-hero">
        <h1 className="earnings-hero-title">Manage Earnings</h1>
        <p className="earnings-hero-tagline">View your payment summary and history</p>
      </section>

      <section className="earnings-cards">
        <div className="earnings-card earnings-card-total">
          <DollarSign className="earnings-card-icon" size={28} aria-hidden />
          <span className="earnings-card-value">{formatMoney(total)}</span>
          <span className="earnings-card-label">Total earnings (all time)</span>
        </div>
        <div className="earnings-card earnings-card-pending">
          <Clock className="earnings-card-icon" size={28} aria-hidden />
          <span className="earnings-card-value">{formatMoney(pending)}</span>
          <span className="earnings-card-label">Pending payments (awaiting payout)</span>
        </div>
      </section>

      <section className="earnings-section earnings-breakdown-card">
        <h2 className="earnings-section-title">
          <PieChart size={20} aria-hidden /> Breakdown by session type
        </h2>
        <div className="earnings-breakdown-grid">
          <div className="earnings-breakdown-item">
            <span className="earnings-breakdown-label">Individual</span>
            <span className="earnings-breakdown-value">{formatMoney(breakdown.individual)}</span>
          </div>
          <div className="earnings-breakdown-item">
            <span className="earnings-breakdown-label">Class</span>
            <span className="earnings-breakdown-value">{formatMoney(breakdown.class)}</span>
          </div>
        </div>
      </section>

      <section className="earnings-section earnings-history-card">
        <h2 className="earnings-section-title">
          <Wallet size={20} aria-hidden /> Recent payment history
        </h2>
        {payments.length === 0 ? (
          <EmptyState
            icon={Wallet}
            heading="No payment history yet"
            description="Payments will appear here once sessions are completed and processed."
          />
        ) : (
          <div className="earnings-table-wrap">
            <table className="earnings-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{formatDate(p.created_at)}</td>
                    <td className="earnings-table-type">{p.session_type === 'class' ? 'Class' : 'Individual'}</td>
                    <td className="earnings-table-amount">{formatMoney(p.trainer_earnings)}</td>
                    <td>
                      <span className={`earnings-status earnings-status-${(p.status || 'pending').toLowerCase()}`}>
                        {p.status || 'pending'}
                      </span>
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
