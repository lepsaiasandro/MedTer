import axios from "axios";

// Production: same origin as the API (ASP.NET wwwroot).
// Dev: local backend by default (override with VITE_API_BASE if needed).
export const API_BASE = import.meta.env.PROD
  ? ""
  : (import.meta.env.VITE_API_BASE as string | undefined) || "http://localhost:5234";

const api = axios.create({ baseURL: `${API_BASE}/api` });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = error?.response?.status;
    const url = String(error?.config?.url || "");
    // Don't clear session on failed login/register attempts.
    const authPath = /\/auth\/(login|register|verify-email|resend-email-code|forgot-password|reset-password)/i.test(url);
    if (status === 401 && !authPath && localStorage.getItem("token")) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.dispatchEvent(new Event("medter:session-expired"));
    }
    return Promise.reject(error);
  }
);

export default api;
