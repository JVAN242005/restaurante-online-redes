# Infraestructura

## Arquitectura

El stack separa la entrada web, la API, los datos y la administración. El
frontend y la API son servicios escalables; el balanceador es el único punto
HTTP publicado en el host.

```text
Navegador
   |
   v
Balanceador Nginx :8080
   | /                         | /api/
   v                            v
Frontend x2                 FastAPI x2
                                 |       \
                                 v        v
                              Redis     MySQL
                           (caché menú) (datos)

Administrador -- SSH :2222 --> Bastión -- acceso a redes internas
```

## Redes y direccionamiento

Se conservan las subredes existentes del diseño:

| Red Docker | Subred | Función |
|---|---|---|
| `frontend_net` | `192.168.10.0/26` | Balanceador y réplicas web |
| `backend_net` | `192.168.10.64/27` | Réplicas API, Redis y balanceador |
| `db_net` | `192.168.10.96/28` | MySQL y conexiones privadas de la API |
| `admin_net` | `192.168.50.0/24` | Administración y acceso por bastión |

Las tres subredes de aplicación conservan las máscaras VLSM entregadas. Las IP
de servicio documentadas (`192.168.10.2` para frontend y `192.168.10.66` para
backend) ahora pertenecen a las interfaces del balanceador; este distribuye
el tráfico a las réplicas, cuyas IP son dinámicas.

`backend_net`, `db_net` y `admin_net` son redes internas de Docker. El backend
no está conectado directamente a `frontend_net`; el balanceador reenvía las
peticiones a la red correspondiente. MySQL solo está publicado en
`127.0.0.1:3306` para herramientas locales, no en la red externa.

Las réplicas no usan IP fija. Docker Compose las descubre por el nombre del
servicio, lo que permite escalarlas sin cambiar la configuración del
balanceador.

## Direcciones reservadas

| Servicio/interfaz | Dirección |
|---|---|
| Balanceador, `frontend_net` | `192.168.10.2` |
| Balanceador, `backend_net` | `192.168.10.66` |
| Redis | `192.168.10.68` |
| DNS, `frontend_net` | `192.168.10.4` |
| DNS, `backend_net` | `192.168.10.69` |
| DNS, `db_net` | `192.168.10.100` |
| MySQL | `192.168.10.98` |
| Bastión, `admin_net` | `192.168.50.2` |
| Bastión, `frontend_net` | `192.168.10.3` |
| Bastión, `backend_net` | `192.168.10.67` |
| Bastión, `db_net` | `192.168.10.99` |

## Flujo de servicios

- El navegador entra por `http://127.0.0.1:8080`.
- El balanceador envía `/` al pool de frontend y `/api/` al pool de FastAPI.
- FastAPI consulta MySQL por `db_net`. Redis, en `backend_net`, conserva el
  menú durante 60 segundos; si Redis no está disponible, la API consulta
  MySQL directamente.
- Los servicios se resuelven entre sí mediante el DNS integrado de Docker
  Compose. `dnsmasq` publica nombres del proyecto para las pruebas desde el
  host.
- La administración SSH entra por el bastión en el puerto `2222`; el bastión
  acepta llaves y no contraseñas.

## Balanceo y réplicas

Compose configura dos réplicas de `frontend` y dos de `backend`. El balanceador
Nginx usa el DNS de Docker para descubrirlas. Las respuestas HTTP incluyen
`X-Served-By`, útil para mostrar qué réplica atendió la petición.

## Secretos

Las contraseñas de MySQL y la clave JWT se montan como Docker secrets desde
archivos locales en `secrets/`. Esa carpeta está excluida de Git. Para crear
los archivos locales se usa `scripts/Initialize-Secrets.ps1`. No se deben
compartir ni subir esos archivos.

## Monitoreo

El bastión incluye `tcpdump` y los permisos de red necesarios para capturar
tráfico. La guía de despliegue indica cómo capturar una petición HTTP al
balanceador y guardar evidencia. Esto satisface la herramienta de monitoreo
mínima del enunciado; no se incluye un panel Netdata/Prometheus en esta etapa.

## Alcance actual

El frontend React/Vite se compila a archivos estáticos dentro de una imagen
multi-stage y Nginx sirve el resultado con fallback para las rutas de la SPA.
El servicio conserva sus dos réplicas en `frontend_net`. El navegador se
conecta al mismo balanceador para la interfaz y para los endpoints `/api/`;
no se exponen puertos directos adicionales.
