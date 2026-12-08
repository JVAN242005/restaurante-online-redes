import type {
  AdminOrderCreateInput,
  Dish,
  Order,
  OrderCreateInput,
  OrderStatus,
  User,
} from "./types";

const TOKEN_KEY = "restaurante.access_token";
const SESSION_EXPIRED_EVENT = "restaurante:session-expired";

interface ApiErrorBody {
  detail?: unknown;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

function errorMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item !== "object" || item === null) return String(item);
        const issue = item as { loc?: unknown[]; msg?: unknown };
        const field = issue.loc?.slice(1).join(".");
        return `${field ? `${field}: ` : ""}${String(issue.msg ?? "Dato inválido")}`;
      })
      .join(" · ");
  }
  return fallback;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...options, headers });
  if (response.status === 204) return undefined as T;

  const contentType = response.headers.get("content-type") ?? "";
  if (
    !contentType.includes("application/json") &&
    !contentType.includes("+json")
  ) {
    throw new ApiError(
      response.ok
        ? "El servidor devolvió una respuesta inesperada."
        : `No se pudo completar la solicitud (${response.status}).`,
      response.status,
    );
  }
  const payload = (await response.json()) as ApiErrorBody;

  if (!response.ok) {
    if (response.status === 401 && path !== "/api/auth/token") {
      clearToken();
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    throw new ApiError(
      errorMessage(payload?.detail, `No se pudo completar la solicitud (${response.status}).`),
      response.status,
    );
  }
  return payload as T;
}

export function isSessionExpiredEvent(event: Event): boolean {
  return event.type === SESSION_EXPIRED_EVENT;
}

export function getDishes(): Promise<Dish[]> {
  return request("/api/platos");
}

export async function register(input: {
  nombre: string;
  email: string;
  telefono: string;
  password: string;
}): Promise<User> {
  return request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function login(email: string, password: string): Promise<User> {
  const form = new URLSearchParams({ username: email, password });
  const response = await fetch("/api/auth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  const contentType = response.headers.get("content-type") ?? "";
  if (
    !contentType.includes("application/json") &&
    !contentType.includes("+json")
  ) {
    throw new ApiError(
      response.ok
        ? "El servidor devolvió una respuesta inesperada."
        : `No se pudo iniciar sesión (${response.status}).`,
      response.status,
    );
  }
  const payload = (await response.json()) as ApiErrorBody & {
    access_token?: string;
  };
  if (!response.ok || !payload.access_token) {
    throw new ApiError(
      errorMessage(payload.detail, "No se pudo iniciar sesión."),
      response.status,
    );
  }
  setToken(payload.access_token);
  return request<User>("/api/auth/me");
}

export function getCurrentUser(): Promise<User> {
  return request("/api/auth/me");
}

export function updatePhone(telefono: string): Promise<User> {
  return request("/api/auth/me", {
    method: "PATCH",
    body: JSON.stringify({ telefono }),
  });
}

export function createOrder(input: OrderCreateInput): Promise<Order> {
  return request("/api/pedidos", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getMyOrders(): Promise<Order[]> {
  return request("/api/pedidos/mis-pedidos");
}

export function getAdminOrders(): Promise<Order[]> {
  return request("/api/admin/pedidos");
}

export function getStaffOrders(): Promise<Order[]> {
  return request("/api/staff/pedidos");
}

export function updateStaffOrderStatus(
  id: number,
  estado: OrderStatus,
): Promise<Order> {
  return request(`/api/staff/pedidos/${id}/estado`, {
    method: "PATCH",
    body: JSON.stringify({ estado }),
  });
}

export function getAdminOrder(id: number): Promise<Order> {
  return request(`/api/admin/pedidos/${id}`);
}

export function createAdminOrder(
  input: AdminOrderCreateInput,
): Promise<Order> {
  return request("/api/admin/pedidos", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateAdminOrder(
  id: number,
  input: {
    cliente_nombre: string;
    cliente_telefono: string;
    tipo_pedido: "delivery" | "pickup";
    direccion_entrega: string | null;
    estado: OrderStatus;
    items: { plato_id: number; cantidad: number }[];
  },
): Promise<Order> {
  return request(`/api/admin/pedidos/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteAdminOrder(id: number): Promise<void> {
  return request(`/api/admin/pedidos/${id}`, { method: "DELETE" });
}
