from decimal import Decimal

from fastapi import HTTPException, status

from app.schemas import PedidoItemCreate


def validate_delivery(tipo_pedido: str, direccion_entrega: str | None):
    if tipo_pedido == "delivery" and not (direccion_entrega or "").strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="La dirección es obligatoria para pedidos delivery.",
        )


def get_order_lines(cursor, order_ids: list[int]):
    if not order_ids:
        return {}
    placeholders = ", ".join(["%s"] * len(order_ids))
    cursor.execute(
        f"""
        SELECT pedido_id, plato_id, nombre_plato, precio_unitario, cantidad, subtotal
        FROM detalle_pedido
        WHERE pedido_id IN ({placeholders})
        ORDER BY id
        """,
        tuple(order_ids),
    )
    lines_by_order = {order_id: [] for order_id in order_ids}
    for line in cursor.fetchall():
        lines_by_order[line["pedido_id"]].append(
            {
                "plato_id": line["plato_id"],
                "nombre_plato": line["nombre_plato"],
                "precio_unitario": line["precio_unitario"],
                "cantidad": line["cantidad"],
                "subtotal": line["subtotal"],
            }
        )
    return lines_by_order


def fetch_orders(cursor, where_clause: str, params: tuple = ()):
    cursor.execute(
        f"""
        SELECT p.id, p.usuario_id, p.repartidor_id, p.cliente_nombre,
               p.cliente_telefono, p.tipo_pedido, p.direccion_entrega,
               p.total, p.estado, p.creado_en
        FROM pedidos AS p
        WHERE {where_clause}
        ORDER BY p.id DESC
        """,
        params,
    )
    orders = cursor.fetchall()
    order_ids = [order["id"] for order in orders]
    lines_by_order = get_order_lines(cursor, order_ids)
    history_by_order = {order_id: [] for order_id in order_ids}
    if order_ids:
        placeholders = ", ".join(["%s"] * len(order_ids))
        cursor.execute(
            f"""
            SELECT pedido_id, estado, cambiado_en, actor_nombre, actor_rol
            FROM pedido_estado_historial
            WHERE pedido_id IN ({placeholders})
            ORDER BY id
            """,
            tuple(order_ids),
        )
        for event in cursor.fetchall():
            history_by_order[event["pedido_id"]].append(
                {
                    "estado": event["estado"],
                    "cambiado_en": event["cambiado_en"],
                    "actor_nombre": event["actor_nombre"],
                    "actor_rol": event["actor_rol"],
                }
            )
    return [
        {
            **order,
            "items": lines_by_order[order["id"]],
            "historial": history_by_order[order["id"]],
        }
        for order in orders
    ]


def record_order_status(cursor, order_id: int, state: str, actor: dict | None):
    cursor.execute(
        """
        INSERT INTO pedido_estado_historial (
            pedido_id, estado, actor_id, actor_nombre, actor_rol
        )
        VALUES (%s, %s, %s, %s, %s)
        """,
        (
            order_id,
            state,
            actor["id"] if actor else None,
            actor["nombre"] if actor else None,
            actor["rol"] if actor else None,
        ),
    )


def get_available_dishes(cursor, items: list[PedidoItemCreate]):
    dish_ids = [item.plato_id for item in items]
    placeholders = ", ".join(["%s"] * len(dish_ids))
    cursor.execute(
        f"""
        SELECT p.id, p.nombre, p.precio
        FROM platos AS p
        JOIN categorias AS c ON c.id = p.categoria_id
        WHERE p.disponible = TRUE AND c.activa = TRUE
          AND p.id IN ({placeholders})
        """,
        tuple(dish_ids),
    )
    dishes = {row["id"]: row for row in cursor.fetchall()}
    missing_ids = sorted(set(dish_ids) - dishes.keys())
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Platos inexistentes o no disponibles: {missing_ids}",
        )
    return dishes


def insert_order(
    cursor,
    *,
    usuario_id: int | None,
    cliente_nombre: str,
    cliente_telefono: str,
    tipo_pedido: str,
    direccion_entrega: str | None,
    items: list[PedidoItemCreate],
    actor: dict | None = None,
):
    validate_delivery(tipo_pedido, direccion_entrega)
    dishes = get_available_dishes(cursor, items)
    order_lines = []
    total = Decimal("0.00")
    for item in items:
        dish = dishes[item.plato_id]
        price = dish["precio"]
        subtotal = price * item.cantidad
        total += subtotal
        order_lines.append(
            {
                "plato_id": item.plato_id,
                "nombre_plato": dish["nombre"],
                "precio_unitario": price,
                "cantidad": item.cantidad,
                "subtotal": subtotal,
            }
        )

    cursor.execute(
        """
        INSERT INTO pedidos (
            usuario_id, cliente_nombre, cliente_telefono, tipo_pedido,
            direccion_entrega, total
        )
        VALUES (%s, %s, %s, %s, %s, %s)
        """,
        (
            usuario_id,
            cliente_nombre,
            cliente_telefono,
            tipo_pedido,
            (direccion_entrega or "").strip() if tipo_pedido == "delivery" else None,
            total,
        ),
    )
    order_id = cursor.lastrowid
    cursor.executemany(
        """
        INSERT INTO detalle_pedido (
            pedido_id, plato_id, nombre_plato, precio_unitario, cantidad
        )
        VALUES (%s, %s, %s, %s, %s)
        """,
        [
            (
                order_id,
                line["plato_id"],
                line["nombre_plato"],
                line["precio_unitario"],
                line["cantidad"],
            )
            for line in order_lines
        ],
    )
    record_order_status(cursor, order_id, "pendiente", actor)
    return fetch_orders(cursor, "p.id = %s", (order_id,))[0]
