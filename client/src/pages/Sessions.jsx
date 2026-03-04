import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { CalendarDays, CalendarX2, ClipboardList, User, Star, Clock, Users, Check, ArrowUpDown } from 'lucide-react'
import Calendar from 'react-calendar'
import 'react-calendar/dist/Calendar.css'
import { useAuth } from '../services/auth'
import { getSessions, createSession, updateSession, deleteSession, runAutoCancelCheck, normalizeSession, getSessionDateForInput } from '../services/sessions'
import { createBooking, getMyBookings } from '../services/bookings'
import { getPets } from '../services/pets'
import { getTrainers } from '../services/users'
import { getTrainersStats, getTrainerReviews } from '../services/reviews'
import { ANIMAL_TYPES, getAnimalEmoji } from '../constants/petOptions'
import { formatDateTime, formatDateOnly } from '../utils/format'
import SessionRequirements from '../components/SessionRequirements'
import SponsorAdCard from '../components/SponsorAdCard'
import EmptyState from '../components/EmptyState'
import ConfirmModal from '../components/ConfirmModal'
import { SkeletonCards } from '../components/Skeleton'
import '../components/SessionRequirements.css'
import '../components/SessionCard.css'
import './Sessions.css'

const Sessions = () => {
  const { user } = useAuth()
  const [sessions, setSessions] = useState([])
  const [pets, setPets] = useState([])
  const [trainers, setTrainers] = useState([])
  const [myBookings, setMyBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [showBookingModal, setShowBookingModal] = useState(false)
  const [selectedSession, setSelectedSession] = useState(null)
  const [editingSession, setEditingSession] = useState(null)
  const [formData, setFormData] = useState({
    pet_id: '',
    trainer_id: '',
    session_date: '',
    duration_minutes: 60,
    min_participants: 1,
    notes: '',
    session_type: 'individual',
    capacity: 1,
    price: '',
    allowed_animal_types: [],
    allowed_breeds: 'All',
    spay_neuter_required: false,
    start_date: '',
    weeks_duration: '',
    sessions_per_week: '',
    recurring_schedule: ''
  })
  const [bookingData, setBookingData] = useState({
    pet_id: '',
    notes: ''
  })
  const [filters, setFilters] = useState({
    petId: '',
    animalTypes: [],
    sessionTypes: [],
    dateStart: '',
    dateEnd: '',
    sortBy: 'date_asc'
  })
  const [filtersExpanded, setFiltersExpanded] = useState(true)
  const [viewMode, setViewMode] = useState('list')
  const [selectedDate, setSelectedDate] = useState(null)
  const [showDayModal, setShowDayModal] = useState(false)
  const [trainerStats, setTrainerStats] = useState({})
  const [autoCancelRunning, setAutoCancelRunning] = useState(false)
  const [autoCancelResult, setAutoCancelResult] = useState(null)
  const [confirmDeleteSessionId, setConfirmDeleteSessionId] = useState(null)
  const [confirmCancelSessionId, setConfirmCancelSessionId] = useState(null)
  const [confirmAutoCancel, setConfirmAutoCancel] = useState(false)
  const [priceError, setPriceError] = useState('')
  const [showTrainerReviewsModal, setShowTrainerReviewsModal] = useState(false)
  const [selectedTrainerForReviews, setSelectedTrainerForReviews] = useState(null)
  const [trainerReviewsList, setTrainerReviewsList] = useState([])
  const [trainerReviewsLoading, setTrainerReviewsLoading] = useState(false)

  useEffect(() => {
    loadData()
  }, [])

  // Pet owners: list is always default; trainers/admins get saved preference
  useEffect(() => {
    if (user?.role === 'pet_owner') {
      setViewMode('list')
    } else {
      try {
        const saved = localStorage.getItem('sessions-view')
        if (saved) setViewMode(saved)
      } catch {}
    }
  }, [user?.role])

  useEffect(() => {
    if (!sessions.length) return
    const trainerIds = [...new Set(sessions.map(s => s.trainer_id).filter(Boolean))]
    if (trainerIds.length === 0) return
    getTrainersStats(trainerIds)
      .then(res => setTrainerStats(res.data || {}))
      .catch(() => {})
  }, [sessions])

  const loadData = async () => {
    try {
      const promises = [getSessions()]
      if (user?.role === 'pet_owner') {
        promises.push(getPets(), getMyBookings())
      } else {
        promises.push(getPets(), getTrainers())
      }
      const results = await Promise.all(promises)
      setSessions((results[0].data || []).map(normalizeSession))
      if (user?.role === 'pet_owner') {
        setPets(results[1].data)
        setMyBookings(results[2].data || [])
      } else {
        setPets(results[1].data)
        setTrainers(results[2].data)
      }
    } catch (error) {
      console.error('Failed to load data:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    if (name === 'allowed_animal_types') {
      const val = value
      setFormData(prev => ({
        ...prev,
        allowed_animal_types: prev.allowed_animal_types.includes(val)
          ? prev.allowed_animal_types.filter(t => t !== val)
          : [...prev.allowed_animal_types, val]
      }))
      return
    }
    let next = { ...formData, [name]: type === 'checkbox' ? checked : (type === 'number' ? (value === '' ? '' : value) : value) }
    if (name === 'session_type' && next.session_type !== 'recurring_package') {
      next = { ...next, start_date: '', weeks_duration: '', sessions_per_week: '', recurring_schedule: '' }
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

  const handleBookingChange = (e) => {
    setBookingData({ ...bookingData, [e.target.name]: e.target.value })
  }

  const handleBookSession = (session) => {
    setSelectedSession(session)
    setBookingData({ pet_id: '', notes: '' })
    setShowBookingModal(true)
  }

  const handleBookingSubmit = async (e) => {
    e.preventDefault()
    
    if (!bookingData.pet_id) {
      toast.error('Please select a pet')
      return
    }
    
    if (!selectedSession?.id) {
      toast.error('Session not selected')
      return
    }
    
    try {
      const bookingPayload = {
        session_id: parseInt(selectedSession.id, 10),
        pet_id: parseInt(bookingData.pet_id, 10),
      }
      
      if (bookingData.notes && bookingData.notes.trim()) {
        bookingPayload.notes = bookingData.notes.trim()
      }
      
      console.log('Booking payload:', bookingPayload)
      
      await createBooking(bookingPayload)
      setShowBookingModal(false)
      setSelectedSession(null)
      setBookingData({ pet_id: '', notes: '' })
      await loadData()
      toast.success('Booking created')
    } catch (error) {
      console.error('Failed to book session:', error)
      const errorMessage = error.response?.data?.error ||
                          error.response?.data?.errors?.[0]?.msg ||
                          error.response?.data?.errors?.[0]?.message ||
                          'Failed to book session'
      toast.error(errorMessage)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (priceError) return
    try {
      if (editingSession) {
        await updateSession(editingSession.id, formData)
      } else {
        const payload = user?.role === 'admin'
          ? {
              trainer_id: parseInt(formData.trainer_id, 10),
              session_date: formData.session_type === 'recurring_package' ? formData.start_date : formData.session_date,
              duration_minutes: parseInt(formData.duration_minutes, 10) || 60,
              session_type: formData.session_type || 'individual',
              capacity: parseInt(formData.capacity, 10) || 1,
              min_participants: parseInt(formData.min_participants, 10) || 1,
              price: formData.price ? parseFloat(formData.price) : undefined,
              notes: formData.notes || undefined,
              allowed_animal_types: formData.allowed_animal_types?.length ? formData.allowed_animal_types.join(',') : undefined,
              allowed_breeds: formData.allowed_breeds || 'All',
              spay_neuter_required: formData.spay_neuter_required,
              ...(formData.session_type === 'recurring_package' && {
                start_date: formData.start_date,
                weeks_duration: formData.weeks_duration ? parseInt(formData.weeks_duration, 10) : undefined,
                sessions_per_week: formData.sessions_per_week ? parseInt(formData.sessions_per_week, 10) : undefined,
                recurring_schedule: formData.recurring_schedule || undefined
              })
            }
          : formData
        await createSession(payload)
      }
      setShowForm(false)
      setEditingSession(null)
      resetFormData()
      loadData()
      toast.success(editingSession ? 'Session updated' : 'Session created')
    } catch (error) {
      console.error('Failed to save session:', error)
      toast.error(error.response?.data?.error || 'Failed to save session')
    }
  }

  const resetFormData = () => {
    setFormData({ pet_id: '', trainer_id: '', session_date: '', duration_minutes: 60, min_participants: 1, notes: '', session_type: 'individual', capacity: 1, price: '', allowed_animal_types: [], allowed_breeds: 'All', spay_neuter_required: false, start_date: '', weeks_duration: '', sessions_per_week: '', recurring_schedule: '' })
  }

  const handleEdit = (session) => {
    const s = normalizeSession(session)
    setEditingSession(s)
    const allowedTypes = s.allowed_animal_types
      ? String(s.allowed_animal_types).split(',').map(x => x.trim()).filter(Boolean)
      : []
    const startDateForInput = s.start_date ? (() => { const d = new Date(s.start_date); return isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })() : ''
    setFormData({
      pet_id: s.pet_id != null ? String(s.pet_id) : '',
      trainer_id: s.trainer_id != null ? String(s.trainer_id) : '',
      session_date: getSessionDateForInput(s),
      duration_minutes: s.duration_minutes ?? 60,
      min_participants: s.min_participants ?? 1,
      notes: s.notes || '',
      session_type: s.session_type || 'individual',
      capacity: s.capacity ?? 1,
      price: s.price ?? '',
      allowed_animal_types: allowedTypes,
      allowed_breeds: s.allowed_breeds ?? 'All',
      spay_neuter_required: !!s.spay_neuter_required,
      start_date: startDateForInput,
      weeks_duration: s.weeks_duration ?? '',
      sessions_per_week: s.sessions_per_week ?? '',
      recurring_schedule: s.recurring_schedule ?? ''
    })
    setShowForm(true)
  }

  const handleStatusChange = async (sessionId, status) => {
    try {
      const payload = status === 'cancelled'
        ? { status, cancellation_reason: user?.role === 'admin' ? 'Cancelled by admin' : 'Cancelled by trainer' }
        : { status }
      await updateSession(sessionId, payload)
      loadData()
      toast.success('Session status updated')
    } catch (error) {
      console.error('Failed to update status:', error)
      toast.error(error.response?.data?.error || 'Failed to update status')
    }
  }

  const handleDelete = async (id) => {
    try {
      await deleteSession(id)
      loadData()
      toast.success('Session deleted')
    } catch (error) {
      console.error('Failed to delete session:', error)
      toast.error(error.response?.data?.error || 'Failed to delete session')
    }
  }

  const doDeleteSession = () => {
    if (confirmDeleteSessionId) {
      handleDelete(confirmDeleteSessionId)
      setConfirmDeleteSessionId(null)
    }
  }

  const doCancelSession = () => {
    if (confirmCancelSessionId) {
      handleStatusChange(confirmCancelSessionId, 'cancelled')
      setConfirmCancelSessionId(null)
    }
  }

  const doRunAutoCancel = () => {
    setConfirmAutoCancel(false)
    handleRunAutoCancel()
  }

  const canEdit = (session) => {
    const s = normalizeSession(session)
    return user?.role === 'admin' ||
           (user?.role === 'pet_owner' && s.owner_id === user?.id) ||
           (user?.role === 'trainer' && s.trainer_id === user?.id)
  }

  const formatDate = formatDateTime

  const openTrainerReviewsModal = (session) => {
    const id = session.trainer_id
    const name = session.trainer_name || 'Trainer'
    setSelectedTrainerForReviews({ id, name })
    setTrainerReviewsList([])
    setShowTrainerReviewsModal(true)
    setTrainerReviewsLoading(true)
    getTrainerReviews(id)
      .then(res => setTrainerReviewsList(Array.isArray(res.data) ? res.data : []))
      .catch(() => setTrainerReviewsList([]))
      .finally(() => setTrainerReviewsLoading(false))
  }

  const closeTrainerReviewsModal = () => {
    setShowTrainerReviewsModal(false)
    setSelectedTrainerForReviews(null)
    setTrainerReviewsList([])
  }

  const ownerShortName = (name) => {
    if (!name || typeof name !== 'string') return '—'
    const parts = name.trim().split(/\s+/)
    if (parts.length === 1) return parts[0]
    return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`
  }

  const renderStars = (rating, max = 5) => {
    const r = Number(rating) || 0
    const full = Math.min(max, Math.round(r))
    const empty = max - full
    return (
      <span className="trainer-reviews-stars" aria-label={`${r} out of ${max} stars`}>
        {Array.from({ length: full }, (_, i) => <Star key={`f-${i}`} size={16} fill="currentColor" />)}
        {Array.from({ length: empty }, (_, i) => <Star key={`e-${i}`} size={16} />)}
      </span>
    )
  }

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

  const hasBookingForSession = (session) => {
    if (!isPetOwner || !myBookings.length) return false
    // Check if user has ANY booking for this session (by session_id or by trainer_id + session_date for class sessions)
    return myBookings.some(booking => 
      booking.id === session.id ||
      (booking.trainer_id === session.trainer_id && 
       booking.session_date === session.session_date)
    )
  }

  const getUserBookingsForSession = (session) => {
    if (!isPetOwner || !myBookings.length) return []
    // Match any of the user's bookings that correspond to this session "slot"
    // by exact id OR by same trainer+datetime (for class occurrences).
    return myBookings.filter(booking => 
      booking.id === session.id ||
      (booking.trainer_id === session.trainer_id && 
       booking.session_date === session.session_date)
    )
  }

  const petEligibleForSession = (session, pet) => {
    const petType = (pet.animal_type || pet.species || '').toLowerCase()
    const allowedTypes = session.allowed_animal_types
      ? session.allowed_animal_types.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    : []
    if (allowedTypes.length && !allowedTypes.includes(petType)) return false
    const allowedBreeds = (session.allowed_breeds || 'All').trim()
    if (allowedBreeds && allowedBreeds.toLowerCase() !== 'all') {
      const breeds = allowedBreeds.split(',').map(s => s.trim().toLowerCase())
      const petBreed = (pet.breed || '').toLowerCase()
      if (!breeds.some(b => petBreed === b || petBreed.includes(b))) return false
    }
    if (session.spay_neuter_required && (petType === 'dog' || petType === 'cat')) {
      if (!pet.is_neutered && !pet.is_spayed) return false
    }
    return true
  }

  const getEligiblePetsForSession = (session) => {
    if (!isPetOwner) return []
    return availablePets.filter(pet => petEligibleForSession(session, pet))
  }

  const getAvailablePetsForSession = (session) => {
    if (!isPetOwner) return []
    const bookings = getUserBookingsForSession(session)
    const bookedPetIds = new Set(bookings.map(b => b.pet_id))
    return availablePets.filter(pet =>
      !bookedPetIds.has(pet.id) && petEligibleForSession(session, pet)
    )
  }

  const getSessionRequirementsText = (session) => {
    const parts = []
    if (session.allowed_animal_types) {
      const types = session.allowed_animal_types.split(',').map(s => s.trim().replace('_', ' ')).join(', ')
      parts.push(`Animal type: ${types}`)
    } else {
      parts.push('Animal type: All')
    }
    const breeds = (session.allowed_breeds || 'All').trim()
    parts.push(`Breeds: ${breeds}`)
    parts.push(`Spay/neuter required: ${session.spay_neuter_required ? 'Yes' : 'No'}`)
    return parts.join('; ')
  }

  if (loading) {
    return (
      <div className="sessions-page">
        <div className="page-header sessions-page-header">
          <h1>Training Sessions</h1>
        </div>
        <div className="sessions-content" style={{ padding: '0 var(--space-3)' }}>
          <SkeletonCards count={8} />
        </div>
      </div>
    )
  }

  const availablePets = user?.role === 'pet_owner' 
    ? pets.filter(p => p.owner_id === user.id)
    : pets

  const isPetOwner = user?.role === 'pet_owner'

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }))
  }

  const handleFilterToggle = (key, val) => {
    setFilters(prev => ({
      ...prev,
      [key]: prev[key].includes(val)
        ? prev[key].filter(v => v !== val)
        : [...prev[key], val]
    }))
  }

  const clearFilters = () => {
    setFilters({
      petId: '',
      animalTypes: [],
      sessionTypes: [],
      dateStart: '',
      dateEnd: '',
      sortBy: 'date_asc'
    })
  }

  const handleRunAutoCancel = async () => {
    setAutoCancelRunning(true)
    setAutoCancelResult(null)
    const tid = toast.loading('Running auto-cancel check…')
    try {
      const res = await runAutoCancelCheck()
      setAutoCancelResult(res.data)
      await loadData()
      toast.dismiss(tid)
      if (res.data?.count > 0) {
        toast.success(`Auto-cancel complete. ${res.data.count} session(s) cancelled.`, { duration: 4500 })
      } else {
        toast.success('Auto-cancel complete. No sessions to cancel.')
      }
    } catch (err) {
      toast.dismiss(tid)
      const msg = err.response?.data?.error || 'Failed to run auto-cancel check'
      setAutoCancelResult({ error: msg })
      toast.error(msg)
    } finally {
      setAutoCancelRunning(false)
    }
  }

  const setViewModeAndPersist = (mode) => {
    setViewMode(mode)
    // Don't persist for pet owners so list stays the default when they return
    if (user?.role === 'pet_owner') return
    try { localStorage.setItem('sessions-view', mode) } catch {}
  }

  const hasActiveFilters = filters.petId || filters.animalTypes.length > 0 || filters.sessionTypes.length > 0 || filters.dateStart || filters.dateEnd || filters.sortBy !== 'date_asc'

  const filteredSessions = (() => {
    let result = sessions.filter(s => !s.is_cancelled && s.status !== 'cancelled')
    const selectedPet = filters.petId && availablePets.find(p => String(p.id) === String(filters.petId))

    if (selectedPet) {
      result = result.filter(s => petEligibleForSession(s, selectedPet))
    }
    if (filters.animalTypes.length > 0) {
      result = result.filter(s => {
        const allowed = s.allowed_animal_types
          ? s.allowed_animal_types.split(',').map(t => t.trim().toLowerCase())
          : []
        if (allowed.length === 0) return true
        return filters.animalTypes.some(t => allowed.includes(t.toLowerCase()))
      })
    }
    if (filters.sessionTypes.length > 0) {
      result = result.filter(s => {
        const type = (s.session_type || 'individual').toLowerCase()
        return filters.sessionTypes.some(t => t.toLowerCase() === type)
      })
    }
    if (filters.dateStart) {
      const start = new Date(filters.dateStart)
      start.setHours(0, 0, 0, 0)
      result = result.filter(s => new Date(s.session_date) >= start)
    }
    if (filters.dateEnd) {
      const end = new Date(filters.dateEnd)
      end.setHours(23, 59, 59, 999)
      result = result.filter(s => new Date(s.session_date) <= end)
    }
    const sorted = [...result]
    switch (filters.sortBy) {
      case 'date_asc':
        sorted.sort((a, b) => new Date(a.session_date) - new Date(b.session_date))
        break
      case 'date_desc':
        sorted.sort((a, b) => new Date(b.session_date) - new Date(a.session_date))
        break
      case 'price_asc':
        sorted.sort((a, b) => (a.price ?? 999999) - (b.price ?? 999999))
        break
      case 'price_desc':
        sorted.sort((a, b) => (b.price ?? 0) - (a.price ?? 0))
        break
      default:
        break
    }
    return sorted
  })()

  const sessionsByDate = (() => {
    const map = {}
    for (const s of filteredSessions) {
      const d = new Date(s.session_date)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      if (!map[key]) map[key] = []
      map[key].push(s)
    }
    return map
  })()

  const handleCalendarDayClick = (date) => {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const daySessions = sessionsByDate[key] || []
    if (daySessions.length > 0) {
      setSelectedDate(date)
      setShowDayModal(true)
    }
  }

  const selectedDateSessions = selectedDate
    ? (sessionsByDate[`${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`] || [])
    : []

  return (
    <div className="sessions-page">
      <div className="page-header sessions-page-header">
        <h1>Training Sessions</h1>
        <div className="page-header-actions">
          {isPetOwner && (
            <div className="view-toggle">
              <button
                type="button"
                className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                onClick={() => setViewModeAndPersist('list')}
              >
                List View
              </button>
              <button
                type="button"
                className={`view-toggle-btn ${viewMode === 'calendar' ? 'active' : ''}`}
                onClick={() => setViewModeAndPersist('calendar')}
              >
                Calendar View
              </button>
            </div>
          )}
          {!isPetOwner && user?.role === 'admin' && (
            <>
              <button onClick={() => { setEditingSession(null); resetFormData(); setShowForm(true) }}>Create Session</button>
              <button type="button" className="run-auto-cancel-btn" onClick={() => setConfirmAutoCancel(true)} disabled={autoCancelRunning}>
                {autoCancelRunning ? 'Running…' : 'Run auto-cancel check'}
              </button>
            </>
          )}
        </div>
      </div>
      {user?.role === 'admin' && autoCancelResult && (
        <div className={`auto-cancel-result ${autoCancelResult.error ? 'error' : ''}`}>
          {autoCancelResult.error
            ? autoCancelResult.error
            : `${autoCancelResult.message} ${autoCancelResult.count > 0 ? 'Refresh applied.' : ''}`}
        </div>
      )}

      <div className={`sessions-filters-card ${filtersExpanded ? 'expanded' : 'collapsed'}`}>
        <button
          type="button"
          className="sessions-filters-toggle"
          onClick={() => setFiltersExpanded(!filtersExpanded)}
          aria-expanded={filtersExpanded}
        >
          <span className="filters-toggle-text">Filters</span>
          {hasActiveFilters && <span className="filter-badge">{filters.animalTypes.length + filters.sessionTypes.length + (filters.petId ? 1 : 0) + (filters.dateStart || filters.dateEnd ? 1 : 0)}</span>}
          <span className="filters-toggle-results">Showing {filteredSessions.length} of {sessions.length} sessions</span>
          <span className="toggle-icon">{filtersExpanded ? '▲' : '▼'}</span>
        </button>
        <div className="sessions-filters-inner">
          {isPetOwner && availablePets.length > 0 && (
            <div className="filter-section filter-section-full">
              <label className="filter-label">
                <span className="filter-label-icon">🔍</span>
                Filter by Pet
              </label>
              <select
                className="filter-select"
                value={filters.petId}
                onChange={(e) => handleFilterChange('petId', e.target.value)}
              >
                <option value="">All Sessions</option>
                {availablePets.map(pet => (
                  <option key={pet.id} value={pet.id}>
                    {getAnimalEmoji(pet.animal_type || pet.species)} {pet.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="filter-section filter-section-animal">
            <label className="filter-label">
              <span className="filter-label-icon">🐾</span>
              Animal Type
            </label>
            <div className="filter-checkbox-grid">
              {ANIMAL_TYPES.map(t => (
                <label key={t.value} className="filter-checkbox-item">
                  <input
                    type="checkbox"
                    checked={filters.animalTypes.includes(t.value)}
                    onChange={() => handleFilterToggle('animalTypes', t.value)}
                  />
                  <span className="filter-checkbox-label">{getAnimalEmoji(t.value)} {t.label}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="filter-section filter-section-session-type">
            <label className="filter-label">
              <ClipboardList className="filter-label-icon" size={16} />
              Session Type
            </label>
            <div className="filter-checkbox-inline">
              <label className="filter-checkbox-item">
                <input
                  type="checkbox"
                  checked={filters.sessionTypes.includes('class')}
                  onChange={() => handleFilterToggle('sessionTypes', 'class')}
                />
                <span className="filter-checkbox-label">Class</span>
              </label>
              <label className="filter-checkbox-item">
                <input
                  type="checkbox"
                  checked={filters.sessionTypes.includes('individual')}
                  onChange={() => handleFilterToggle('sessionTypes', 'individual')}
                />
                <span className="filter-checkbox-label">Individual</span>
              </label>
              <label className="filter-checkbox-item">
                <input
                  type="checkbox"
                  checked={filters.sessionTypes.includes('recurring_package')}
                  onChange={() => handleFilterToggle('sessionTypes', 'recurring_package')}
                />
                <span className="filter-checkbox-label">Recurring Package</span>
              </label>
            </div>
          </div>
          <div className="filter-section filter-section-dates">
            <label className="filter-label">
              <CalendarDays className="filter-label-icon" size={16} />
              Date Range
            </label>
            <div className="filter-date-range">
              <input
                type="date"
                className="filter-input"
                value={filters.dateStart}
                onChange={(e) => handleFilterChange('dateStart', e.target.value)}
              />
              <span className="filter-date-sep">to</span>
              <input
                type="date"
                className="filter-input"
                value={filters.dateEnd}
                onChange={(e) => handleFilterChange('dateEnd', e.target.value)}
              />
            </div>
          </div>
          <div className="filter-section filter-section-sort">
            <label className="filter-label">
              <ArrowUpDown className="filter-label-icon" size={16} />
              Sort by
            </label>
            <select
              className="filter-select"
              value={filters.sortBy}
              onChange={(e) => handleFilterChange('sortBy', e.target.value)}
            >
              <option value="date_asc">Date (earliest first)</option>
              <option value="date_desc">Date (latest first)</option>
              <option value="price_asc">Price (low to high)</option>
              <option value="price_desc">Price (high to low)</option>
            </select>
          </div>
          {hasActiveFilters && (
            <div className="filter-section filter-section-actions">
              <button type="button" className="clear-filters-btn" onClick={clearFilters}>
                Clear Filters
              </button>
            </div>
          )}
        </div>
      </div>

      {showBookingModal && selectedSession && (() => {
        const availablePetsForBooking = getAvailablePetsForSession(selectedSession)
        if (availablePetsForBooking.length === 0) {
          return (
            <div className="modal-overlay" onClick={() => {
              setShowBookingModal(false)
              setSelectedSession(null)
            }}>
              <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <h2>No Available Pets</h2>
                <p>All your pets are already booked for this session.</p>
                <div className="form-actions">
                  <button type="button" onClick={() => {
                    setShowBookingModal(false)
                    setSelectedSession(null)
                  }}>Close</button>
                </div>
              </div>
            </div>
          )
        }
        return (
          <div className="modal-overlay" onClick={() => {
            setShowBookingModal(false)
            setSelectedSession(null)
            setBookingData({ pet_id: '', notes: '' })
          }}>
<div className="modal-content booking-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Book Session</h2>
              <form onSubmit={handleBookingSubmit}>
                <div className="form-group">
                  <label>Pet *</label>
                  <select
                    name="pet_id"
                    value={bookingData.pet_id}
                    onChange={handleBookingChange}
                    required
                  >
                    <option value="">Select a pet</option>
                    {availablePetsForBooking.map(pet => (
                      <option key={pet.id} value={pet.id}>
                        {getAnimalEmoji(pet.animal_type || pet.species)} {pet.name} ({pet.species || pet.animal_type})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Notes</label>
                  <textarea
                    name="notes"
                    value={bookingData.notes}
                    onChange={handleBookingChange}
                    rows="3"
                    placeholder="Any special requests or notes..."
                  />
                </div>
                <div className="form-actions">
                  <button type="submit">Book Session</button>
                  <button type="button" onClick={() => {
                    setShowBookingModal(false)
                    setSelectedSession(null)
                    setBookingData({ pet_id: '', notes: '' })
                  }}>Cancel</button>
                </div>
              </form>
            </div>
          </div>
        )
      })()}

      {isPetOwner && showTrainerReviewsModal && selectedTrainerForReviews && (
        <div className="modal-overlay" onClick={closeTrainerReviewsModal}>
          <div className="modal-content trainer-reviews-modal" onClick={e => e.stopPropagation()}>
            <h2>{selectedTrainerForReviews.name}</h2>
            {(() => {
              const stats = trainerStats[selectedTrainerForReviews.id] || trainerStats[String(selectedTrainerForReviews.id)]
              const avg = stats?.avg_rating ?? stats?.avgRating
              const count = stats?.count ?? trainerReviewsList.length
              return (
                <>
                  <div className="trainer-reviews-modal-summary">
                    {avg != null && (
                      <p className="trainer-reviews-avg">
                        {renderStars(avg)}
                        <span className="trainer-reviews-avg-text"> {Number(avg).toFixed(1)}/5</span>
                      </p>
                    )}
                    <p className="trainer-reviews-count">Based on {count} review{count !== 1 ? 's' : ''}</p>
                  </div>
                  <div className="trainer-reviews-modal-list">
                    {trainerReviewsLoading ? (
                      <p>Loading reviews…</p>
                    ) : trainerReviewsList.length === 0 ? (
                      <p className="trainer-reviews-empty">No reviews yet.</p>
                    ) : (
                      <ul>
                        {trainerReviewsList.slice(0, 10).map(r => (
                          <li key={r.id} className="trainer-review-item">
                            <div className="trainer-review-rating">{renderStars(r.rating)}</div>
                            {r.review_text && <p className="trainer-review-text">{r.review_text}</p>}
                            <div className="trainer-review-meta">
                              {ownerShortName(r.owner_name)} · {formatDate(r.created_at)}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )
            })()}
            <button type="button" className="modal-close" onClick={closeTrainerReviewsModal}>Close</button>
          </div>
        </div>
      )}

      {isPetOwner && viewMode === 'calendar' && showDayModal && selectedDate && (
        <div className="modal-overlay" onClick={() => { setShowDayModal(false); setSelectedDate(null) }}>
          <div className="modal-content day-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Sessions on {selectedDate.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</h2>
            {selectedDateSessions.length === 0 ? (
              <p className="day-modal-empty">No sessions on this day.</p>
            ) : (
              <ul className="day-sessions-list">
                {selectedDateSessions
                  .sort((a, b) => new Date(a.session_date) - new Date(b.session_date))
                  .map(session => {
                    const enrolled = session.current_participants ?? 0
                    const capacity = session.capacity ?? session.min_participants ?? 1
                    const hasCapacity = !session.pet_id || (session.session_type === 'class' && enrolled < capacity)
                    const availablePetsForBooking = getAvailablePetsForSession(session)
                    const canBook = hasCapacity && availablePetsForBooking.length > 0
                    const isClass = (session.session_type || 'individual') === 'class'
                    return (
                      <li key={session.id} className={`day-session-item ${isClass ? 'type-class' : 'type-individual'}`}>
                        <div className="day-session-info">
                          <span className="day-session-time">{new Date(session.session_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          <span className="day-session-type">{capitalize(session.session_type || 'individual')}</span>
                          <span className="day-session-trainer">{session.trainer_name}</span>
                          {session.price != null && <span className="day-session-price">${session.price}</span>}
                          <span className="day-session-enrollment">{enrolled}/{capacity}</span>
                        </div>
                        {canBook ? (
                          <button type="button" className="day-session-book" onClick={() => { setShowDayModal(false); setSelectedDate(null); handleBookSession(session) }}>
                            Book
                          </button>
                        ) : hasBookingForSession(session) ? (
                          <span className="day-session-badge booked">Booked</span>
                        ) : (
                          <span className="day-session-badge unavailable">Unavailable</span>
                        )}
                      </li>
                    )
                  })}
              </ul>
            )}
            <button type="button" className="day-modal-close" onClick={() => { setShowDayModal(false); setSelectedDate(null) }}>Close</button>
          </div>
        </div>
      )}

      {!isPetOwner && showForm && (
        <div className="modal-overlay" onClick={() => { setShowForm(false); setEditingSession(null); resetFormData() }}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>{editingSession ? 'Edit Session' : 'Create Session'}</h2>
            <form onSubmit={handleSubmit}>
              {user?.role === 'admin' && !editingSession && (
                <div className="form-group">
                  <label>Trainer *</label>
                  <select
                    name="trainer_id"
                    value={formData.trainer_id}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select a trainer</option>
                    {trainers.map(trainer => (
                      <option key={trainer.id} value={trainer.id}>{trainer.name}</option>
                    ))}
                  </select>
                </div>
              )}
              {user?.role === 'admin' && !editingSession && (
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
              )}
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
              {formData.session_type === 'recurring_package' && user?.role === 'admin' && (
                <>
                  <div className="form-group">
                    <label>Start Date *</label>
                    <input type="date" name="start_date" value={formData.start_date} onChange={handleChange} required />
                  </div>
                  <div className="form-group">
                    <label>Number of Weeks *</label>
                    <input type="number" name="weeks_duration" value={formData.weeks_duration} onChange={handleChange} min={1} max={52} required />
                  </div>
                  <div className="form-group">
                    <label>Sessions per Week</label>
                    <input type="number" name="sessions_per_week" value={formData.sessions_per_week} onChange={handleChange} min={1} max={7} />
                  </div>
                  <div className="form-group">
                    <label>Schedule Description</label>
                    <input type="text" name="recurring_schedule" value={formData.recurring_schedule} onChange={handleChange} placeholder="e.g. Tuesdays 6PM" />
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
              {user?.role === 'admin' && !editingSession && (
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
                  </div>
                  <div className="form-group">
                    <label>Allowed animal types</label>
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
                    <label>Allowed breeds</label>
                    <input
                      type="text"
                      name="allowed_breeds"
                      value={formData.allowed_breeds}
                      onChange={handleChange}
                      placeholder="All or comma-separated (e.g. Labrador Retriever, Poodle)"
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
                      Spayed/neutered required
                    </label>
                  </div>
                </>
              )}
              <div className="form-group">
                <label>Notes</label>
                <textarea
                  name="notes"
                  value={formData.notes}
                  onChange={handleChange}
                  rows="3"
                />
              </div>
              {editingSession && (
                <>
                  <div className="form-group">
                    <label>Status</label>
                    <select
                      name="status"
                      value={editingSession.status}
                      onChange={(e) => handleStatusChange(editingSession.id, e.target.value)}
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </>
              )}
              <div className="form-actions">
                <button type="submit" disabled={!!priceError}>Save</button>
                <button type="button" onClick={() => { setShowForm(false); setEditingSession(null); resetFormData() }}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {(viewMode !== 'calendar' || !isPetOwner) ? (
      filteredSessions.length === 0 ? (
        <EmptyState
          icon={CalendarX2}
          heading="No training sessions yet"
          description="No training sessions available yet. Check back soon!"
        />
      ) : (
      <div className="sessions-list stagger-list">
        {filteredSessions.map(session => {
          const enrolled = session.current_participants ?? 0
          const capacity = session.capacity ?? session.min_participants ?? 1
          const progressPct = capacity > 0 ? Math.min(100, (enrolled / capacity) * 100) : 0
          return (
          <div key={session.id} className={`session-card ${session.is_cancelled || session.status === 'cancelled' ? 'cancelled' : ''}`}>
            <div className="session-card-header">
              <h3 className="session-card-title">
                {session.session_type === 'recurring_package'
                  ? `Recurring Package — ${session.weeks_duration ?? '?'} weeks`
                  : isPetOwner
                    ? `${capitalize(session.session_type || 'individual')} Session`
                    : session.pet_name || `${capitalize(session.session_type || 'individual')} Session`}
              </h3>
              <div className="session-card-badges">
                {session.session_type === 'recurring_package' && (
                  <span className="status-badge recurring-package-badge">Recurring Package</span>
                )}
                {isPetOwner && hasBookingForSession(session) && (
                  <span className="status-badge booked-badge">Booked <Check size={12} strokeWidth={3} /></span>
                )}
                {(session.is_cancelled || session.status === 'cancelled') && (
                  <span className="status-badge cancelled-badge">CANCELLED</span>
                )}
                {!session.is_cancelled && session.status !== 'cancelled' && (
                  <span 
                    className="status-badge"
                    style={{ backgroundColor: getStatusColor(session.status) }}
                  >
                    {session.status}
                  </span>
                )}
              </div>
              {(session.is_cancelled || session.status === 'cancelled') && session.cancellation_reason && (
                <p className="session-card-cancellation-reason">{session.cancellation_reason}</p>
              )}
            </div>
            <div className="session-card-main">
              <div className="session-card-row session-card-trainer-row">
                <User className="session-card-row-icon" size={16} />
                <span>
                  <strong>Trainer:</strong>{' '}
                  {isPetOwner ? (
                    <>
                      <button
                        type="button"
                        className="session-card-trainer-link"
                        onClick={() => openTrainerReviewsModal(session)}
                      >
                        {session.trainer_name}
                      </button>
                      {(trainerStats[session.trainer_id]?.avg_rating ?? trainerStats[session.trainer_id]?.avgRating) != null && (
                        <span className="session-card-trainer-rating">
                          {' ★ '}
                          {(trainerStats[session.trainer_id]?.avg_rating ?? trainerStats[session.trainer_id]?.avgRating)}/5
                        </span>
                      )}
                    </>
                  ) : (
                    session.trainer_name
                  )}
                </span>
              </div>
              <div className="session-card-row">
                <CalendarDays className="session-card-row-icon" size={16} />
                <span>
                  {session.session_type === 'recurring_package' && session.start_date && session.end_date
                    ? <><strong>Dates:</strong> {formatDateOnly(session.start_date)} – {formatDateOnly(session.end_date)}</>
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
              {session.pet_name && !isPetOwner && (
                <div className="session-card-row">
                  <span className="session-card-row-icon">{getAnimalEmoji(session.animal_type || session.species)}</span>
                  <span><strong>Pet:</strong> {session.pet_name}</span>
                </div>
              )}
            </div>
            <SessionRequirements session={session} />
            {isPetOwner && hasBookingForSession(session) && (
              <div className="booking-info">
                <p><strong>Your Bookings:</strong></p>
                {getUserBookingsForSession(session).map(booking => (
                  <p key={booking.id} className="booking-pet">
                    {getAnimalEmoji(booking.animal_type || booking.species)} {booking.pet_name} ({booking.species})
                  </p>
                ))}
              </div>
            )}
            {(isPetOwner || canEdit(session)) && (() => {
              const hasBooking = hasBookingForSession(session)
              const eligiblePets = getEligiblePetsForSession(session)
              const availablePets = getAvailablePetsForSession(session)
              const hasCapacity = !session.pet_id || (session.session_type === 'class' && (session.current_participants ?? 0) < (session.capacity ?? 1))
              const requirementsText = getSessionRequirementsText(session)
              
              const InfoIcon = () => (
                <span
                  className="session-requirements-info"
                  title={requirementsText}
                  aria-label="Session requirements"
                >
                  ℹ
                </span>
              )
              
              if (isPetOwner) {
                if (!hasCapacity) return null
                if (eligiblePets.length === 0) {
                  const tooltipMsg = `None of your pets meet the requirements for this session (${requirementsText})`
                  return (
                    <div className="session-card-actions session-card-actions-with-info">
                      <button disabled className="book-button book-button-disabled" title={tooltipMsg}>
                        Book Session
                      </button>
                      <InfoIcon />
                    </div>
                  )
                }
                if (availablePets.length === 0) {
                  return (
                    <div className="session-card-actions session-card-actions-with-info">
                      <span className="status-badge booked-badge">Booked <Check size={12} strokeWidth={3} /></span>
                      <InfoIcon />
                    </div>
                  )
                }
                const label = hasBooking ? 'Book for Another Pet' : 'Book Session'
                return (
                  <div className="session-card-actions">
                    <button onClick={() => handleBookSession(session)} className="book-button">
                      {label}
                    </button>
                  </div>
                )
              }
              
              if (canEdit(session)) {
                return (
                  <div className="session-card-actions">
                    <button onClick={() => handleEdit(session)} className="edit">Edit</button>
                    {session.status === 'scheduled' && (
                      <>
                        <button onClick={() => handleStatusChange(session.id, 'completed')} className="complete">
                          Mark Complete
                        </button>
                        <button onClick={() => setConfirmCancelSessionId(session.id)} className="cancel">
                          Cancel
                        </button>
                      </>
                    )}
                    {user?.role === 'admin' && (
                      <button onClick={() => setConfirmDeleteSessionId(session.id)} className="delete">Delete</button>
                    )}
                  </div>
                )
              }
              return null
            })()}
          </div>
          )
        })}
      </div>
      )
      ) : (
      <div className="sessions-calendar-wrapper">
        <Calendar
          className="sessions-calendar"
          onChange={handleCalendarDayClick}
          value={null}
          tileContent={({ date }) => {
            const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
            const daySessions = sessionsByDate[key] || []
            if (daySessions.length === 0) return null
            return (
              <div className="calendar-tile-content">
                <span className="calendar-tile-count">{daySessions.length}</span>
                <span className="calendar-tile-label">session{daySessions.length !== 1 ? 's' : ''}</span>
              </div>
            )
          }}
          tileClassName={({ date }) => {
            const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
            const daySessions = sessionsByDate[key] || []
            const hasClass = daySessions.some(s => (s.session_type || 'individual') === 'class')
            const hasIndividual = daySessions.some(s => (s.session_type || 'individual') !== 'class')
            const classes = []
            if (daySessions.length > 0) classes.push('has-sessions')
            if (hasClass) classes.push('has-class')
            if (hasIndividual) classes.push('has-individual')
            return classes.join(' ')
          }}
        />
      </div>
    )}
      {(user?.role === 'pet_owner' || user?.role === 'trainer') && (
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
      )}

      <ConfirmModal
        isOpen={confirmDeleteSessionId != null}
        title="Delete session"
        message="Are you sure you want to delete this session? All bookings will be cancelled."
        confirmLabel="Delete"
        onConfirm={doDeleteSession}
        onCancel={() => setConfirmDeleteSessionId(null)}
      />
      <ConfirmModal
        isOpen={confirmCancelSessionId != null}
        title="Cancel session"
        message="Are you sure you want to cancel this session? Pet owners will be notified."
        confirmLabel="Cancel session"
        onConfirm={doCancelSession}
        onCancel={() => setConfirmCancelSessionId(null)}
      />
      <ConfirmModal
        isOpen={confirmAutoCancel}
        title="Run auto-cancel check"
        message="This will automatically cancel sessions below minimum enrollment. Continue?"
        confirmLabel="Continue"
        onConfirm={doRunAutoCancel}
        onCancel={() => setConfirmAutoCancel(false)}
      />
    </div>
  )
}

export default Sessions
