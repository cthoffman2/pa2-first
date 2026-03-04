import api from './api'

export const createReview = (data) => api.post('/reviews', data)
export const getTrainerReviews = (trainerId) => api.get(`/reviews/trainer/${trainerId}`)
export const getSessionReviews = (sessionId) => api.get(`/reviews/for-session/${sessionId}`)
export const getTrainerStats = (trainerId) => api.get(`/reviews/trainer/${trainerId}/summary`)
export const getTrainersStats = (trainerIds) =>
  api.get('/reviews/trainers-stats', { params: { trainerIds: trainerIds.join(',') } })
export const getFlaggedReviews = () => api.get('/reviews/flagged')
export const flagReview = (id, flagged) => api.patch(`/reviews/${id}/flag`, { flagged })
export const approveReview = (id) => api.patch(`/reviews/${id}/flag`, { flagged: false })
export const deleteReview = (id) => api.delete(`/reviews/${id}`)
