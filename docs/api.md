# API del restaurante

## Resumen

La API está implementada con FastAPI y se ejecuta en dos réplicas del servicio
`backend`. Se conecta a MySQL por la red privada de Docker. En el entorno
local, Swagger está disponible a través del balanceador en
`http://127.0.0.1:8080/docs`.

El futuro frontend puede llamar a la API usando rutas relativas como
`/api/platos` y `/api/auth/token`. El balanceador reenvía esas rutas a las
réplicas del backend; así frontend y API comparten origen y no se necesita
habilitar CORS para el desarrollo local. Redis guarda temporalmente la
respuesta del menú y la API vuelve a MySQL si Redis no está disponible.

La aplicación calcula los precios y totales en el servidor a partir de los platos disponibles en MySQL. Un pedido puede incluir varios platos. Las contraseñas de las cuentas se guardan como hashes Argon2; el rol de administrador se verifica desde la base de datos en cada solicitud protegida.

## Cuentas y permisos

| Acción | Cliente autenticado (`user`) | Administrador (`admin`) |
|---|---:|---:|
| Consultar el menú | Sí | Sí |
| Registrarse e iniciar sesión | Sí | Inicia sesión |
| Crear un pedido propio | Sí | Sí |
| Consultar sus pedidos | Sí | Sí |
| Ver todos los pedidos | No | Sí |
| Crear un pedido para un cliente | No | Sí |
| Editar o eliminar pedidos | No | Sí |

El endpoint público de registro siempre crea cuentas `user`; no acepta crear administradores. Para pruebas locales se cargan dos cuentas demo desde [`db/003_demo_accounts.sql`](../db/003_demo_accounts.sql):

| Rol | Correo | Contraseña |
|---|---|---|
| Admin | `admin@restaurante.local` | `admin123!` |
| Cliente | `cliente@restaurante.local` | `Cliente1234!` |

Estas credenciales son únicamente para la demostración local del curso.

Todos los teléfonos deben usar exactamente el formato `0000-0000`, por ejemplo `6123-4567`. La API rechaza números sin guion, con espacios u otros formatos.

## Endpoints

| Método | Ruta | Acceso | Propósito |
|---|---|---|---|
| `GET` | `/health` | Público | Verifica conectividad con MySQL |
| `GET` | `/api/platos` | Público | Devuelve platos disponibles |
| `POST` | `/api/auth/register` | Público | Crea una cuenta cliente |
| `POST` | `/api/auth/token` | Público | Inicia sesión y entrega un token Bearer |
| `GET` | `/api/auth/me` | Autenticado | Devuelve la cuenta actual, incluido su teléfono |
| `PATCH` | `/api/auth/me` | Autenticado | Actualiza el teléfono de la cuenta |
| `POST` | `/api/pedidos` | Cliente autenticado | Crea un pedido asociado a su cuenta |
| `GET` | `/api/pedidos/mis-pedidos` | Autenticado | Lista solo los pedidos de esa cuenta |
| `GET` | `/api/admin/pedidos` | Admin | Lista todos los pedidos |
| `POST` | `/api/admin/pedidos` | Admin | Crea un pedido para un cliente |
| `GET` | `/api/admin/pedidos/{pedido_id}` | Admin | Consulta un pedido |
| `PATCH` | `/api/admin/pedidos/{pedido_id}` | Admin | Actualiza datos, estado o platos del pedido |
| `DELETE` | `/api/admin/pedidos/{pedido_id}` | Admin | Elimina un pedido y sus detalles |

## Flujo de pruebas manuales en Swagger

1. Levanta los contenedores con `docker compose -f compose\docker-compose.yml up -d --build --scale frontend=2 --scale backend=2`.
2. Abre `http://127.0.0.1:8080/docs`.
3. Prueba `GET /api/platos` y anota los `id` de los productos.
4. Para registrar una cuenta, usa `POST /api/auth/register`:

   ```json
   {
     "nombre": "Nombre de prueba",
     "email": "persona@example.test",
     "telefono": "6000-0000",
     "password": "una-clave-de-al-menos-12"
   }
   ```

5. Pulsa **Authorize**. Para cliente, usa el correo y la contraseña de esa cuenta; para admin, usa las credenciales demo de arriba.
6. Envía `POST /api/pedidos` con varios elementos. No envíes el teléfono, precios ni total: el nombre y teléfono salen de la cuenta, y el backend calcula el total.

   ```json
   {
     "tipo_pedido": "delivery",
     "direccion_entrega": "Dirección de prueba",
     "items": [
       { "plato_id": 1, "cantidad": 1 },
       { "plato_id": 4, "cantidad": 1 },
       { "plato_id": 3, "cantidad": 1 }
     ]
   }
   ```

   El nombre y el teléfono del cliente se toman de su cuenta. Si una cuenta antigua no tiene teléfono, el usuario puede completarlo con `PATCH /api/auth/me` antes de pedir. Los pedidos creados desde las rutas administrativas sí reciben el teléfono del cliente en el cuerpo de la petición.

7. Con el cliente, prueba `GET /api/pedidos/mis-pedidos`; intenta `GET /api/admin/pedidos` y confirma que responde `403`.
8. Autorízate como admin y prueba listar, consultar, cambiar el estado, reemplazar los platos y eliminar el pedido.

Para un pedido `pickup`, se puede omitir `direccion_entrega`. Para `delivery`, debe contener una dirección no vacía.

## Pruebas automatizadas

Las pruebas de integración usan el MySQL y el backend del stack actual:

```powershell
docker compose -f compose\docker-compose.yml exec --index 1 backend python -m unittest discover -s tests -v
```

Crean cuentas y pedidos temporales con nombres aleatorios. Al terminar, borran solo esos datos temporales; no limpian la base ni eliminan los pedidos existentes.

## Estructura del código

- `backend/app/main.py`: crea FastAPI y registra los routers.
- `backend/app/routers/`: endpoints separados de autenticación, estado, menú y pedidos.
- `backend/app/schemas.py`: modelos y validaciones de las peticiones y respuestas.
- `backend/app/security.py`: hash de contraseñas, tokens Bearer y autorización de administradores.
- `backend/app/database.py`: conexión a MySQL.
- `backend/app/services/orders.py`: cálculo, validación y persistencia de pedidos.
- `backend/app/create_admin.py`: utilidad local para crear administradores adicionales mediante solicitud interactiva de credenciales.
- `backend/tests/test_api.py`: prueba de integración para registro, roles, pedido con varios productos y operaciones de administración.
- `backend/requirements.txt`: dependencias de Python.
- `backend/Dockerfile`: imagen del backend.
- `db/001_init.sql`: esquema y menú inicial para una base nueva.
- `db/002_auth.sql`: migración de una base anterior para agregar usuarios con teléfono y relacionarlos con pedidos.
- `db/003_demo_accounts.sql`: cuentas conocidas de demostración.
- `db/004_user_phone.sql`: migración de cuentas existentes para agregar teléfono sin borrar datos.
- `db/005_phone_format.sql` y `db/006_order_phone_format.sql`: normalización y restricciones del formato telefónico.

`main.py` crea la aplicación FastAPI y registra los routers. Las rutas están separadas por responsabilidad, y la lógica común de pedidos está en `services/orders.py`.

## Nota sobre datos existentes

Los SQL de inicialización no vuelven a ejecutarse automáticamente cuando el volumen `mysql_data` ya existe. Para una base anterior, sigue el paso de actualización en [`docs/despliegue.md`](despliegue.md). No borres el volumen para “reiniciar” la base si necesitas conservar pedidos.
