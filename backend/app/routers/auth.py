import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from mysql.connector import Error, errorcode

from app.database import connect_to_database
from app.schemas import TokenResponse, UserPhoneUpdate, UserRegister, UserResponse
from app.security import create_access_token, get_current_user, password_hash

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/auth", tags=["Autenticación"])


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_user(user: UserRegister):
    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.execute(
            """
            INSERT INTO usuarios (nombre, email, telefono, password_hash, rol)
            VALUES (%s, %s, %s, %s, 'user')
            """,
            (
                user.nombre.strip(),
                user.email.lower(),
                user.telefono,
                password_hash.hash(user.password),
            ),
        )
        connection.commit()
        return {
            "id": cursor.lastrowid,
            "nombre": user.nombre.strip(),
            "email": user.email.lower(),
            "telefono": user.telefono,
            "rol": "user",
        }
    except Error as exc:
        connection.rollback()
        if exc.errno == errorcode.ER_DUP_ENTRY:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Ya existe una cuenta con ese correo.",
            ) from exc
        logger.exception("No se pudo registrar la cuenta")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo registrar la cuenta.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


@router.post("/token", response_model=TokenResponse)
def login(form: Annotated[OAuth2PasswordRequestForm, Depends()]):
    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            "SELECT id, password_hash FROM usuarios WHERE email = %s",
            (form.username.strip().lower(),),
        )
        user = cursor.fetchone()
        if user is None or not password_hash.verify(form.password, user["password_hash"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Correo o contraseña incorrectos.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return {"access_token": create_access_token(user["id"])}
    except Error as exc:
        logger.exception("No se pudo iniciar sesión")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo iniciar sesión.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


@router.get("/me", response_model=UserResponse)
def read_current_user(
    current_user: Annotated[dict, Depends(get_current_user)],
):
    return current_user


@router.patch("/me", response_model=UserResponse)
def update_current_user_phone(
    update: UserPhoneUpdate,
    current_user: Annotated[dict, Depends(get_current_user)],
):
    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.execute(
            "UPDATE usuarios SET telefono = %s WHERE id = %s",
            (update.telefono, current_user["id"]),
        )
        connection.commit()
        return {**current_user, "telefono": update.telefono}
    except Error as exc:
        connection.rollback()
        logger.exception("No se pudo actualizar el teléfono de la cuenta")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo actualizar el teléfono.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()
