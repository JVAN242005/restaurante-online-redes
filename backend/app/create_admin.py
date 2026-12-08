from getpass import getpass

from mysql.connector import Error, errorcode
from pydantic import ValidationError

from app.database import connect_to_database
from app.schemas import UserPhoneUpdate
from app.security import password_hash


def main():
    email = input("Correo del administrador: ").strip().lower()
    nombre = input("Nombre del administrador: ").strip()
    telefono = input("Teléfono del administrador: ").strip()
    password = getpass("Contraseña (mínimo 12 caracteres): ")
    confirmation = getpass("Confirma la contraseña: ")

    if not email or not nombre:
        raise SystemExit("El correo y el nombre son obligatorios.")
    try:
        UserPhoneUpdate(telefono=telefono)
    except ValidationError as exc:
        raise SystemExit(
            "El teléfono debe seguir el formato 0000-0000, por ejemplo 6123-4567."
        ) from exc
    if len(password) < 12:
        raise SystemExit("La contraseña debe tener al menos 12 caracteres.")
    if password != confirmation:
        raise SystemExit("Las contraseñas no coinciden.")

    connection = connect_to_database()
    cursor = None
    try:
        cursor = connection.cursor()
        cursor.execute(
            """
            INSERT INTO usuarios (nombre, email, telefono, password_hash, rol)
            VALUES (%s, %s, %s, %s, 'admin')
            """,
            (nombre, email, telefono, password_hash.hash(password)),
        )
        connection.commit()
        print(f"Administrador creado para {email}.")
    except Error as exc:
        connection.rollback()
        if exc.errno == errorcode.ER_DUP_ENTRY:
            raise SystemExit("Ya existe una cuenta con ese correo.") from exc
        raise
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


if __name__ == "__main__":
    main()
