import logging

from fastapi import APIRouter, HTTPException, status
from mysql.connector import Error

from app.database import connect_to_database

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Estado"])


@router.get("/health")
def health_check():
    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.execute("SELECT 1")
        cursor.fetchone()
        return {"status": "ok", "database": "connected"}
    except Error as exc:
        logger.exception("Falló la comprobación de MySQL")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La base de datos no está disponible.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()
