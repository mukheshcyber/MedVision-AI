// Empty by default so production requests use the same origin and can be
// routed through the frontend container's reverse proxy. Set VITE_API_URL
// only when the API is hosted on a separate origin.
export const API = import.meta.env.VITE_API_URL || "";

export function apiFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      "ngrok-skip-browser-warning": "true",
    },
  });
}
