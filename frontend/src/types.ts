export type Role = "user" | "admin" | "cocina" | "repartidor";
export type OrderType = "delivery" | "pickup";
export type OrderStatus =
  | "pendiente"
  | "en_cocina"
  | "listo"
  | "llegando_a_recoger"
  | "pedido_recogido"
  | "en_camino"
  | "en_destino"
  | "entregado"
  | "cancelado";

export interface User {
  id: number;
  nombre: string;
  email: string;
  telefono: string | null;
  rol: Role;
}

export interface Dish {
  id: number;
  nombre: string;
  descripcion: string;
  precio: string | number;
  categoria: string;
}

export interface OrderItem {
  plato_id: number | null;
  nombre_plato: string;
  precio_unitario: string | number;
  cantidad: number;
  subtotal: string | number;
}

export interface OrderStatusEvent {
  estado: OrderStatus;
  cambiado_en: string;
  actor_nombre: string | null;
  actor_rol: Role | null;
}

export interface Order {
  id: number;
  usuario_id: number | null;
  repartidor_id: number | null;
  cliente_nombre: string;
  cliente_telefono: string;
  tipo_pedido: OrderType;
  direccion_entrega: string | null;
  total: string | number;
  estado: OrderStatus;
  creado_en: string;
  historial: OrderStatusEvent[];
  items: OrderItem[];
}

export interface OrderItemInput {
  plato_id: number;
  cantidad: number;
}

export interface OrderCreateInput {
  tipo_pedido: OrderType;
  direccion_entrega?: string;
  items: OrderItemInput[];
}

export interface AdminOrderCreateInput extends OrderCreateInput {
  cliente_nombre: string;
  cliente_telefono: string;
  usuario_id?: number;
}

export const ORDER_STATUSES: OrderStatus[] = [
  "pendiente",
  "en_cocina",
  "listo",
  "llegando_a_recoger",
  "pedido_recogido",
  "en_camino",
  "en_destino",
  "entregado",
  "cancelado",
];

export const MAX_ORDER_ITEMS = 30;
