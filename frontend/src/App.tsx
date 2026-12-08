import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChefHat,
  ChevronDown,
  CircleUserRound,
  Clock3,
  Flame,
  LogIn,
  MapPin,
  Minus,
  PackageCheck,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Truck,
  Utensils,
  X,
} from "lucide-react";
import {
  ApiError,
  clearToken,
  createAdminOrder,
  createOrder,
  deleteAdminOrder,
  getAdminOrder,
  getAdminOrders,
  getCurrentUser,
  getDishes,
  getMyOrders,
  getStaffOrders,
  isSessionExpiredEvent,
  login,
  register,
  updateStaffOrderStatus,
  updateAdminOrder,
  updatePhone,
} from "./api";
import type {
  AdminOrderCreateInput,
  Dish,
  Order,
  OrderStatus,
  OrderType,
  User,
} from "./types";
import { MAX_ORDER_ITEMS, ORDER_STATUSES } from "./types";

type Page = "menu" | "orders" | "profile" | "admin" | "staff";
type Cart = Record<number, number>;

const money = new Intl.NumberFormat("es-PA", {
  style: "currency",
  currency: "USD",
});
const phonePattern = /^[0-9]{4}-[0-9]{4}$/;

function price(value: string | number): number {
  return Number(value);
}

function errorText(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "No pudimos conectar con el servicio. Inténtalo de nuevo.";
  }
  if (error.status === 401) {
    return error.message.toLocaleLowerCase("es").includes("incorrect")
      ? error.message
      : "Inicia sesión para continuar.";
  }
  if (error.status === 403) {
    return "Tu cuenta no tiene permisos para realizar esta acción.";
  }
  if (error.status === 409) return error.message;
  if (error.status === 422) return `Revisa los datos: ${error.message}`;
  if (error.status >= 500) {
    return "El servicio no está disponible por el momento. Inténtalo más tarde.";
  }
  return error.message;
}

function statusLabel(status: OrderStatus, type?: OrderType): string {
  const labels: Record<OrderStatus, string> = {
    pendiente: "Pedido recibido",
    en_cocina: "En cocina",
    listo: type === "pickup" ? "Listo para retirar" : "Listo para reparto",
    llegando_a_recoger: "Repartidor va a recogerlo",
    pedido_recogido: "Pedido recogido",
    en_camino: "En camino a tu dirección",
    en_destino: "Repartidor en tu ubicación",
    entregado: type === "pickup" ? "Retirado" : "Entregado",
    cancelado: "Cancelado",
  };
  return labels[status];
}

function nextStaffStatus(role: User["rol"], order: Order): OrderStatus | null {
  if (role === "cocina") {
    if (order.estado === "pendiente") return "en_cocina";
    if (order.estado === "en_cocina") return "listo";
    if (order.tipo_pedido === "pickup" && order.estado === "listo") {
      return "entregado";
    }
    return null;
  }
  if (role === "repartidor") {
    const next: Partial<Record<OrderStatus, OrderStatus>> = {
      listo: "llegando_a_recoger",
      llegando_a_recoger: "pedido_recogido",
      pedido_recogido: "en_camino",
      en_camino: "en_destino",
      en_destino: "entregado",
    };
    return next[order.estado] ?? null;
  }
  return null;
}

function elapsedLabel(startedAt: string, now: number): string {
  const elapsedMinutes = Math.max(
    0,
    Math.floor((now - new Date(startedAt).getTime()) / 60_000),
  );
  if (elapsedMinutes < 60) return `${elapsedMinutes} min en esta etapa`;
  const hours = Math.floor(elapsedMinutes / 60);
  const minutes = elapsedMinutes % 60;
  return `${hours} h ${minutes} min en esta etapa`;
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState(false);
  const [page, setPage] = useState<Page>("menu");
  const [cart, setCart] = useState<Cart>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [registerMode, setRegisterMode] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [staffOrders, setStaffOrders] = useState<Order[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [adminCreateOpen, setAdminCreateOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Todos");
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const handleExpired = (event: Event) => {
      if (!isSessionExpiredEvent(event)) return;
      setUser(null);
      setPage((current) => (current === "admin" ? "menu" : current));
      setNotice("Tu sesión expiró. Inicia sesión nuevamente para continuar.");
    };
    window.addEventListener("restaurante:session-expired", handleExpired);
    if (localStorage.getItem("restaurante.access_token")) {
      getCurrentUser()
        .then(setUser)
        .catch((error: unknown) => {
          if (error instanceof ApiError && error.status !== 401) {
            setNotice(errorText(error));
          }
        });
    }
    return () =>
      window.removeEventListener("restaurante:session-expired", handleExpired);
  }, []);

  useEffect(() => {
    getDishes()
      .then((menu) => {
        setDishes(menu);
        setMenuError(false);
      })
      .catch((error: unknown) => {
        setMenuError(true);
        setNotice(errorText(error));
      })
      .finally(() => setMenuLoading(false));
  }, []);

  useEffect(() => {
    if (!user || (page !== "orders" && page !== "staff")) return;
    const refresh = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const request = page === "orders" ? getMyOrders() : getStaffOrders();
      void request
        .then((updatedOrders) => {
          if (page === "orders") setOrders(updatedOrders);
          else setStaffOrders(updatedOrders);
        })
        .catch((error: unknown) => setNotice(errorText(error)));
    }, 15_000);
    return () => window.clearInterval(refresh);
  }, [page, user?.id]);

  const categories = useMemo(
    () => ["Todos", ...new Set(dishes.map((dish) => dish.categoria))],
    [dishes],
  );
  const filteredDishes = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es");
    return dishes.filter((dish) => {
      const matchesCategory = category === "Todos" || dish.categoria === category;
      const matchesSearch =
        !query ||
        `${dish.nombre} ${dish.descripcion} ${dish.categoria}`
          .toLocaleLowerCase("es")
          .includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [category, dishes, search]);
  const cartItems = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, quantity]) => ({
          dish: dishes.find((item) => item.id === Number(id)),
          quantity,
        }))
        .filter(
          (item): item is { dish: Dish; quantity: number } =>
            item.dish !== undefined,
        ),
    [cart, dishes],
  );
  const cartCount = Object.values(cart).reduce((total, count) => total + count, 0);
  const cartTotal = cartItems.reduce(
    (total, item) => total + price(item.dish.precio) * item.quantity,
    0,
  );

  function showNotice(message: string) {
    window.clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 5000);
  }

  function changeQuantity(dishId: number, amount: number) {
    setCart((current) => {
      const next = { ...current };
      const quantity = (next[dishId] ?? 0) + amount;
      if (quantity <= 0) delete next[dishId];
      else next[dishId] = Math.min(quantity, 100);
      return next;
    });
  }

  async function loadOrders() {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setOrdersLoading(true);
    try {
      setOrders(await getMyOrders());
    } catch (error) {
      showNotice(errorText(error));
    } finally {
      setOrdersLoading(false);
    }
  }

  async function openPage(nextPage: Page) {
    setPage(nextPage);
    setNotice("");
    if (nextPage === "orders") await loadOrders();
    if (nextPage === "profile" && !user) setAuthOpen(true);
    if (nextPage === "staff") {
      if (user?.rol !== "cocina" && user?.rol !== "repartidor") {
        setNotice("Esta sección es exclusiva para el equipo operativo.");
        setPage("menu");
        return;
      }
      setStaffLoading(true);
      try {
        setStaffOrders(await getStaffOrders());
      } catch (error) {
        showNotice(errorText(error));
      } finally {
        setStaffLoading(false);
      }
    }
    if (nextPage === "admin") {
      if (user?.rol !== "admin") {
        setNotice("Esta sección es exclusiva para administradores.");
        setPage("menu");
        return;
      }
      setAdminLoading(true);
      setSelectedOrder(null);
      try {
        setAdminOrders(await getAdminOrders());
      } catch (error) {
        showNotice(errorText(error));
      } finally {
        setAdminLoading(false);
      }
    }
  }

  async function handleLogin(email: string, password: string) {
    const account = await login(email, password);
    setUser(account);
    setAuthOpen(false);
    showNotice(`¡Qué bueno verte, ${account.nombre.split(" ")[0]}!`);
    if (page === "orders") {
      setOrdersLoading(true);
      try {
        setOrders(await getMyOrders());
      } catch (error) {
        showNotice(errorText(error));
      } finally {
        setOrdersLoading(false);
      }
    }
  }

  async function handleRegister(input: {
    nombre: string;
    email: string;
    telefono: string;
    password: string;
  }) {
    await register(input);
    await handleLogin(input.email, input.password);
  }

  function handleLogout() {
    clearToken();
    setUser(null);
    setSelectedOrder(null);
    setStaffOrders([]);
    setPage("menu");
    showNotice("Cerraste sesión correctamente.");
  }

  async function checkout(type: OrderType, address: string) {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    if (!user.telefono) {
      setCartOpen(false);
      setPage("profile");
      showNotice("Completa tu teléfono en el perfil antes de pedir.");
      return;
    }
    try {
      const order = await createOrder({
        tipo_pedido: type,
        ...(type === "delivery" ? { direccion_entrega: address.trim() } : {}),
        items: cartItems.map(({ dish, quantity }) => ({
          plato_id: dish.id,
          cantidad: quantity,
        })),
      });
      setCart({});
      setCartOpen(false);
      setPage("orders");
      await loadOrders();
      showNotice(`Pedido #${order.id} confirmado. ¡Gracias por elegirnos!`);
    } catch (error) {
      showNotice(errorText(error));
    }
  }

  async function openAdminOrder(id: number) {
    setSelectedOrder(null);
    try {
      setSelectedOrder(await getAdminOrder(id));
    } catch (error) {
      showNotice(errorText(error));
    }
  }

  async function refreshAdminOrders() {
    setAdminOrders(await getAdminOrders());
  }

  async function advanceStaffOrder(id: number, status: OrderStatus) {
    try {
      await updateStaffOrderStatus(id, status);
      setStaffOrders(await getStaffOrders());
      showNotice(`El pedido #${id} pasó a «${statusLabel(status)}».`);
    } catch (error) {
      showNotice(errorText(error));
    }
  }

  async function createAdminOrderFromForm(input: AdminOrderCreateInput) {
    try {
      const created = await createAdminOrder(input);
      await refreshAdminOrders();
      setAdminCreateOpen(false);
      setSelectedOrder(created);
      showNotice(`Se creó el pedido #${created.id}.`);
    } catch (error) {
      showNotice(errorText(error));
      throw error;
    }
  }

  async function saveAdminOrder(
    id: number,
    input: {
      cliente_nombre: string;
      cliente_telefono: string;
      tipo_pedido: OrderType;
      direccion_entrega: string | null;
      estado: OrderStatus;
      items: { plato_id: number; cantidad: number }[];
    },
  ) {
    try {
      const updated = await updateAdminOrder(id, input);
      setSelectedOrder(updated);
      await refreshAdminOrders();
      showNotice(`Pedido #${id} actualizado.`);
    } catch (error) {
      showNotice(errorText(error));
      throw error;
    }
  }

  async function removeAdminOrder(id: number) {
    if (!window.confirm(`¿Eliminar el pedido #${id}? Esta acción no se puede deshacer.`)) {
      return;
    }
    try {
      await deleteAdminOrder(id);
      setSelectedOrder(null);
      await refreshAdminOrders();
      showNotice(`Pedido #${id} eliminado.`);
    } catch (error) {
      showNotice(errorText(error));
    }
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <button className="brand" onClick={() => void openPage("menu")} aria-label="Ir al inicio">
          <span className="brand-mark"><Flame size={21} fill="currentColor" /></span>
          <span>Casa <b>Oliva</b><small>COCINA DE BARRIO</small></span>
        </button>
        <nav className="main-nav" aria-label="Navegación principal">
          <button className={page === "menu" ? "nav-link active" : "nav-link"} onClick={() => void openPage("menu")}>Menú</button>
          {user && <button className={page === "orders" ? "nav-link active" : "nav-link"} onClick={() => void openPage("orders")}>Mis pedidos</button>}
          {(user?.rol === "cocina" || user?.rol === "repartidor") && <button className={page === "staff" ? "nav-link active" : "nav-link"} onClick={() => void openPage("staff")}>{user.rol === "cocina" ? "Cocina" : "Repartos"}</button>}
          {user?.rol === "admin" && <button className={page === "admin" ? "nav-link active" : "nav-link"} onClick={() => void openPage("admin")}>Administración</button>}
        </nav>
        <div className="header-actions">
          {user ? (
            <button className="account-button" onClick={() => void openPage("profile")}>
              <CircleUserRound size={18} />
              <span>{user.nombre.split(" ")[0]}</span>
              {user.rol !== "user" && <span className="role-pill">{user.rol === "admin" ? "Admin" : user.rol === "cocina" ? "Cocina" : "Reparto"}</span>}
            </button>
          ) : (
            <button className="login-link" onClick={() => { setRegisterMode(false); setAuthOpen(true); }}>
              <LogIn size={17} /> <span>Iniciar sesión</span>
            </button>
          )}
          {user && <button className="logout-link" onClick={handleLogout} aria-label="Cerrar sesión">Salir</button>}
          <button className="cart-button" onClick={() => setCartOpen(true)} aria-label={`Carrito, ${cartCount} productos`}>
            <ShoppingCart size={19} /><span>Carrito</span><b>{cartCount}</b>
          </button>
        </div>
      </header>

      <main>
        {notice && (
          <div className="notice" role="status">
            <span>{notice}</span>
            <button onClick={() => setNotice("")} aria-label="Cerrar aviso"><X size={16} /></button>
          </div>
        )}
        {page === "menu" && (
          <>
            <section className="hero">
              <div className="hero-copy">
                <span className="eyebrow"><span className="eyebrow-dot" /> SABOR QUE SE SIENTE COMO EN CASA</span>
                <h1>Un buen día<br />empieza con <em>buena comida.</em></h1>
                <p>Platos hechos con cariño, ingredientes frescos y ese toque que siempre te hace volver.</p>
                <button className="button button-lime" onClick={() => document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" })}>
                  Explorar el menú <ArrowRight size={17} />
                </button>
                <div className="hero-note"><span className="avatar-stack"><i>🍋</i><i>🥑</i><i>🍅</i></span><span>Preparado al momento, todos los días</span></div>
              </div>
              <div className="hero-art" aria-hidden="true">
                <div className="hero-circle hero-circle-one" /><div className="hero-circle hero-circle-two" />
                <div className="hero-bowl"><span>🥗</span></div>
                <div className="hero-leaf leaf-one">✦</div><div className="hero-leaf leaf-two">✦</div>
                <div className="hero-sticker"><span>FRESCO</span><b>Y rico</b><small>siempre</small></div>
                <div className="hero-caption"><span className="caption-line" /> HECHO CON AMOR</div>
              </div>
            </section>

            <section className="benefit-row" aria-label="Beneficios">
              <div><span className="benefit-icon"><ChefHat size={20} /></span><span><b>Hecho al momento</b><small>Con ingredientes frescos</small></span></div>
              <div><span className="benefit-icon"><Truck size={20} /></span><span><b>A tu puerta</b><small>O listo para recoger</small></span></div>
              <div><span className="benefit-icon"><HeartIcon /></span><span><b>Con mucho cariño</b><small>Como debe ser</small></span></div>
            </section>

            <section className="menu-section" id="menu">
              <div className="section-heading">
                <div><span className="eyebrow eyebrow-dark">NUESTRO MENÚ</span><h2>¿Qué se te antoja?</h2><p>Lo bueno se comparte. Elige tus favoritos.</p></div>
                <label className="search-box"><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar un plato..." aria-label="Buscar platos" /></label>
              </div>
              <div className="category-list" role="group" aria-label="Filtrar por categoría">
                {categories.map((item) => <button key={item} className={category === item ? "category-chip selected" : "category-chip"} onClick={() => setCategory(item)}>{item}</button>)}
              </div>
              {menuLoading ? (
                <div className="loading-grid" aria-label="Cargando menú">{[1, 2, 3].map((item) => <div className="skeleton-card" key={item} />)}</div>
              ) : menuError ? (
                <div className="empty-state"><Utensils size={28} /><h3>No pudimos cargar el menú</h3><p>Comprueba la conexión e inténtalo otra vez.</p><button className="button button-outline" onClick={() => { setMenuLoading(true); getDishes().then((menu) => { setDishes(menu); setMenuError(false); }).catch((error: unknown) => { setMenuError(true); showNotice(errorText(error)); }).finally(() => setMenuLoading(false)); }}>Reintentar</button></div>
              ) : filteredDishes.length ? (
                <div className="dish-grid">
                  {filteredDishes.map((dish, index) => (
                    <article className={`dish-card dish-tone-${index % 4}`} key={dish.id}>
                      <div className="dish-art">
                        <span className="dish-category">{dish.categoria}</span>
                        <span className="dish-emoji" aria-hidden="true">{dishEmoji(dish)}</span>
                        <span className="dish-art-label">CASA OLIVA</span>
                      </div>
                      <div className="dish-info">
                        <div className="dish-title-row"><h3>{dish.nombre}</h3><span className="dish-price">{money.format(price(dish.precio))}</span></div>
                        <p>{dish.descripcion}</p>
                        <button className="add-button" onClick={() => {
                          if (!cart[dish.id] && Object.keys(cart).length >= MAX_ORDER_ITEMS) {
                            showNotice(`Puedes agregar hasta ${MAX_ORDER_ITEMS} platos distintos por pedido.`);
                            return;
                          }
                          changeQuantity(dish.id, 1);
                          showNotice(`${dish.nombre} agregado al carrito.`);
                        }}>
                          <Plus size={17} /> Agregar al carrito
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : <div className="empty-state"><Utensils size={28} /><h3>{dishes.length ? "No encontramos ese plato" : "No hay platos disponibles por ahora"}</h3><p>{dishes.length ? "Prueba con otra búsqueda o categoría." : "Vuelve pronto para descubrir el menú."}</p></div>}
            </section>
          </>
        )}
        {page === "orders" && <CustomerOrders orders={orders} loading={ordersLoading} onReload={() => void loadOrders()} onMenu={() => void openPage("menu")} />}
        {page === "staff" && user && (user.rol === "cocina" || user.rol === "repartidor") && <StaffPanel user={user} orders={staffOrders} loading={staffLoading} onRefresh={() => void getStaffOrders().then(setStaffOrders).catch((error: unknown) => showNotice(errorText(error)))} onAdvance={advanceStaffOrder} />}
        {page === "profile" && user && <Profile user={user} onUpdated={setUser} onNotice={showNotice} />}
        {page === "admin" && user?.rol === "admin" && (
          <AdminPanel orders={adminOrders} loading={adminLoading} selected={selectedOrder} dishes={dishes}
            onSelect={(id) => void openAdminOrder(id)} onCreate={() => setAdminCreateOpen(true)}
            onSave={(id, input) => saveAdminOrder(id, input)} onDelete={(id) => void removeAdminOrder(id)}
            onBack={() => setSelectedOrder(null)} onRefresh={() => void refreshAdminOrders()} />
        )}
      </main>
      <footer className="site-footer"><span className="footer-brand"><Flame size={16} fill="currentColor" /> Casa Oliva</span><span>Comida rica. Momentos felices.</span><span>Hecho con cariño en Panamá <span aria-hidden="true">♥</span></span></footer>

      {cartOpen && <CartDrawer items={cartItems} total={cartTotal} onChange={changeQuantity} onClose={() => setCartOpen(false)} onCheckout={checkout} />}
      {authOpen && <AuthDialog registerMode={registerMode} onClose={() => setAuthOpen(false)} onSwitch={() => setRegisterMode((current) => !current)} onLogin={handleLogin} onRegister={handleRegister} />}
      {adminCreateOpen && <AdminOrderDialog dishes={dishes} onClose={() => setAdminCreateOpen(false)} onCreate={createAdminOrderFromForm} />}
    </div>
  );
}

function HeartIcon() {
  return <span aria-hidden="true">♡</span>;
}

function dishEmoji(dish: Dish): string {
  const text = `${dish.nombre} ${dish.categoria}`.toLocaleLowerCase("es");
  if (text.includes("hamburg")) return "🍔";
  if (text.includes("limon") || text.includes("jugo")) return "🍋";
  if (text.includes("papa")) return "🍟";
  if (text.includes("pollo")) return "🍗";
  if (text.includes("ensalada")) return "🥗";
  if (text.includes("postre") || text.includes("dulce")) return "🍰";
  if (text.includes("bebida")) return "🥤";
  if (text.includes("pizza")) return "🍕";
  return "🍽️";
}

function CartDrawer({
  items,
  total,
  onChange,
  onClose,
  onCheckout,
}: {
  items: { dish: Dish; quantity: number }[];
  total: number;
  onChange: (id: number, delta: number) => void;
  onClose: () => void;
  onCheckout: (type: OrderType, address: string) => Promise<void>;
}) {
  const [type, setType] = useState<OrderType>("delivery");
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!items.length) return;
    if (type === "delivery" && !address.trim()) {
      setFormError("Escribe la dirección de entrega.");
      return;
    }
    setSubmitting(true);
    setFormError("");
    try {
      await onCheckout(type, address);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title">
        <div className="drawer-heading"><div><span className="eyebrow eyebrow-dark">TU SELECCIÓN</span><h2 id="cart-title">Tu carrito <span className="count-bubble">{items.reduce((sum, item) => sum + item.quantity, 0)}</span></h2></div><button className="icon-button" onClick={onClose} aria-label="Cerrar carrito"><X /></button></div>
        {!items.length ? (
          <div className="cart-empty"><span className="empty-bag"><ShoppingBag size={30} /></span><h3>Tu carrito está esperando</h3><p>Agrega algo rico del menú para empezar.</p><button className="button button-dark" onClick={onClose}>Ver el menú <ArrowRight size={16} /></button></div>
        ) : (
          <>
            <div className="cart-items">
              {items.map(({ dish, quantity }) => <div className="cart-item" key={dish.id}><span className="cart-item-art">{dishEmoji(dish)}</span><div className="cart-item-copy"><b>{dish.nombre}</b><small>{money.format(price(dish.precio))} c/u</small><div className="quantity-control"><button onClick={() => onChange(dish.id, -1)} aria-label={`Quitar uno de ${dish.nombre}`}><Minus size={13} /></button><span>{quantity}</span><button onClick={() => onChange(dish.id, 1)} aria-label={`Agregar uno de ${dish.nombre}`}><Plus size={13} /></button></div></div><b className="line-total">{money.format(price(dish.precio) * quantity)}</b></div>)}
            </div>
            <form className="checkout-form" onSubmit={(event) => void submit(event)}>
              <span className="form-label">¿Cómo lo prefieres?</span>
              <div className="delivery-options">
                <button type="button" className={type === "delivery" ? "delivery-option active" : "delivery-option"} onClick={() => setType("delivery")}><Truck size={18} /><span><b>Delivery</b><small>A tu dirección</small></span></button>
                <button type="button" className={type === "pickup" ? "delivery-option active" : "delivery-option"} onClick={() => setType("pickup")}><ShoppingBag size={18} /><span><b>Recoger</b><small>En el restaurante</small></span></button>
              </div>
              {type === "delivery" && <label className="field-label">Dirección de entrega<input value={address} onChange={(event) => setAddress(event.target.value)} maxLength={255} placeholder="Calle, edificio, referencia..." required /></label>}
              {formError && <p className="form-error" role="alert">{formError}</p>}
              <div className="total-row"><span>Subtotal</span><b>{money.format(total)}</b></div>
              <p className="checkout-note">El total final se calcula al confirmar tu pedido.</p>
              <button className="button button-dark checkout-button" disabled={submitting}>{submitting ? "Confirmando..." : "Continuar con el pedido"} <ArrowRight size={17} /></button>
            </form>
          </>
        )}
      </aside>
    </div>
  );
}

function AuthDialog({
  registerMode,
  onClose,
  onSwitch,
  onLogin,
  onRegister,
}: {
  registerMode: boolean;
  onClose: () => void;
  onSwitch: () => void;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (input: { nombre: string; email: string; telefono: string; password: string }) => Promise<void>;
}) {
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [telefono, setTelefono] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      if (registerMode) await onRegister({ nombre: nombre.trim(), email: email.trim(), telefono: telefono.trim(), password });
      else await onLogin(email.trim(), password);
    } catch (issue) {
      setError(errorText(issue));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="icon-button dialog-close" onClick={onClose} aria-label="Cerrar"><X /></button>
        <div className="auth-mark"><Flame size={24} fill="currentColor" /></div>
        <span className="eyebrow eyebrow-dark">{registerMode ? "BIENVENIDO A LA MESA" : "QUÉ GUSTO VERTE"}</span>
        <h2 id="auth-title">{registerMode ? "Crea tu cuenta" : "Inicia sesión"}</h2>
        <p>{registerMode ? "Regístrate para hacer pedidos y seguirlos fácilmente." : "Entra a tu cuenta y sigue disfrutando de Casa Oliva."}</p>
        <form onSubmit={(event) => void submit(event)} className="auth-form">
          {registerMode && <label className="field-label">Nombre completo<input value={nombre} onChange={(event) => setNombre(event.target.value)} minLength={1} maxLength={120} autoComplete="name" placeholder="María González" required /></label>}
          <label className="field-label">Correo electrónico<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} autoComplete="email" placeholder="maria.gonzalez@example.com" required /></label>
          {registerMode && <label className="field-label">Teléfono <span className="field-hint">Formato 6000-0000</span><input value={telefono} onChange={(event) => setTelefono(event.target.value)} pattern="[0-9]{4}-[0-9]{4}" title="Usa el formato 6000-0000" placeholder="6000-0000" autoComplete="tel" required /></label>}
          <label className="field-label">Contraseña<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={registerMode ? 12 : 1} maxLength={128} autoComplete={registerMode ? "new-password" : "current-password"} required /></label>
          {registerMode && <small className="password-note">Usa al menos 12 caracteres. Las cuentas nuevas tienen rol de cliente.</small>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark auth-submit" disabled={loading}>{loading ? "Un momento..." : registerMode ? "Crear cuenta" : "Entrar"} <ArrowRight size={17} /></button>
        </form>
        <p className="auth-switch">{registerMode ? "¿Ya tienes cuenta?" : "¿Primera vez por aquí?"} <button onClick={onSwitch}>{registerMode ? "Inicia sesión" : "Crea tu cuenta"}</button></p>
      </section>
    </div>
  );
}

function CustomerOrders({
  orders,
  loading,
  onReload,
  onMenu,
}: {
  orders: Order[];
  loading: boolean;
  onReload: () => void;
  onMenu: () => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  return (
    <section className="content-page">
      <div className="page-title-row"><div><span className="eyebrow eyebrow-dark">TU HISTORIAL</span><h1>Mis pedidos</h1><p>Un vistazo a todo lo rico que has pedido.</p></div><button className="button button-outline" onClick={onReload}><Clock3 size={16} /> Actualizar</button></div>
      {loading ? <div className="loading-panel">Cargando tus pedidos...</div> : orders.length ? (
        <div className="orders-list">{orders.map((order) => <article className="order-card" key={order.id}>
          <button className="order-summary" onClick={() => setExpanded(expanded === order.id ? null : order.id)} aria-expanded={expanded === order.id}>
            <span className="order-number">#{order.id}</span><span className={`status-pill status-${order.estado}`}>{statusLabel(order.estado, order.tipo_pedido)}</span><span className="order-kind">{order.tipo_pedido === "delivery" ? <Truck size={15} /> : <ShoppingBag size={15} />}{order.tipo_pedido === "delivery" ? "Delivery" : "Recoger"}</span><b className="order-total">{money.format(price(order.total))}</b><ChevronDown className={expanded === order.id ? "chevron rotated" : "chevron"} size={18} />
          </button>
          <OrderTimeline order={order} />
          {expanded === order.id && <div className="order-details"><div className="order-detail-lines">{order.items.map((item, index) => <div key={`${item.plato_id ?? item.nombre_plato}-${index}`}><span>{item.cantidad} × {item.nombre_plato}</span><b>{money.format(price(item.subtotal))}</b></div>)}</div>{order.direccion_entrega && <p className="order-address"><MapPin size={15} />{order.direccion_entrega}</p>}<p className="order-contact">{order.cliente_nombre} · {order.cliente_telefono}</p></div>}
        </article>)}</div>
      ) : <div className="empty-state panel-empty"><span className="empty-bag"><ShoppingBag size={29} /></span><h3>Tu próxima comida favorita te espera</h3><p>Todavía no tienes pedidos. Explora el menú y arma algo rico.</p><button className="button button-dark" onClick={onMenu}>Ir al menú <ArrowRight size={16} /></button></div>}
    </section>
  );
}

function OrderTimeline({ order }: { order: Order }) {
  const [now, setNow] = useState(Date.now());
  const steps: OrderStatus[] = order.tipo_pedido === "delivery"
    ? ["pendiente", "en_cocina", "listo", "llegando_a_recoger", "pedido_recogido", "en_camino", "en_destino", "entregado"]
    : ["pendiente", "en_cocina", "listo", "entregado"];
  const currentIndex = steps.indexOf(order.estado);
  const currentEvent = [...order.historial].reverse().find((event) => event.estado === order.estado);

  useEffect(() => {
    if (order.estado === "entregado" || order.estado === "cancelado") return;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [order.estado]);

  if (order.estado === "cancelado") {
    return <div className="timeline-cancelled">Este pedido fue cancelado.</div>;
  }

  return (
    <div className="order-timeline" aria-label={`Seguimiento del pedido ${order.id}`}>
      <div className="timeline-heading">
        <span><Clock3 size={14} /> {statusLabel(order.estado, order.tipo_pedido)}</span>
        <small>{elapsedLabel(currentEvent?.cambiado_en ?? order.creado_en, now)}</small>
      </div>
      <ol>
        {steps.map((step, index) => {
          const event = order.historial.find((entry) => entry.estado === step);
          const isCurrent = step === order.estado;
          const isComplete = currentIndex >= 0 && index < currentIndex;
          return (
            <li className={isCurrent ? "timeline-step current" : isComplete ? "timeline-step complete" : "timeline-step"} key={step}>
              <span className="timeline-marker" aria-hidden="true">{isComplete ? <Check size={11} /> : null}</span>
              <span className="timeline-step-copy">
                <b>{statusLabel(step, order.tipo_pedido)}</b>
                {event && <small>{new Date(event.cambiado_en).toLocaleString("es-PA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function StaffPanel({
  user,
  orders,
  loading,
  onRefresh,
  onAdvance,
}: {
  user: User;
  orders: Order[];
  loading: boolean;
  onRefresh: () => void;
  onAdvance: (id: number, status: OrderStatus) => Promise<void>;
}) {
  const [workingOn, setWorkingOn] = useState<number | null>(null);
  const isKitchen = user.rol === "cocina";

  async function advance(order: Order, next: OrderStatus) {
    setWorkingOn(order.id);
    try {
      await onAdvance(order.id, next);
    } finally {
      setWorkingOn(null);
    }
  }

  return (
    <section className="content-page staff-page">
      <div className="staff-banner">
        <span className="staff-banner-icon">{isKitchen ? <ChefHat size={25} /> : <Truck size={25} />}</span>
        <div>
          <span className="eyebrow">{isKitchen ? "EQUIPO DE COCINA" : "EQUIPO DE REPARTO"}</span>
          <h1>{isKitchen ? "La cocina en marcha" : "Tus entregas"}</h1>
          <p>{isKitchen ? "Prepara los pedidos en orden y marca cada avance." : "Sigue cada pedido desde la recogida hasta la puerta."}</p>
        </div>
        <button className="button button-light" onClick={onRefresh}><Clock3 size={16} /> Actualizar</button>
      </div>
      <div className="staff-board-heading">
        <div><span className="eyebrow eyebrow-dark">PEDIDOS ACTIVOS</span><h2>{orders.length} {orders.length === 1 ? "pedido" : "pedidos"} en tu lista</h2></div>
        <span className="live-indicator"><i /> Se actualiza automáticamente</span>
      </div>
      {loading ? <div className="loading-panel">Cargando pedidos...</div> : orders.length ? (
        <div className="staff-order-grid">
          {orders.map((order) => {
            const next = nextStaffStatus(user.rol, order);
            return (
              <article className="staff-order-card" key={order.id}>
                <div className="staff-card-top">
                  <span className="order-number">PEDIDO #{order.id}</span>
                  <span className={`status-pill status-${order.estado}`}>{statusLabel(order.estado, order.tipo_pedido)}</span>
                </div>
                <div className="staff-order-meta">
                  <span>{order.tipo_pedido === "delivery" ? <Truck size={14} /> : <ShoppingBag size={14} />}{order.tipo_pedido === "delivery" ? "Delivery" : "Recoger en local"}</span>
                  <span><Clock3 size={14} />{new Date(order.creado_en).toLocaleTimeString("es-PA", { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
                <div className="staff-order-items">
                  {order.items.map((item, index) => <div key={`${item.plato_id ?? item.nombre_plato}-${index}`}><span><b>{item.cantidad}×</b> {item.nombre_plato}</span><small>{money.format(price(item.subtotal))}</small></div>)}
                </div>
                {user.rol === "repartidor" && <div className="courier-destination"><MapPin size={16} /><span><b>Dirección de entrega</b><small>{order.direccion_entrega}</small><small>{order.cliente_nombre} · {order.cliente_telefono}</small></span></div>}
                <div className="staff-card-footer">
                  <b>Total {money.format(price(order.total))}</b>
                  {next && <button className="button button-dark" disabled={workingOn === order.id} onClick={() => void advance(order, next)}>
                    {workingOn === order.id ? "Guardando..." : `Marcar: ${statusLabel(next, order.tipo_pedido)}`} <ArrowRight size={15} />
                  </button>}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state panel-empty staff-empty"><PackageCheck size={32} /><h3>{isKitchen ? "La cocina está al día" : "No tienes entregas pendientes"}</h3><p>Los pedidos nuevos aparecerán aquí automáticamente.</p></div>
      )}
    </section>
  );
}

function Profile({ user, onUpdated, onNotice }: { user: User; onUpdated: (user: User) => void; onNotice: (message: string) => void }) {
  const [telefono, setTelefono] = useState(user.telefono ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!phonePattern.test(telefono)) {
      setError("Usa exactamente el formato 6000-0000.");
      return;
    }
    setLoading(true);
    try {
      onUpdated(await updatePhone(telefono));
      onNotice("Tu teléfono quedó actualizado.");
    } catch (issue) {
      setError(errorText(issue));
    } finally {
      setLoading(false);
    }
  }
  return (
    <section className="content-page profile-page">
      <div className="page-title-row"><div><span className="eyebrow eyebrow-dark">TU CUENTA</span><h1>Mi perfil</h1><p>Mantén tus datos al día para que todo llegue bien.</p></div></div>
      <div className="profile-card"><div className="profile-avatar"><CircleUserRound size={35} /></div><div className="profile-main"><span className="eyebrow eyebrow-dark">DATOS DE LA CUENTA</span><h2>{user.nombre}</h2><p>{user.email}</p><span className="role-detail">{user.rol === "admin" ? <ShieldCheck size={15} /> : user.rol === "cocina" ? <ChefHat size={15} /> : user.rol === "repartidor" ? <Truck size={15} /> : <CircleUserRound size={15} />}{user.rol === "admin" ? "Administrador" : user.rol === "cocina" ? "Equipo de cocina" : user.rol === "repartidor" ? "Equipo de reparto" : "Cliente"}</span></div></div>
      <form className="profile-form" onSubmit={(event) => void submit(event)}><h3>Teléfono de contacto</h3><p>Lo usamos para asociar tus pedidos a tu cuenta.</p><label className="field-label">Teléfono <span className="field-hint">Formato requerido: 0000-0000</span><input value={telefono} onChange={(event) => setTelefono(event.target.value)} pattern="[0-9]{4}-[0-9]{4}" placeholder="6000-0000" required /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-dark" disabled={loading}>{loading ? "Guardando..." : "Guardar teléfono"} <Check size={16} /></button></form>
    </section>
  );
}

function AdminPanel({
  orders,
  loading,
  selected,
  dishes,
  onSelect,
  onCreate,
  onSave,
  onDelete,
  onBack,
  onRefresh,
}: {
  orders: Order[];
  loading: boolean;
  selected: Order | null;
  dishes: Dish[];
  onSelect: (id: number) => void;
  onCreate: () => void;
  onSave: (id: number, input: { cliente_nombre: string; cliente_telefono: string; tipo_pedido: OrderType; direccion_entrega: string | null; estado: OrderStatus; items: { plato_id: number; cantidad: number }[] }) => Promise<void>;
  onDelete: (id: number) => void;
  onBack: () => void;
  onRefresh: () => void;
}) {
  return (
    <section className="content-page admin-page">
      {selected ? <AdminOrderDetails order={selected} dishes={dishes} onBack={onBack} onSave={onSave} onDelete={onDelete} /> : <>
        <div className="page-title-row"><div><span className="eyebrow eyebrow-dark">PANEL DE CONTROL</span><h1>Gestión de pedidos</h1><p>Revisa y actualiza los pedidos del restaurante.</p></div><div className="admin-actions"><button className="button button-outline" onClick={onRefresh}><Clock3 size={16} /> Actualizar</button><button className="button button-dark" onClick={onCreate}><Plus size={17} /> Crear pedido</button></div></div>
        {loading ? <div className="loading-panel">Cargando pedidos...</div> : orders.length ? <div className="admin-order-list">{orders.map((order) => <button className="admin-order-row" key={order.id} onClick={() => onSelect(order.id)}><span className="order-number">#{order.id}</span><span className="admin-customer"><b>{order.cliente_nombre}</b><small>{order.items.length} {order.items.length === 1 ? "plato" : "platos"} · {order.tipo_pedido === "delivery" ? "Delivery" : "Recoger"}</small></span><span className={`status-pill status-${order.estado}`}>{statusLabel(order.estado, order.tipo_pedido)}</span><b className="order-total">{money.format(price(order.total))}</b><ArrowRight size={17} /></button>)}</div> : <div className="empty-state panel-empty"><PackageCheck size={30} /><h3>No hay pedidos todavía</h3><p>Cuando se registren pedidos, aparecerán aquí.</p></div>}
      </>}
    </section>
  );
}

function AdminOrderDetails({
  order,
  dishes,
  onBack,
  onSave,
  onDelete,
}: {
  order: Order;
  dishes: Dish[];
  onBack: () => void;
  onSave: (id: number, input: { cliente_nombre: string; cliente_telefono: string; tipo_pedido: OrderType; direccion_entrega: string | null; estado: OrderStatus; items: { plato_id: number; cantidad: number }[] }) => Promise<void>;
  onDelete: (id: number) => void;
}) {
  const [nombre, setNombre] = useState(order.cliente_nombre);
  const [telefono, setTelefono] = useState(order.cliente_telefono);
  const [type, setType] = useState<OrderType>(order.tipo_pedido);
  const [address, setAddress] = useState(order.direccion_entrega ?? "");
  const [status, setStatus] = useState<OrderStatus>(order.estado);
  const [items, setItems] = useState<Cart>(() => Object.fromEntries(order.items.filter((item) => item.plato_id !== null).map((item) => [item.plato_id!, item.cantidad])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!phonePattern.test(telefono)) {
      setError("El teléfono debe tener el formato 0000-0000.");
      return;
    }
    if (type === "delivery" && !address.trim()) {
      setError("La dirección es obligatoria para delivery.");
      return;
    }
    const input = {
      cliente_nombre: nombre.trim(),
      cliente_telefono: telefono,
      tipo_pedido: type,
      direccion_entrega: type === "delivery" ? address.trim() : null,
      estado: status,
      items: Object.entries(items).filter(([, quantity]) => quantity > 0).map(([id, cantidad]) => ({ plato_id: Number(id), cantidad })),
    };
    if (!input.items.length) {
      setError("El pedido debe incluir al menos un plato disponible.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave(order.id, input);
    } catch (issue) {
      setError(errorText(issue));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-detail">
      <button className="back-link" onClick={onBack}><ArrowLeft size={17} /> Volver a pedidos</button>
      <div className="page-title-row detail-title"><div><span className="eyebrow eyebrow-dark">PEDIDO #{order.id}</span><h1>Detalle y edición</h1><p>Los precios se vuelven a calcular al guardar.</p></div><button className="button button-danger" onClick={() => onDelete(order.id)}><Trash2 size={16} /> Eliminar</button></div>
      <form className="admin-edit-form" onSubmit={(event) => void submit(event)}>
        <div className="admin-fields-grid">
          <label className="field-label">Nombre del cliente<input value={nombre} onChange={(event) => setNombre(event.target.value)} maxLength={120} required /></label>
          <label className="field-label">Teléfono<input value={telefono} onChange={(event) => setTelefono(event.target.value)} pattern="[0-9]{4}-[0-9]{4}" required /></label>
          <label className="field-label">Tipo de pedido<select value={type} onChange={(event) => setType(event.target.value as OrderType)}><option value="delivery">Delivery</option><option value="pickup">Recoger</option></select></label>
          <label className="field-label">Estado<select value={status} onChange={(event) => setStatus(event.target.value as OrderStatus)}>{ORDER_STATUSES.map((item) => <option value={item} key={item}>{statusLabel(item, type)}</option>)}</select></label>
        </div>
        {type === "delivery" && <label className="field-label">Dirección de entrega<input value={address} onChange={(event) => setAddress(event.target.value)} maxLength={255} required /></label>}
        <div className="admin-items-edit"><div className="admin-items-heading"><div><h3>Platos del pedido</h3><p>Al editar la lista, se reemplazan los platos actuales.</p></div><b>Total actual: {money.format(price(order.total))}</b></div>
          {dishes.map((dish) => <div className="edit-item-row" key={dish.id}><span className="edit-item-emoji">{dishEmoji(dish)}</span><span className="edit-item-name"><b>{dish.nombre}</b><small>{money.format(price(dish.precio))}</small></span><div className="quantity-control"><button type="button" onClick={() => setItems((current) => ({ ...current, [dish.id]: Math.max(0, (current[dish.id] ?? 0) - 1) }))} aria-label={`Quitar ${dish.nombre}`}><Minus size={13} /></button><span>{items[dish.id] ?? 0}</span><button type="button" onClick={() => {
            if (!items[dish.id] && Object.values(items).filter((quantity) => quantity > 0).length >= MAX_ORDER_ITEMS) {
              setError(`Puedes incluir hasta ${MAX_ORDER_ITEMS} platos distintos por pedido.`);
              return;
            }
            setItems((current) => ({ ...current, [dish.id]: Math.min(100, (current[dish.id] ?? 0) + 1) }));
            setError("");
          }} aria-label={`Agregar ${dish.nombre}`}><Plus size={13} /></button></div></div>)}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-dark" disabled={saving}>{saving ? "Guardando cambios..." : "Guardar cambios"} <Check size={16} /></button>
      </form>
      <div className="admin-original-items"><span className="eyebrow eyebrow-dark">DETALLE RECIBIDO DE LA API</span>{order.items.map((item, index) => <div key={`${item.nombre_plato}-${index}`}><span>{item.cantidad} × {item.nombre_plato}</span><b>{money.format(price(item.subtotal))}</b></div>)}</div>
    </div>
  );
}

function AdminOrderDialog({
  dishes,
  onClose,
  onCreate,
}: {
  dishes: Dish[];
  onClose: () => void;
  onCreate: (input: AdminOrderCreateInput) => Promise<void>;
}) {
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [usuarioId, setUsuarioId] = useState("");
  const [type, setType] = useState<OrderType>("pickup");
  const [address, setAddress] = useState("");
  const [items, setItems] = useState<Cart>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!phonePattern.test(telefono)) {
      setError("El teléfono debe tener el formato 0000-0000.");
      return;
    }
    const selected = Object.entries(items).filter(([, quantity]) => quantity > 0).map(([id, cantidad]) => ({ plato_id: Number(id), cantidad }));
    if (!selected.length) {
      setError("Agrega al menos un plato.");
      return;
    }
    const parsedUserId = usuarioId.trim() ? Number(usuarioId) : undefined;
    if (parsedUserId !== undefined && (!Number.isSafeInteger(parsedUserId) || parsedUserId <= 0)) {
      setError("El ID de usuario debe ser un entero positivo.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await onCreate({
        cliente_nombre: nombre.trim(),
        cliente_telefono: telefono,
        tipo_pedido: type,
        ...(type === "delivery" ? { direccion_entrega: address.trim() } : {}),
        ...(parsedUserId !== undefined ? { usuario_id: parsedUserId } : {}),
        items: selected,
      });
    } catch (issue) {
      setError(errorText(issue));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="admin-create-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-create-title">
        <div className="drawer-heading"><div><span className="eyebrow eyebrow-dark">ADMINISTRACIÓN</span><h2 id="admin-create-title">Crear pedido</h2></div><button className="icon-button" onClick={onClose} aria-label="Cerrar"><X /></button></div>
        <form onSubmit={(event) => void submit(event)} className="admin-create-form">
          <div className="admin-fields-grid">
            <label className="field-label">Nombre del cliente<input value={nombre} onChange={(event) => setNombre(event.target.value)} maxLength={120} required /></label>
            <label className="field-label">Teléfono<input value={telefono} onChange={(event) => setTelefono(event.target.value)} pattern="[0-9]{4}-[0-9]{4}" placeholder="6000-0000" required /></label>
            <label className="field-label">ID de usuario <span className="field-hint">Opcional</span><input type="number" min="1" value={usuarioId} onChange={(event) => setUsuarioId(event.target.value)} placeholder="Dejar vacío si es invitado" /></label>
            <label className="field-label">Tipo de pedido<select value={type} onChange={(event) => setType(event.target.value as OrderType)}><option value="pickup">Recoger</option><option value="delivery">Delivery</option></select></label>
          </div>
          {type === "delivery" && <label className="field-label">Dirección de entrega<input value={address} onChange={(event) => setAddress(event.target.value)} maxLength={255} required /></label>}
          <div className="admin-items-edit create-items"><div className="admin-items-heading"><div><h3>Elige los platos</h3><p>El servidor calculará los precios.</p></div></div>{dishes.map((dish) => <div className="edit-item-row" key={dish.id}><span className="edit-item-emoji">{dishEmoji(dish)}</span><span className="edit-item-name"><b>{dish.nombre}</b><small>{money.format(price(dish.precio))}</small></span><div className="quantity-control"><button type="button" onClick={() => setItems((current) => ({ ...current, [dish.id]: Math.max(0, (current[dish.id] ?? 0) - 1) }))} aria-label={`Quitar ${dish.nombre}`}><Minus size={13} /></button><span>{items[dish.id] ?? 0}</span><button type="button" onClick={() => {
            if (!items[dish.id] && Object.values(items).filter((quantity) => quantity > 0).length >= MAX_ORDER_ITEMS) {
              setError(`Puedes incluir hasta ${MAX_ORDER_ITEMS} platos distintos por pedido.`);
              return;
            }
            setItems((current) => ({ ...current, [dish.id]: Math.min(100, (current[dish.id] ?? 0) + 1) }));
            setError("");
          }} aria-label={`Agregar ${dish.nombre}`}><Plus size={13} /></button></div></div>)}</div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark auth-submit" disabled={loading}>{loading ? "Creando pedido..." : "Crear pedido"} <ArrowRight size={17} /></button>
        </form>
      </section>
    </div>
  );
}

export default App;
