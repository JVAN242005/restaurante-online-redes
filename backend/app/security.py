import logging
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from mysql.connector import Error
from pwdlib import PasswordHash

from app.database import connect_to_database

logger = logging.getLogger(__name__)

password_hash = PasswordHash.recommended()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/token")


def _load_jwt_secret() -> str:
    secret_path = os.getenv("JWT_SECRET_FILE")
    if secret_path:
        try:
            secret = Path(secret_path).read_text(encoding="utf-8").strip()
        except OSError as exc:
            raise RuntimeError("No se pudo leer el secreto JWT.") from exc
    else:
        secret = os.getenv("JWT_SECRET", "")

    if not secret:
        raise RuntimeError("Configura JWT_SECRET_FILE o JWT_SECRET.")
    return secret


jwt_secret = _load_jwt_secret()
jwt_algorithm = "HS256"


def create_access_token(user_id: int) -> str:
    return jwt.encode(
        {
            "sub": str(user_id),
            "exp": datetime.now(timezone.utc) + timedelta(minutes=30),
        },
        jwt_secret,
        algorithm=jwt_algorithm,
    )


def get_current_user(token: Annotated[str, Depends(oauth2_scheme)]):
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Credenciales inválidas o sesión vencida.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, jwt_secret, algorithms=[jwt_algorithm])
        user_id = int(payload["sub"])
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        raise unauthorized

    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            "SELECT id, nombre, email, telefono, rol FROM usuarios WHERE id = %s",
            (user_id,),
        )
        user = cursor.fetchone()
        if user is None:
            raise unauthorized
        return user
    except Error as exc:
        logger.exception("No se pudo validar la sesión")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo validar la sesión.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


def require_admin(current_user: Annotated[dict, Depends(get_current_user)]):
    if current_user["rol"] != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Esta operación requiere permisos de administrador.",
        )
    return current_user


def require_order_staff(current_user: Annotated[dict, Depends(get_current_user)]):
    if current_user["rol"] not in {"cocina", "repartidor"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Esta operación requiere un perfil de cocina o reparto.",
        )
    return current_user
