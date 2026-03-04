import api from './api'

export const getTrainerEarnings = () => api.get('/payments/trainer/earnings')
export const getAdminRevenue = () => api.get('/payments/admin/revenue')
export const markPaymentPaid = (id) => api.post(`/payments/mark-paid/${id}`)
