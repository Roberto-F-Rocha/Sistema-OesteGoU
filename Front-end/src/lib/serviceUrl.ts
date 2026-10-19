// Absolute public API hosts and reverse-proxy paths are both supported.
export const API_BASE_URL = new URL(import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:3001" : "/api"), window.location.origin).href.replace(/\/$/, "");
export const SOCKET_URL = new URL(import.meta.env.VITE_SOCKET_URL || API_BASE_URL, window.location.origin).origin;
export const SOCKET_PATH = import.meta.env.VITE_SOCKET_PATH || "/socket.io";
