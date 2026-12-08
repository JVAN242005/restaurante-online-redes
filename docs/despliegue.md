# Guía de despliegue

Esta guía levanta la infraestructura Docker del proyecto desde Windows PowerShell. Los comandos deben ejecutarse desde la carpeta raíz del repositorio. En Linux, usa `/` en las rutas en lugar de `\`.

> El backend ejecuta FastAPI y se conecta a MySQL. El frontend React se construye como archivos estáticos y se sirve con Nginx; el balanceador conserva las rutas `/` para frontend y `/api/` para FastAPI.

## Requisitos

- Git.
- Docker Desktop instalado y en ejecución, con contenedores Linux habilitados.
- En Windows, WSL 2 habilitado.
- Puertos locales UDP/TCP 53, TCP 2222, TCP 3306 y TCP 8080 disponibles.
- La red Docker `192.168.10.0/26` no debe entrar en conflicto con otra red Docker existente.

## Clonar el repositorio

Si el repositorio es privado, inicia sesión en GitHub y solicita acceso antes de clonarlo.

```powershell
git clone https://github.com/JVAN242005/restaurante-online-redes.git
cd restaurante-online-redes
```

## Preparar secretos locales

Desde PowerShell, crea los secretos ignorados por Git:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Initialize-Secrets.ps1
```

Si ya tenías una base MySQL del stack anterior, antes de recrear los servicios
actualiza las credenciales de forma no destructiva:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Migrate-ExistingDatabase.ps1
```

El script solicita la contraseña root actual, crea el usuario limitado
`restaurante_app`, rota la contraseña root y conserva las tablas y pedidos
existentes. En una instalación nueva no hace falta ejecutar esta migración.

## Levantar los servicios

El archivo Compose está en `compose/`, así que hay que indicar su ruta al ejecutar Compose desde la raíz:

```powershell
docker compose -f compose\docker-compose.yml up -d --build --scale frontend=2 --scale backend=2
```

El servicio `frontend` usa `frontend\Dockerfile`: una etapa Node instala las dependencias con `npm ci` y compila Vite, y Nginx sirve el resultado estático. La configuración de Nginx devuelve `index.html` para las rutas de la SPA. No hace falta publicar puertos adicionales ni cambiar el balanceador.

Revisar el estado y los logs:

```powershell
docker compose -f compose\docker-compose.yml ps
docker compose -f compose\docker-compose.yml logs --tail=50
```

Debe haber dos contenedores `frontend` y dos `backend`, todos saludables. Si
alguno no inicia, revisa sus logs antes de continuar.

## Direccionamiento configurado

| Servicio | Dirección |
|---|---|
| Balanceador, red frontend | `192.168.10.2` |
| Bastión, interfaz frontend | `192.168.10.3` |
| DNS | `192.168.10.4` |
| Redis | `192.168.10.68` |
| Balanceador, red backend | `192.168.10.66` |
| DNS, red backend | `192.168.10.69` |
| MySQL | `192.168.10.98` |
| Bastión, red backend | `192.168.10.67` |
| Bastión, red de datos | `192.168.10.99` |
| DNS, red de datos | `192.168.10.100` |

El balanceador está disponible en `http://127.0.0.1:8080`: envía `/` a las
réplicas frontend y `/api/`, `/health` y `/docs` a las réplicas API. El DNS
publica UDP/TCP 53 en localhost. MySQL permanece en la red privada y publica
el puerto `3306` solo en `127.0.0.1`; el bastión publica SSH en `2222` en
todas las interfaces del host, así que limita ese puerto con el firewall. La
API no publica un puerto directo al host.

## Verificar DNS y servicios

Consultar el DNS desde Windows:

```powershell
nslookup frontend.restaurante.local 127.0.0.1
nslookup backend.restaurante.local 127.0.0.1
nslookup db.restaurante.local 127.0.0.1
```

Las respuestas esperadas son `192.168.10.2`, `192.168.10.66` y
`192.168.10.98`, respectivamente.

Probar Nginx desde el bastión:

```powershell
docker compose -f compose\docker-compose.yml exec -T bastion curl -sS --max-time 5 http://192.168.10.2/health
```

Debe responder con el estado `ok`.

Comprobar que MySQL responde:

```powershell
docker compose -f compose\docker-compose.yml exec -T mysql mysqladmin ping --silent
```

La respuesta esperada indica que MySQL responde. Las credenciales de MySQL
están en archivos locales bajo `secrets/`, no en Compose.

## Conectar MySQL Workbench

Como MySQL está aislado en la red privada de Docker, primero abre una ventana
de PowerShell en la raíz del repositorio y ejecuta este túnel. Mantén esa
ventana abierta mientras uses Workbench:

```powershell
ssh -N -i "$env:USERPROFILE\.ssh\id_ed25519" -o IdentitiesOnly=yes -L 127.0.0.1:3307:192.168.10.98:3306 -p 2222 root@127.0.0.1
```

En MySQL Workbench, crea una conexión con estos datos:

| Campo | Valor |
|---|---|
| Connection Name | `Restaurante local Docker` |
| Connection Method | `Standard TCP/IP` |
| Hostname | `127.0.0.1` |
| Port | `3307` |
| Username | `restaurante_app` |
| Default Schema | `restaurante` |

En **Password**, pulsa **Store in Vault...** y copia el contenido local de
`secrets\db_password.txt`. Luego pulsa **Test Connection** y, si conecta,
guarda la conexión. No uses la cuenta `root` para revisar los datos ni
compartas o captures la contraseña.

Al abrir la conexión, en el panel **Schemas**, pulsa **Refresh** y expande
`restaurante` → **Tables**. Puedes abrir `pedidos` y `detalle_pedido` con
**Select Rows - Limit 1000** para ver visualmente los pedidos y sus productos.
También puedes usar estas consultas en una pestaña SQL:

```sql
SELECT id, cliente_nombre, cliente_telefono, tipo_pedido, total, estado, creado_en
FROM pedidos
ORDER BY id DESC;

SELECT pedido_id, nombre_plato, precio_unitario, cantidad, subtotal
FROM detalle_pedido
ORDER BY pedido_id DESC, id;
```

El túnel solo acepta conexiones desde esta computadora. Si Workbench no
conecta, confirma que el servicio `mysql` esté saludable con
`docker compose -f compose\docker-compose.yml ps` y que la ventana de PowerShell
del túnel siga abierta.

## Construir y probar el frontend

Para validar el frontend sin Docker, desde la raíz del repositorio ejecuta:

```powershell
Set-Location frontend
npm ci
npm run typecheck
npm run build
```

Para desarrollar con Vite, deja el stack de Docker activo para que la API esté disponible y ejecuta `npm run dev` dentro de `frontend`. Abre `http://localhost:5173`; Vite reenvía `/api` al balanceador local `http://127.0.0.1:8080`. Para probar la imagen de producción, desde la raíz usa:

```powershell
docker compose -f compose\docker-compose.yml build frontend
docker compose -f compose\docker-compose.yml up -d --scale frontend=2 --scale backend=2
```

La aplicación final queda disponible en `http://127.0.0.1:8080`; el mismo origen sirve la SPA y reenvía las peticiones `/api/` al backend.

## Probar la API

Con el stack iniciado, abre `http://127.0.0.1:8080/docs` para probar los
endpoints desde Swagger a través del balanceador. El frontend consume rutas
relativas como `/api/platos` desde ese mismo origen.

Para comprobar qué réplica respondió:

```powershell
curl.exe -sSI http://127.0.0.1:8080/
curl.exe -sS -D - -o NUL http://127.0.0.1:8080/health
```

La respuesta muestra `X-Served-By`; el primer endpoint identifica una réplica
frontend y el segundo una réplica API. Para `/health` se usa GET, ya que el
endpoint no acepta HEAD. Repite las peticiones para observar el balanceo.

- `GET /health`: comprueba que la API puede conectarse a MySQL.
- `GET /api/platos`: consulta el menú disponible.
- `POST /api/auth/register`: registra una cuenta de cliente. El registro público siempre asigna el rol `user`.
- `POST /api/auth/token`: inicia sesión con el correo en el campo `username` y la contraseña.
- `GET /api/auth/me`: muestra la cuenta autenticada.
- `PATCH /api/auth/me`: actualiza el teléfono guardado en la cuenta.
- `POST /api/pedidos`: un usuario autenticado crea un pedido con varios platos. El servidor obtiene los precios del menú y calcula el total; no confía en precios enviados por el cliente.
- `GET /api/pedidos/mis-pedidos`: consulta los pedidos de la cuenta autenticada.
- `/api/admin/pedidos`: crear, listar, editar y eliminar pedidos; todas estas operaciones requieren rol `admin`.

Ejemplo de registro (`POST /api/auth/register`):

```json
{
  "nombre": "Cliente de prueba",
  "email": "cliente@example.com",
  "telefono": "6000-0000",
  "password": "una-clave-de-12-caracteres"
}
```

El teléfono debe tener exactamente el formato `0000-0000` (cuatro dígitos, guion y cuatro dígitos), por ejemplo `6123-4567`.

Inicia sesión con `POST /api/auth/token`. En Swagger, pulsa **Authorize** y escribe el correo en `username` y la contraseña. Luego podrás crear un pedido de cliente:

```json
{
  "tipo_pedido": "delivery",
  "direccion_entrega": "Calle de ejemplo",
  "items": [
    { "plato_id": 1, "cantidad": 2 },
    { "plato_id": 4, "cantidad": 1 }
  ]
}
```

Para recoger en el local, usa `"tipo_pedido": "pickup"` y puedes omitir `direccion_entrega`. Los pedidos creados se guardan en la base persistente `mysql_data`.

### Administradores

El registro público **nunca** crea administradores. Para las pruebas, registra
un cliente desde la aplicación o desde `POST /api/auth/register`. Crea un
administrador local con:

```powershell
docker compose -f compose\docker-compose.yml exec --index 1 backend python -m app.create_admin
```

La utilidad solicita los datos de la cuenta y su teléfono. En Swagger, pulsa
**Authorize** e introduce las credenciales locales que definiste. El
administrador puede probar las operaciones de `/api/admin/pedidos`; los
clientes solo pueden crear y consultar sus pedidos. El registro público
siempre crea el rol `user`. Las contraseñas de demostración no se publican en
el repositorio.

La referencia completa de endpoints, el modelo de datos y el flujo recomendado de pruebas está en [`docs/api.md`](api.md).

### Ejecutar las pruebas automatizadas

Con los servicios `backend` y `mysql` en ejecución:

```powershell
docker compose -f compose\docker-compose.yml exec --index 1 backend python -m unittest discover -s tests -v
```

La prueba crea cuentas y pedidos temporales con nombres únicos, verifica
roles, pedido con varios productos, uso de Redis y gestión administrativa, y
elimina únicamente esos datos de prueba al terminar. No borra los pedidos ni
las cuentas existentes.

### Actualizar una base de datos que ya existía

Las bases nuevas reciben usuarios con teléfono desde `db/001_init.sql`; Compose también carga las cuentas de prueba desde `db/003_demo_accounts.sql`.

- Si tu base todavía no tenía autenticación, ejecuta `db/002_auth.sql` una sola vez y luego `db/003_demo_accounts.sql`.
- Si ya tenía la tabla `usuarios` pero no la columna `telefono`, ejecuta `db/004_user_phone.sql` una sola vez. La migración conserva los datos, asigna teléfonos de demostración a las cuentas demo y deja el teléfono vacío para las demás cuentas antiguas; estas personas podrán actualizarlo con `PATCH /api/auth/me` antes de crear pedidos.
- Después de crear la columna `telefono` (o si ya existía), ejecuta `db/005_phone_format.sql` una sola vez. Normaliza los teléfonos de las cuentas cuando contienen ocho dígitos y añade su restricción de formato.
- Ejecuta `db/006_order_phone_format.sql` una sola vez para normalizar y restringir los teléfonos guardados en pedidos. Antes, corrige manualmente cualquier pedido cuyo número no tenga ocho dígitos; la migración no inventa dígitos.
- `db/007_app_user_permissions.sql` se ejecuta automáticamente al crear una base vacía. En una base existente, `scripts/Migrate-ExistingDatabase.ps1` configura el usuario `restaurante_app` con permisos de lectura y escritura limitados.
- Ejecuta `db/008_order_workflow.sql` una sola vez para agregar los perfiles de cocina y reparto, el historial de estados y la asignación del repartidor. Conserva los pedidos existentes y registra el estado actual como primer evento; no reconstruye estados anteriores que no se guardaban.

No ejecutes `002_auth.sql` si la tabla `usuarios` o la columna `usuario_id` ya existen. No ejecutes `004_user_phone.sql` si `telefono` ya está en `usuarios`. No repitas `005`, `006` ni `008` después de que terminen correctamente.

Para dar acceso operativo, crea la cuenta desde el registro normal y luego cambia su rol desde una sesión administrativa de MySQL:

```sql
UPDATE usuarios SET rol = 'cocina' WHERE email = 'cocinero@example.com';
UPDATE usuarios SET rol = 'repartidor' WHERE email = 'repartidor@example.com';
```

Actualiza solo la cuenta correspondiente. Las cuentas nuevas siguen registrándose como clientes; no se puede elegir un rol operativo desde el formulario público.

`JWT_SECRET_FILE` monta la clave JWT desde `secrets/jwt_secret.txt`. Debe ser
el mismo secreto en todas las réplicas para que sus tokens sean válidos en
cualquiera de ellas.

## Esquema de la base de datos

En el primer inicio, Compose crea la base `restaurante`, el usuario de
aplicación y ejecuta [`db/001_init.sql`](../db/001_init.sql). El archivo crea
las tablas e inserta cinco platos de ejemplo. Después,
[`db/003_demo_accounts.sql`](../db/003_demo_accounts.sql) agrega las cuentas
para probar los dos roles y `db/007_app_user_permissions.sql` limita los
permisos del usuario de la API. MySQL guarda los datos en `mysql_data`.

Para consultar las tablas y el menú:

```powershell
docker compose -f compose\docker-compose.yml exec mysql mysql -urestaurante_app -p restaurante
```

En el prompt de MySQL Workbench o del cliente interactivo, ejecuta `SHOW
TABLES;` o `SELECT nombre, precio FROM platos;`.

Los scripts de `/docker-entrypoint-initdb.d` se ejecutan solamente cuando MySQL inicializa un volumen vacío. Si editas `001_init.sql` después de que la base ya se creó, MySQL no vuelve a ejecutarlo automáticamente; cualquier cambio posterior debe aplicarse explícitamente a las bases existentes. Para los compañeros que clonen el proyecto y creen una base desde cero, basta con este archivo de inicio.

## Acceder al bastión por SSH

La clave pública correspondiente debe estar en `docker/bastion/authorized_keys`. Si aún no tienes un par de llaves ED25519, créalo:

```powershell
ssh-keygen -t ed25519 -C "nombre-integrante"
```

Agrega tu clave pública local al archivo de claves autorizadas y reconstruye el bastión:

```powershell
Get-Content "$env:USERPROFILE\.ssh\id_ed25519.pub" | Add-Content docker\bastion\authorized_keys
docker compose -f compose\docker-compose.yml up -d --build bastion
```

Conéctate usando la clave privada correspondiente:

```powershell
ssh -i "$env:USERPROFILE\.ssh\id_ed25519" -o IdentitiesOnly=yes -p 2222 root@localhost
```

No compartas ni subas la clave privada (`id_ed25519`) al repositorio. Compose
publica el puerto SSH `2222` en todas las interfaces del host; limita el
acceso con el firewall y úsalo únicamente en una red confiable.

## Capturar tráfico con tcpdump

En una ventana de PowerShell, inicia la captura dentro del bastión:

```powershell
docker compose -f compose\docker-compose.yml exec -T bastion sh -c 'tcpdump -nn -i eth0 -c 10 -tttt host 192.168.10.2 and tcp port 80 2>&1'
```

En otra ventana, genera tráfico HTTP:

```powershell
docker compose -f compose\docker-compose.yml exec -T bastion curl -sS --max-time 5 http://192.168.10.2/health
```

La captura termina automáticamente después de registrar diez paquetes. La
captura guardada durante la validación está en
[`docs/evidencias/tcpdump-balanceador.txt`](evidencias/tcpdump-balanceador.txt).

## Pausar y reanudar los servicios

Para detener los contenedores sin eliminarlos y reanudarlos después:

```powershell
docker compose -f compose\docker-compose.yml stop
docker compose -f compose\docker-compose.yml start
```

## Eliminar los contenedores

Desde la raíz del repositorio:

```powershell
docker compose -f compose\docker-compose.yml down
```

Este comando detiene y elimina los contenedores y redes, pero conserva el volumen nombrado `mysql_data`. No uses `down -v` si quieres conservar la base de datos: esa opción elimina también el volumen y todos sus datos.
