# Guía de despliegue

Esta guía levanta la infraestructura Docker del proyecto desde Windows PowerShell. Los comandos deben ejecutarse desde la carpeta raíz del repositorio. En Linux, usa `/` en las rutas en lugar de `\`.

> Este stack demuestra la infraestructura de red. El frontend usa la página predeterminada de Nginx y el contenedor backend permanece activo sin ejecutar una API.

## Requisitos

- Git.
- Docker Desktop instalado y en ejecución, con contenedores Linux habilitados.
- En Windows, WSL 2 habilitado.
- Puertos UDP 53 y TCP 2222 disponibles en el host.
- La red Docker `192.168.10.0/26` no debe entrar en conflicto con otra red Docker existente.

## Clonar el repositorio

Si el repositorio es privado, inicia sesión en GitHub y solicita acceso antes de clonarlo.

```powershell
git clone https://github.com/JVAN242005/restaurante-online-redes.git
cd restaurante-online-redes
```

## Levantar los servicios

El archivo Compose está en `compose/`, así que hay que indicar su ruta al ejecutar Compose desde la raíz:

```powershell
docker compose -f compose\docker-compose.yml up -d --build
```

Revisar el estado y los logs:

```powershell
docker compose -f compose\docker-compose.yml ps
docker compose -f compose\docker-compose.yml logs --tail=50
```

Los servicios deben aparecer como `Up`. Si alguno no inicia, revisa sus logs antes de continuar.

## Direccionamiento configurado

| Servicio | Dirección |
|---|---|
| Frontend (Nginx) | `192.168.10.2` |
| Bastión, interfaz frontend | `192.168.10.3` |
| DNS | `192.168.10.4` |
| Backend | `192.168.10.66` |
| MySQL | `192.168.10.98` |

El puerto 80 del frontend no está publicado en el host; la prueba HTTP se hace desde el bastión. El DNS publica UDP/53 y el bastión publica SSH en el puerto TCP/2222.

## Verificar DNS y servicios

Consultar el DNS desde Windows:

```powershell
nslookup frontend.restaurante.local 127.0.0.1
nslookup backend.restaurante.local 127.0.0.1
nslookup db.restaurante.local 127.0.0.1
```

Las respuestas esperadas son `192.168.10.2`, `192.168.10.66` y `192.168.10.98`, respectivamente.

Probar Nginx desde el bastión:

```powershell
docker exec bastion curl -I --max-time 5 http://192.168.10.2
```

Debe responder con `HTTP/1.1 200 OK`.

Comprobar que MySQL responde:

```powershell
docker exec mysql mysqladmin ping -uroot -proot
```

La respuesta esperada es `mysqld is alive`. La contraseña `root` está definida para esta demostración local; no es apropiada para producción.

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

No compartas ni subas la clave privada (`id_ed25519`) al repositorio. El puerto SSH está publicado en el host; úsalo solo en un entorno confiable y protegido por el firewall.

## Capturar tráfico con tcpdump

En una ventana de PowerShell, inicia la captura dentro del bastión:

```powershell
docker exec -it bastion tcpdump -ni any
```

En otra ventana, genera tráfico HTTP:

```powershell
docker exec bastion curl -I --max-time 5 http://192.168.10.2
```

Detén la captura con `Ctrl+C`.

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

Este comando detiene y elimina los contenedores y redes. No uses `down -v` si quieres conservar los volúmenes. MySQL usa actualmente un volumen anónimo; `down` no lo elimina, pero un `up` posterior puede crear otro volumen, así que no se debe asumir que los datos persistirán entre recreaciones.
