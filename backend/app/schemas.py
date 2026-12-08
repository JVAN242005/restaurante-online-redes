from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

PhoneNumber = Annotated[
    str,
    Field(
        min_length=9,
        max_length=9,
        pattern=r"^[0-9]{4}-[0-9]{4}$",
        description="Formato requerido: 0000-0000, por ejemplo 6123-4567.",
    ),
]


class PlatoResponse(BaseModel):
    id: int
    nombre: str
    descripcion: str
    precio: Decimal
    categoria: str


class UserRegister(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True,
        json_schema_extra={
            "examples": [
                {
                    "nombre": "Cliente de prueba",
                    "email": "cliente.prueba@example.test",
                    "telefono": "6000-0000",
                    "password": "ClaveDemo2026!",
                }
            ]
        },
    )

    nombre: str = Field(min_length=1, max_length=120)
    email: str = Field(
        min_length=3,
        max_length=254,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    )
    telefono: PhoneNumber
    password: str = Field(min_length=12, max_length=128)


class UserResponse(BaseModel):
    id: int
    nombre: str
    email: str
    telefono: str | None
    rol: Literal["user", "admin", "cocina", "repartidor"]


class UserPhoneUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    telefono: PhoneNumber


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class PedidoItemCreate(BaseModel):
    plato_id: int = Field(gt=0)
    cantidad: int = Field(gt=0, le=100)


class UserPedidoCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    tipo_pedido: Literal["delivery", "pickup"] = "delivery"
    direccion_entrega: str | None = Field(default=None, max_length=255)
    items: list[PedidoItemCreate] = Field(min_length=1, max_length=30)


class AdminPedidoCreate(UserPedidoCreate):
    cliente_nombre: str = Field(min_length=1, max_length=120)
    cliente_telefono: PhoneNumber
    usuario_id: int | None = Field(default=None, gt=0)


class PedidoUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    cliente_nombre: str | None = Field(default=None, min_length=1, max_length=120)
    cliente_telefono: PhoneNumber | None = None
    tipo_pedido: Literal["delivery", "pickup"] | None = None
    direccion_entrega: str | None = Field(default=None, max_length=255)
    estado: Literal[
        "pendiente",
        "en_cocina",
        "listo",
        "llegando_a_recoger",
        "pedido_recogido",
        "en_camino",
        "en_destino",
        "entregado",
        "cancelado",
    ] | None = None
    items: list[PedidoItemCreate] | None = Field(default=None, min_length=1, max_length=30)


class PedidoItemResponse(BaseModel):
    plato_id: int | None
    nombre_plato: str
    precio_unitario: Decimal
    cantidad: int
    subtotal: Decimal


class PedidoEstadoHistorialResponse(BaseModel):
    estado: str
    cambiado_en: datetime
    actor_nombre: str | None
    actor_rol: str | None


class PedidoResponse(BaseModel):
    id: int
    usuario_id: int | None
    repartidor_id: int | None
    cliente_nombre: str
    cliente_telefono: str
    tipo_pedido: str
    direccion_entrega: str | None
    total: Decimal
    estado: str
    creado_en: datetime
    historial: list[PedidoEstadoHistorialResponse]
    items: list[PedidoItemResponse]


class PedidoEstadoUpdate(BaseModel):
    estado: Literal[
        "en_cocina",
        "listo",
        "entregado",
        "llegando_a_recoger",
        "pedido_recogido",
        "en_camino",
        "en_destino",
    ]
