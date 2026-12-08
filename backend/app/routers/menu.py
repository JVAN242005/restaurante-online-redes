import json
import logging
import os

from fastapi import APIRouter, HTTPException, status
from mysql.connector import Error
import redis

from app.database import connect_to_database
from app.schemas import PlatoResponse

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/platos", tags=["Menú"])
menu_cache = redis.Redis(
    host=os.getenv("REDIS_HOST", "redis"),
    port=int(os.getenv("REDIS_PORT", "6379")),
    decode_responses=True,
    socket_connect_timeout=1,
    socket_timeout=1,
)
MENU_CACHE_KEY = "restaurante:menu:v1"
MENU_CACHE_TTL_SECONDS = 60


@router.get("", response_model=list[PlatoResponse])
def list_platos():
    try:
        cached_menu = menu_cache.get(MENU_CACHE_KEY)
        if cached_menu is not None:
            return json.loads(cached_menu)
    except (redis.RedisError, json.JSONDecodeError):
        logger.warning(
            "No se pudo leer el menú desde Redis; se consultará MySQL.",
            exc_info=True,
        )

    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            """
            SELECT p.id, p.nombre, p.descripcion, p.precio,
                   c.nombre AS categoria
            FROM platos AS p
            JOIN categorias AS c ON c.id = p.categoria_id
            WHERE p.disponible = TRUE AND c.activa = TRUE
            ORDER BY c.nombre, p.nombre
            """
        )
        menu = cursor.fetchall()
    except Error as exc:
        logger.exception("No se pudo consultar el menú")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo consultar el menú.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()

    try:
        menu_cache.setex(
            MENU_CACHE_KEY,
            MENU_CACHE_TTL_SECONDS,
            json.dumps(menu, default=str),
        )
    except redis.RedisError:
        logger.warning("No se pudo guardar el menú en Redis.", exc_info=True)
    return menu
