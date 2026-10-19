import axios from "axios";
import { disconnectSocket, refreshSocketToken } from "@/services/socket";
import { API_BASE_URL } from "./serviceUrl";

let refreshing: { session: string; promise: Promise<string> } | null = null;
const isPublicAuth = (url = "") => /\/auth\/(login|register|refresh|forgot-password|reset-password)(?:[?#]|$)/.test(url);

function clearSessionAndRedirect() {
  disconnectSocket();
  localStorage.removeItem("oestegou:accessToken");
  localStorage.removeItem("oestegou:refreshToken");
  localStorage.removeItem("oestegou:user");

  if (window.location.pathname !== "/login") {
    window.location.replace("/login");
  }
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  // Phone uploads can take longer than ordinary requests over mobile networks.
  if (config.data instanceof FormData && config.timeout === api.defaults.timeout) config.timeout = 120000;
  const destination = new URL(config.url || "", `${API_BASE_URL.replace(/\/$/, "")}/`);
  if (destination.origin !== new URL(API_BASE_URL).origin) throw new Error("Endereço externo não permitido neste cliente da API.");
  const accessToken = localStorage.getItem("oestegou:accessToken");

  if (accessToken && !isPublicAuth(config.url)) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (!originalRequest || isPublicAuth(originalRequest.url)) return Promise.reject(error);
    if (error.response?.status === 403 && ["pending", "inactive", "blocked"].includes(error.response.data?.reason)) {
      clearSessionAndRedirect(); return Promise.reject(error);
    }
    if (error.response?.data?.code === "MUST_CHANGE_PASSWORD" && window.location.pathname !== "/alterar-senha") {
      window.location.replace("/alterar-senha"); return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest?._retry) {
      originalRequest._retry = true;

      const refreshToken = localStorage.getItem("oestegou:refreshToken");

      if (!refreshToken) {
        clearSessionAndRedirect();
        return Promise.reject(error);
      }

      try {
        const currentToken = localStorage.getItem("oestegou:accessToken");
        if (currentToken && originalRequest.headers.Authorization !== `Bearer ${currentToken}`) {
          originalRequest.headers.Authorization = `Bearer ${currentToken}`;
          return api(originalRequest);
        }
        if (!refreshing || refreshing.session !== refreshToken) refreshing = { session: refreshToken, promise: axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken }, { timeout: 15000 }).then(({ data }) => {
          if (localStorage.getItem("oestegou:refreshToken") !== refreshToken) throw new Error("A sessão foi substituída.");
          localStorage.setItem("oestegou:accessToken", data.accessToken);
          refreshSocketToken();
          return data.accessToken as string;
        }).finally(() => { if (refreshing?.session === refreshToken) refreshing = null; }) };
        const token = await refreshing.promise;
        originalRequest.headers.Authorization = `Bearer ${token}`;

        return api(originalRequest);
      } catch (refreshError) {
        const status = (refreshError as { response?: { status?: number } }).response?.status;
        if ((status === 401 || status === 403) && localStorage.getItem("oestegou:refreshToken") === refreshToken) clearSessionAndRedirect();
        return Promise.reject(refreshError);
      }
    }

    if (error.response?.status === 401) {
      clearSessionAndRedirect();
    }

    return Promise.reject(error);
  },
);
