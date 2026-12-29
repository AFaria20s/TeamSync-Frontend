const API_URL = import.meta.env.VITE_API_URL + "/api";

export class ApiError extends Error {
  constructor(message, { status, path, timestamp } = {}) {
    super(message);
    this.status = status;
    this.path = path;
    this.timestamp = timestamp;
  }
}

async function request(path, options = {}) {
  const token = localStorage.getItem("teamsync_token");
  const headers = new Headers(options.headers);
  if (
    !headers.has("Content-Type") &&
    options.body &&
    !(options.body instanceof FormData)
  )
    headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (response.status === 401) {
    localStorage.removeItem("teamsync_token");
    window.dispatchEvent(new Event("teamsync:unauthorized"));
  }
  if (!response.ok) {
    let message = `Pedido falhou (${response.status})`;
    let path;
    let timestamp;
    try {
      const body = await response.json();
      message = body.message || body.error || body.errors?.[0] || message;
      path = body.path;
      timestamp = body.timestamp;
    } catch {
      /* API may return an empty error body */
    }
    throw new ApiError(message, {
      status: response.status,
      path,
      timestamp,
    });
  }
  if (response.status === 204) return null;
  // Some Spring endpoints return 200/201 with an empty body. Do not turn a
  // successful mutation into a client-side JSON parse error.
  const text = await response.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(
      "O backend devolveu uma resposta inválida.",
      { status: response.status },
    );
  }
}

export const api = {
  login: (credentials) =>
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    }),
  register: (details) =>
    request("/auth/register", {
      method: "POST",
      body: JSON.stringify(details),
    }),
  verifyEmail: (token) =>
    request(`/auth/verify-email?token=${encodeURIComponent(token)}`, {
      method: "POST",
    }),
  resendVerification: (email) =>
    request("/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  manager: () => request("/manager"),
  updateManager: (manager) =>
    request("/manager/update", {
      method: "PUT",
      body: JSON.stringify(manager),
    }),
  uploadManagerProfilePicture: (file) => {
    const body = new FormData();
    body.append("file", file);
    return request("/manager/profile-picture", { method: "PUT", body });
  },
  removeManagerProfilePicture: () =>
    request("/manager/profile-picture", { method: "DELETE" }),
  team: () => request("/team"),
  updateTeam: (team) =>
    request("/team/update", { method: "PUT", body: JSON.stringify(team) }),
  groups: {
    list: () => request("/groups"),
    create: (group) => request("/groups", { method: "POST", body: JSON.stringify(group) }),
    update: (id, group) => request(`/groups/${id}`, { method: "PUT", body: JSON.stringify(group) }),
    remove: (id) => request(`/groups/${id}`, { method: "DELETE" }),
  },
  list: (resource) => request(`/${resource}`),
  get: (resource, id) => request(`/${resource}/${id}`),
  create: (resource, payload) =>
    request(`/${resource}`, { method: "POST", body: JSON.stringify(payload) }),
  update: (resource, id, payload) =>
    request(`/${resource}/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  remove: (resource, id) => request(`/${resource}/${id}`, { method: "DELETE" }),
};
