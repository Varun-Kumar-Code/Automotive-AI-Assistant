import type {
  ChatResponse,
  ConversationDetail,
  ConversationSummary,
  DocumentItem,
  User,
  Vehicle,
} from "./types";

const TOKEN_KEY = "automind_access_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...init, headers });
  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const detail =
      data && typeof data === "object" && "detail" in data
        ? String((data as { detail: unknown }).detail)
        : `Request failed (${response.status})`;
    throw new ApiError(detail, response.status);
  }

  return data as T;
}

export const api = {
  register: (email: string, password: string, fullName?: string) =>
    request<User>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, full_name: fullName || null }),
    }),

  login: async (email: string, password: string) => {
    const res = await request<{ access_token: string; token_type: string }>(
      "/api/v1/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }
    );
    setToken(res.access_token);
    return res;
  },

  me: () => request<User>("/api/v1/auth/me"),

  listVehicles: () => request<Vehicle[]>("/api/v1/vehicles"),

  createVehicle: (payload: {
    make: string;
    model: string;
    year: number;
    nickname?: string;
  }) =>
    request<Vehicle>("/api/v1/vehicles", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteVehicle: (id: string) =>
    request<void>(`/api/v1/vehicles/${id}`, { method: "DELETE" }),

  listDocuments: (vehicleId?: string) => {
    const q = vehicleId ? `?vehicle_id=${encodeURIComponent(vehicleId)}` : "";
    return request<DocumentItem[]>(`/api/v1/documents${q}`);
  },

  uploadDocument: (file: File, vehicleId?: string) => {
    const form = new FormData();
    form.append("file", file);
    if (vehicleId) {
      form.append("vehicle_id", vehicleId);
    }
    return request<DocumentItem>("/api/v1/documents/upload", {
      method: "POST",
      body: form,
    });
  },

  ingestDocument: (id: string) =>
    request<DocumentItem>(`/api/v1/documents/${id}/ingest`, { method: "POST" }),

  deleteDocument: (id: string) =>
    request<void>(`/api/v1/documents/${id}`, { method: "DELETE" }),

  listConversations: () =>
    request<ConversationSummary[]>("/api/v1/conversations"),

  getConversation: (id: string) =>
    request<ConversationDetail>(`/api/v1/conversations/${id}`),

  deleteConversation: (id: string) =>
    request<void>(`/api/v1/conversations/${id}`, { method: "DELETE" }),

  chat: (payload: {
    question: string;
    conversation_id?: string | null;
    vehicle_id?: string | null;
  }) =>
    request<ChatResponse>("/api/v1/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
