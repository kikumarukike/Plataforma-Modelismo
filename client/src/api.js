import axios from 'axios';
import { clearSession, getAccessToken, getJudgeAccessToken, getJudgeProfile, getJudgeRefreshToken, getModelistRefreshToken, setJudgeSession, setModelistSession } from './auth.js';

const defaultApiBase = (() => {
  if (import.meta.env.PROD) return '/api'; // mismo origen — Express sirve el build
  const host = window.location.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  return `http://${isLocal ? 'localhost' : host}:4000/api`;
})();

// Contador global de requests en vuelo — alimenta el indicador de carga.
let pendingCount = 0;
const pendingListeners = new Set();
export function subscribePending(fn) {
  pendingListeners.add(fn);
  return () => pendingListeners.delete(fn);
}
function trackPending(delta) {
  pendingCount = Math.max(0, pendingCount + delta);
  pendingListeners.forEach((fn) => fn(pendingCount));
}
function trackInstance(instance) {
  instance.interceptors.request.use((config) => { trackPending(1); return config; });
  instance.interceptors.response.use(
    (response) => { trackPending(-1); return response; },
    (error) => { trackPending(-1); return Promise.reject(error); }
  );
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || defaultApiBase,
  withCredentials: true,
});
trackInstance(api);

api.interceptors.request.use((config) => {
  const token = getAccessToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

export const judgeApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL || defaultApiBase,
  withCredentials: true,
});
trackInstance(judgeApi);

judgeApi.interceptors.request.use((config) => {
  const token = getJudgeAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let judgeRefreshPromise = null;

judgeApi.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status !== 401 || original._retry) return Promise.reject(error);
    original._retry = true;
    try {
      if (!judgeRefreshPromise) {
        const refreshToken = getJudgeRefreshToken();
        judgeRefreshPromise = judgeApi.post('/judge-auth/refresh', refreshToken ? { refreshToken } : {}, { _retry: true }).finally(() => { judgeRefreshPromise = null; });
      }
      const { data } = await judgeRefreshPromise;
      if (data.judge) setJudgeSession(data.accessToken, data.judge, data.event, data.refreshToken);
      original.headers.Authorization = `Bearer ${data.accessToken}`;
      return judgeApi(original);
    } catch {
      clearSession();
      return Promise.reject(error);
    }
  }
);

// Descarga un PDF autenticado y lo abre en una pestaña nueva.
export async function openPdf(path, onError) {
  try {
    const res = await api.get(path, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    onError?.(err.response?.data?.message || 'No se pudo generar el PDF.');
  }
}

let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;

    if (error.response?.status !== 401 || original._retry) {
      return Promise.reject(error);
    }

    original._retry = true;

    try {
      if (!refreshPromise) {
        const endpoint = getJudgeProfile() ? '/judge-auth/refresh' : '/modelist-auth/refresh';
        const refreshToken = getJudgeProfile() ? getJudgeRefreshToken() : getModelistRefreshToken();
        refreshPromise = api.post(endpoint, refreshToken ? { refreshToken } : {}, { _retry: true }).finally(() => { refreshPromise = null; });
      }

      const { data } = await refreshPromise;

      if (data.modelist) {
        setModelistSession(data.accessToken, data.modelist, data.refreshToken);
      } else if (data.judge) {
        setJudgeSession(data.accessToken, data.judge, data.event, data.refreshToken);
      }

      original.headers.Authorization = `Bearer ${data.accessToken}`;
      return api(original);
    } catch {
      clearSession();
      return Promise.reject(error);
    }
  }
);
