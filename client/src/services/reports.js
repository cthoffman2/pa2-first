import api from './api'

export const getDashboardData = () => api.get('/reports/dashboard')

export const getReports = (params = {}) =>
  api.get('/reports', { params: { dateStart: params.dateStart, dateEnd: params.dateEnd, trainerId: params.trainerId, sessionType: params.sessionType } })
