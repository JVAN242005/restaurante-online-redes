import logging
import os

import mysql.connector
from fastapi import HTTPException, status
from mysql.connector import Error

logger = logging.getLogger(__name__)


def _read_database_password() -> str:
    secret_path = os.getenv("DB_PASSWORD_FILE")
    if not secret_path:
        raise RuntimeError("DB_PASSWORD_FILE debe apuntar al secreto de MySQL.")

    try:
        with open(secret_path, encoding="utf-8") as secret_file:
            password = secret_file.read().strip()
    except OSError as exc:
        logger.exception("No se pudo leer el secreto de MySQL")
        raise RuntimeError("No se pudo leer el secreto de MySQL.") from exc

    if not password:
        raise RuntimeError("El secreto de MySQL está vacío.")
    return password


def connect_to_database():
    try:
        return mysql.connector.connect(
            host=os.getenv("DB_HOST", "mysql"),
            port=int(os.getenv("DB_PORT", "3306")),
            database=os.getenv("DB_NAME", "restaurante"),
            user=os.getenv("DB_USER", "restaurante_app"),
            password=_read_database_password(),
        )
    except Error as exc:
        logger.exception("No se pudo conectar con MySQL")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La base de datos no está disponible.",
        ) from exc
