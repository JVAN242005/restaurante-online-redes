# Guía de Despliegue

## Requisitos

- Docker Desktop
- Git
- Windows 11 o Ubuntu
- WSL2 habilitado

## Clonar repositorio

git clone REPOSITORIO

## Entrar al proyecto

cd restaurante-online-redes

## Levantar infraestructura

docker compose up -d

## Verificar contenedores

docker ps

## Verificar DNS

nslookup backend.restaurante.local 127.0.0.1

## Acceso SSH

ssh -p 2222 root@localhost

## Monitoreo

Para monitorear el tráfico de la red interna se utilizó la herramienta tcpdump desde el servidor bastión.

Ingresar al contenedor:

docker exec -it bastion bash

Capturar tráfico:

tcpdump -i any

Generar tráfico:


curl http://192.168.10.2

La herramienta mostrará los paquetes intercambiados entre el bastión y el servicio Frontend, incluyendo solicitudes HTTP GET y respuestas HTTP 200 OK.