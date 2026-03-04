import api from './api'

/** Normalize session from API (handles snake_case or camelCase) so components can read snake_case. */
export function normalizeSession(s) {
  if (!s) return s
  return {
    ...s,
    id: s.id,
    session_date: s.session_date ?? s.sessionDate,
    session_type: s.session_type ?? s.sessionType,
    duration_minutes: s.duration_minutes ?? s.durationMinutes,
    min_participants: s.min_participants ?? s.minParticipants,
    capacity: s.capacity,
    price: s.price,
    notes: s.notes,
    allowed_animal_types: s.allowed_animal_types ?? s.allowedAnimalTypes,
    allowed_breeds: s.allowed_breeds ?? s.allowedBreeds,
    spay_neuter_required: s.spay_neuter_required ?? s.spayNeuterRequired,
    trainer_id: s.trainer_id ?? s.trainerId,
    owner_id: s.owner_id ?? s.ownerId,
    pet_id: s.pet_id ?? s.petId,
    status: s.status,
    is_cancelled: s.is_cancelled ?? s.isCancelled,
    cancellation_reason: s.cancellation_reason ?? s.cancellationReason,
    current_participants: s.current_participants ?? s.currentParticipants,
    review_count: s.review_count ?? s.reviewCount,
    start_date: s.start_date ?? s.startDate,
    end_date: s.end_date ?? s.endDate,
    weeks_duration: s.weeks_duration ?? s.weeksDuration,
    sessions_per_week: s.sessions_per_week ?? s.sessionsPerWeek,
    recurring_schedule: s.recurring_schedule ?? s.recurringSchedule,
  }
}

/** Safe date string for datetime-local input (local time); never throws. */
export function getSessionDateForInput(s) {
  const d = s?.session_date ?? s?.sessionDate
  if (!d) return ''
  try {
    const date = new Date(d)
    if (isNaN(date.getTime())) return ''
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    const h = String(date.getHours()).padStart(2, '0')
    const min = String(date.getMinutes()).padStart(2, '0')
    return `${y}-${m}-${day}T${h}:${min}`
  } catch {
    return ''
  }
}

export const getSessions = () => api.get('/sessions')
export const getMySessions = () => api.get('/sessions/my-sessions')
export const getSession = (id) => api.get(`/sessions/${id}`)
export const createSession = (data) => api.post('/sessions', data)
export const updateSession = (id, data) => api.put(`/sessions/${id}`, data)
export const deleteSession = (id) => api.delete(`/sessions/${id}`)
export const runAutoCancelCheck = () => api.post('/sessions/run-auto-cancel')
