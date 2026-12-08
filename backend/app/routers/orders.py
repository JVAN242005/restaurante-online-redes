import logging
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from mysql.connector import Error

from app.database import connect_to_database
from app.schemas import (
    AdminPedidoCreate,
    PedidoEstadoUpdate,
    PedidoResponse,
    PedidoUpdate,
    UserPedidoCreate,
)
from app.security import get_current_user, require_admin, require_order_staff
from app.services.orders import (
    fetch_orders,
    get_available_dishes,
    insert_order,
    record_order_status,
    validate_delivery,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["Pedidos"])


@router.post(
    "/pedidos",
    response_model=PedidoResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_user_order(
    pedido: UserPedidoCreate,
    current_user: Annotated[dict, Depends(get_current_user)],
):
    if not current_user["telefono"]:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Actualiza el teléfono de tu cuenta antes de crear un pedido.",
        )

    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        order = insert_order(
            cursor,
            usuario_id=current_user["id"],
            cliente_nombre=current_user["nombre"],
            cliente_telefono=current_user["telefono"],
            tipo_pedido=pedido.tipo_pedido,
            direccion_entrega=pedido.direccion_entrega,
            items=pedido.items,
            actor=current_user,
        )
        connection.commit()
        return order
    except HTTPException:
        connection.rollback()
        raise
    except Error as exc:
        connection.rollback()
        logger.exception("No se pudo guardar el pedido")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo guardar el pedido en la base de datos.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


@router.get("/pedidos/mis-pedidos", response_model=list[PedidoResponse])
def list_my_orders(current_user: Annotated[dict, Depends(get_current_user)]):
    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        return fetch_orders(cursor, "p.usuario_id = %s", (current_user["id"],))
    except Error as exc:
        logger.exception("No se pudieron consultar los pedidos del usuario")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudieron consultar tus pedidos.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


@router.post(
    "/admin/pedidos",
    response_model=PedidoResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_admin_order(
    pedido: AdminPedidoCreate,
    admin: Annotated[dict, Depends(require_admin)],
):
    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        if pedido.usuario_id is not None:
            cursor.execute("SELECT id FROM usuarios WHERE id = %s", (pedido.usuario_id,))
            if cursor.fetchone() is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="No existe ese usuario.",
                )
        order = insert_order(
            cursor,
            usuario_id=pedido.usuario_id,
            cliente_nombre=pedido.cliente_nombre,
            cliente_telefono=pedido.cliente_telefono,
            tipo_pedido=pedido.tipo_pedido,
            direccion_entrega=pedido.direccion_entrega,
            items=pedido.items,
            actor=admin,
        )
        connection.commit()
        return order
    except HTTPException:
        connection.rollback()
        raise
    except Error as exc:
        connection.rollback()
        logger.exception("El administrador no pudo crear el pedido")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo guardar el pedido.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


@router.get("/admin/pedidos", response_model=list[PedidoResponse])
def list_all_orders(admin: Annotated[dict, Depends(require_admin)]):
    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        return fetch_orders(cursor, "1 = 1")
    except Error as exc:
        logger.exception("No se pudieron consultar los pedidos")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudieron consultar los pedidos.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


@router.get("/staff/pedidos", response_model=list[PedidoResponse])
def list_staff_orders(
    staff: Annotated[dict, Depends(require_order_staff)],
):
    if staff["rol"] == "cocina":
        where_clause = """
            p.estado IN ('pendiente', 'en_cocina')
            OR (p.tipo_pedido = 'pickup' AND p.estado = 'listo')
        """
        params = ()
    else:
        where_clause = """
            p.tipo_pedido = 'delivery'
            AND (
                (p.estado = 'listo' AND p.repartidor_id IS NULL)
                OR (
                    p.repartidor_id = %s
                    AND p.estado IN (
                        'llegando_a_recoger', 'pedido_recogido',
                        'en_camino', 'en_destino'
                    )
                )
            )
        """
        params = (staff["id"],)

    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        return fetch_orders(cursor, where_clause, params)
    except Error as exc:
        logger.exception("No se pudieron consultar los pedidos operativos")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudieron consultar los pedidos.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


@router.patch(
    "/staff/pedidos/{pedido_id}/estado",
    response_model=PedidoResponse,
)
def update_staff_order_status(
    pedido_id: int,
    update: PedidoEstadoUpdate,
    staff: Annotated[dict, Depends(require_order_staff)],
):
    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            """
            SELECT id, tipo_pedido, estado, repartidor_id
            FROM pedidos
            WHERE id = %s
            FOR UPDATE
            """,
            (pedido_id,),
        )
        order = cursor.fetchone()
        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No existe ese pedido.",
            )

        next_state = update.estado
        if staff["rol"] == "cocina":
            allowed = (
                (order["estado"] == "pendiente" and next_state == "en_cocina")
                or (order["estado"] == "en_cocina" and next_state == "listo")
                or (
                    order["tipo_pedido"] == "pickup"
                    and order["estado"] == "listo"
                    and next_state == "entregado"
                )
            )
        else:
            allowed_transitions = {
                "listo": "llegando_a_recoger",
                "llegando_a_recoger": "pedido_recogido",
                "pedido_recogido": "en_camino",
                "en_camino": "en_destino",
                "en_destino": "entregado",
            }
            allowed = (
                order["tipo_pedido"] == "delivery"
                and allowed_transitions.get(order["estado"]) == next_state
                and (
                    order["repartidor_id"] is None
                    or order["repartidor_id"] == staff["id"]
                )
            )
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="El cambio de estado no está permitido para este pedido.",
            )

        if staff["rol"] == "repartidor" and order["repartidor_id"] is None:
            cursor.execute(
                """
                UPDATE pedidos
                SET estado = %s, repartidor_id = %s
                WHERE id = %s
                """,
                (next_state, staff["id"], pedido_id),
            )
        else:
            cursor.execute(
                "UPDATE pedidos SET estado = %s WHERE id = %s",
                (next_state, pedido_id),
            )
        record_order_status(cursor, pedido_id, next_state, staff)
        connection.commit()
        return fetch_orders(cursor, "p.id = %s", (pedido_id,))[0]
    except HTTPException:
        connection.rollback()
        raise
    except Error as exc:
        connection.rollback()
        logger.exception("No se pudo actualizar el estado operativo")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo actualizar el estado del pedido.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


@router.get("/admin/pedidos/{pedido_id}", response_model=PedidoResponse)
def get_admin_order(
    pedido_id: int,
    admin: Annotated[dict, Depends(require_admin)],
):
    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        orders = fetch_orders(cursor, "p.id = %s", (pedido_id,))
        if not orders:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No existe ese pedido.",
            )
        return orders[0]
    except Error as exc:
        logger.exception("No se pudo consultar el pedido")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo consultar el pedido.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


@router.patch("/admin/pedidos/{pedido_id}", response_model=PedidoResponse)
def update_order(
    pedido_id: int,
    update: PedidoUpdate,
    admin: Annotated[dict, Depends(require_admin)],
):
    changes = update.model_dump(exclude_unset=True, exclude={"items"})
    items = update.items
    if not changes and items is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Indica al menos un campo para actualizar.",
        )
    if any(
        field in changes and changes[field] is None
        for field in ("cliente_nombre", "cliente_telefono", "tipo_pedido", "estado")
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Los campos de texto y estado no pueden ser nulos.",
        )

    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.execute("SELECT * FROM pedidos WHERE id = %s FOR UPDATE", (pedido_id,))
        existing = cursor.fetchone()
        if existing is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No existe ese pedido.",
            )

        tipo_pedido = changes.get("tipo_pedido", existing["tipo_pedido"])
        direccion = changes.get("direccion_entrega", existing["direccion_entrega"])
        validate_delivery(tipo_pedido, direccion)

        field_columns = {
            "cliente_nombre": "cliente_nombre",
            "cliente_telefono": "cliente_telefono",
            "tipo_pedido": "tipo_pedido",
            "direccion_entrega": "direccion_entrega",
            "estado": "estado",
        }
        field_updates = {
            field_columns[field]: value
            for field, value in changes.items()
            if field in field_columns
        }
        field_updates["direccion_entrega"] = (
            (direccion or "").strip() if tipo_pedido == "delivery" else None
        )
        if items is not None:
            dishes = get_available_dishes(cursor, items)
            lines = []
            total = Decimal("0.00")
            for item in items:
                dish = dishes[item.plato_id]
                subtotal = dish["precio"] * item.cantidad
                total += subtotal
                lines.append(
                    (
                        pedido_id,
                        item.plato_id,
                        dish["nombre"],
                        dish["precio"],
                        item.cantidad,
                    )
                )
            cursor.execute(
                "DELETE FROM detalle_pedido WHERE pedido_id = %s",
                (pedido_id,),
            )
            cursor.executemany(
                """
                INSERT INTO detalle_pedido (
                    pedido_id, plato_id, nombre_plato, precio_unitario, cantidad
                )
                VALUES (%s, %s, %s, %s, %s)
                """,
                lines,
            )
            field_updates["total"] = total

        assignments = ", ".join(f"{field} = %s" for field in field_updates)
        cursor.execute(
            f"UPDATE pedidos SET {assignments} WHERE id = %s",
            (*field_updates.values(), pedido_id),
        )
        if "estado" in changes and changes["estado"] != existing["estado"]:
            record_order_status(cursor, pedido_id, changes["estado"], admin)
        connection.commit()
        return fetch_orders(cursor, "p.id = %s", (pedido_id,))[0]
    except HTTPException:
        connection.rollback()
        raise
    except Error as exc:
        connection.rollback()
        logger.exception("No se pudo actualizar el pedido")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo actualizar el pedido.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


@router.delete(
    "/admin/pedidos/{pedido_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_order(
    pedido_id: int,
    admin: Annotated[dict, Depends(require_admin)],
):
    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.execute("DELETE FROM pedidos WHERE id = %s", (pedido_id,))
        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No existe ese pedido.",
            )
        connection.commit()
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    except HTTPException:
        connection.rollback()
        raise
    except Error as exc:
        connection.rollback()
        logger.exception("No se pudo eliminar el pedido")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo eliminar el pedido.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()
