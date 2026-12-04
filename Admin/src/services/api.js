import axios from 'axios';
import { store } from '../store/store';
import { logout } from '../store/slices/authSlice';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
});

let refreshPromise = null;

async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(
        `${import.meta.env.VITE_API_URL || '/api'}/auth/refresh`,
        {},
        { withCredentials: true }
      )
      .then((res) => res)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function clearBrokenSession() {
  try {
    store.dispatch(logout());
  } catch {
    localStorage.removeItem('adminInfo');
  }
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
    window.location.assign('/login');
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const url = String(original?.url || '');
    const isAuthRoute =
      url.includes('/auth/login') ||
      url.includes('/auth/admin/login') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/admin/logout');

    if (status === 401 && original && !original._retry && !isAuthRoute) {
      original._retry = true;
      try {
        await refreshSession();
        try {
          return await api(original);
        } catch (retryErr) {
          if (retryErr.response?.status === 401) {
            await clearBrokenSession();
          }
          return Promise.reject(retryErr);
        }
      } catch {
        await clearBrokenSession();
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  }
);

export default api;

export const getFileUrl = (filePath) => {
  if (!filePath) return '';
  if (/^(https?:|blob:|data:)/i.test(filePath)) return filePath;
  const cleanPath = filePath.startsWith('/') ? filePath : `/${filePath}`;
  const baseUrl = (import.meta.env.VITE_API_URL || '/api').replace(/\/api\/?$/, '');
  return `${baseUrl}${cleanPath}`;
};
