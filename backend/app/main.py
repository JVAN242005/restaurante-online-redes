import logging
import socket

from fastapi import FastAPI

from app.routers import auth, health, menu, orders

logging.basicConfig(level=logging.INFO)

app = FastAPI(title="Restaurante en línea API", version="0.2.0")
app.include_router(health.router)
app.include_router(auth.router)
app.include_router(menu.router)
app.include_router(orders.router)


@app.middleware("http")
async def identify_replica(request, call_next):
    response = await call_next(request)
    response.headers["X-Served-By"] = socket.gethostname()
    return response
