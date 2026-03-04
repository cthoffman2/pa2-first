import { useEffect, useState } from 'react'
import { useAuth } from '../services/auth'
import { getPetOwners, getOwnerDetail } from '../services/users'
import { Navigate } from 'react-router-dom'
import { formatDateTime } from '../utils/format'
import './AdminPetOwners.css'

const PET_COUNT_FILTERS = [
  { value: '', label: 'Any' },
  { value: '0', label: '0' },
  { value: '1-2', label: '1-2' },
  { value: '3-5', label: '3-5' },
  { value: '6+', label: '6+' },
]

const AdminPetOwners = () => {
  const { user } = useAuth()
  const [owners, setOwners] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [petCountFilter, setPetCountFilter] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [selectedOwner, setSelectedOwner] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    if (user?.role === 'admin') {
      loadOwners()
    }
  }, [user])

  const loadOwners = async () => {
    setLoading(true)
    try {
      const res = await getPetOwners()
      setOwners(res.data || [])
    } catch (error) {
      console.error('Failed to load pet owners:', error)
      setOwners([])
    } finally {
      setLoading(false)
    }
  }

  const openDetail = async (owner) => {
    setSelectedOwner(owner)
    setDetail(null)
    setDetailLoading(true)
    try {
      const res = await getOwnerDetail(owner.id)
      setDetail(res.data)
    } catch {
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const closeModal = () => {
    setSelectedOwner(null)
    setDetail(null)
  }

  const matchesSearch = (o) => {
    if (!search.trim()) return true
    const q = search.trim().toLowerCase()
    return (o.name || '').toLowerCase().includes(q) || (o.email || '').toLowerCase().includes(q)
  }

  const matchesPetCount = (o) => {
    const n = o.petCount ?? 0
    if (!petCountFilter) return true
    if (petCountFilter === '0') return n === 0
    if (petCountFilter === '1-2') return n >= 1 && n <= 2
    if (petCountFilter === '3-5') return n >= 3 && n <= 5
    if (petCountFilter === '6+') return n >= 6
    return true
  }

  const matchesActive = (o) => {
    if (!activeFilter) return true
    if (activeFilter === 'active') return o.hasBookings
    if (activeFilter === 'inactive') return !o.hasBookings
    return true
  }

  const filtered = (owners || []).filter(o => matchesSearch(o) && matchesPetCount(o) && matchesActive(o))

  if (user?.role !== 'admin') return <Navigate to="/" replace />
  if (loading) return <div className="admin-pet-owners">Loading...</div>

  return (
    <div className="admin-pet-owners">
      <h1>Pet Owners</h1>

      <div className="pet-owners-toolbar">
        <input
          type="search"
          className="pet-owners-search"
          placeholder="Search by name or email..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <button
          type="button"
          className={`filter-toggle ${(petCountFilter || activeFilter) ? 'active' : ''}`}
          onClick={() => setShowFilters(!showFilters)}
        >
          Filters { (petCountFilter || activeFilter) ? `(on)` : '' }
        </button>
      </div>

      {showFilters && (
        <div className="pet-owners-filters">
          <div className="filter-group">
            <label># of pets</label>
            <select value={petCountFilter} onChange={e => setPetCountFilter(e.target.value)}>
              {PET_COUNT_FILTERS.map(f => (
                <option key={f.value || 'any'} value={f.value}>{f.label}</option>
              ))}
            </select>
          </div>
          <div className="filter-group">
            <label>Status</label>
            <select value={activeFilter} onChange={e => setActiveFilter(e.target.value)}>
              <option value="">All</option>
              <option value="active">Has bookings</option>
              <option value="inactive">No bookings</option>
            </select>
          </div>
        </div>
      )}

      <div className="pet-owners-table-wrap">
        <table className="pet-owners-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th># Pets</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(o => (
              <tr key={o.id} onClick={() => openDetail(o)} className="clickable">
                <td className="name-cell">{o.name || '—'}</td>
                <td>{o.email || '—'}</td>
                <td>{o.phone || '—'}</td>
                <td>{o.petCount ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="pet-owners-empty">No pet owners match.</p>
        )}
      </div>

      {selectedOwner && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content owner-detail-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{selectedOwner.name || 'Pet Owner'}</h2>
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
                  {detail.address && <p><strong>Address:</strong> {detail.address}</p>}
                </section>
                <section className="detail-section">
                  <h3>Pets ({detail.pets?.length ?? 0})</h3>
                  {!detail.pets?.length ? (
                    <p className="muted">No pets</p>
                  ) : (
                    <ul className="detail-pets-list">
                      {detail.pets.map(p => (
                        <li key={p.id}>{p.name} — {p.animal_type || p.species || '—'}, {p.breed || '—'}</li>
                      ))}
                    </ul>
                  )}
                </section>
                <section className="detail-section">
                  <h3>Booking history</h3>
                  <p><strong>Total bookings:</strong> {detail.total_bookings ?? 0}</p>
                  <p><strong>Total spent:</strong> ${(detail.total_spent ?? 0).toFixed(2)}</p>
                  {detail.bookings?.length > 0 ? (
                    <ul className="detail-bookings-list">
                      {detail.bookings.map(b => (
                        <li key={b.id}>
                          {formatDateTime(b.session_date)} — {b.trainer_name}, {b.session_type || 'individual'}
                          {b.price != null && ` — $${b.price}`}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">No bookings</p>
                  )}
                </section>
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

export default AdminPetOwners
