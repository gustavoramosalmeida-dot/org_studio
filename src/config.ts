/**
 * URL do backend que expõe GET /api/org/snapshot.
 * Configure VITE_GRAPH_BACKEND_URL no .env para outro host/porta.
 */
export const GRAPH_BACKEND_URL =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_GRAPH_BACKEND_URL) ||
  "http://localhost:8787";
