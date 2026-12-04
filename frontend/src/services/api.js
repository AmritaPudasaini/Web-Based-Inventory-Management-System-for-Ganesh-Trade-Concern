
import axios from 'axios'

const api = axios.create({
  baseURL: 'http://127.0.0.1:8000/api/',
  headers: {
    'Content-Type': 'application/json',
  },
})

// Attach the saved authentication token to every request.
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('ganesh_token')

    if (token) {
      config.headers.Authorization = `Token ${token}`
    }

    return config
  },
)

// Handle expired or invalid authentication.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('ganesh_token')
      localStorage.removeItem('ganesh_user')

      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }

    return Promise.reject(error)
  },
)

export default api
