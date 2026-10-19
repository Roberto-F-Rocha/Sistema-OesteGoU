import { io } from "socket.io-client";
import { SOCKET_PATH, SOCKET_URL } from "@/lib/serviceUrl";

export const socket = io(SOCKET_URL, {
  path: SOCKET_PATH,
  autoConnect: false,
  auth: (callback) => callback({ token: localStorage.getItem("oestegou:accessToken") }),
});

export function connectSocket() {
  // A login may replace an existing account in this tab.
  socket.disconnect();
  socket.connect();
}

export function disconnectSocket() {
  socket.disconnect();
}

export function refreshSocketToken() {
  if (localStorage.getItem("oestegou:accessToken")) {
    socket.disconnect();
    socket.connect();
  }
}
