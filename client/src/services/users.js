import api from './api'

export const getUsers = () => api.get('/users')
export const getTrainers = () => api.get('/users/trainers')
export const getPetOwners = () => api.get('/users/pet-owners')
export const getOwnerDetail = (id) => api.get(`/users/${id}/owner-detail`)
export const getTrainersList = () => api.get('/users/trainers-list')
export const getTrainerDetail = (id) => api.get(`/users/${id}/trainer-detail`)
