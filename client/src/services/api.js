import axios from 'axios'

const api = axios.create({
  // Hard-code C# API base URL to avoid Vite proxy issues
  baseURL: 'http://localhost:5062/api',
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export default api
