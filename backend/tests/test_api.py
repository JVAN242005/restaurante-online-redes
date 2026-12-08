import json
import os
import secrets
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request
from decimal import Decimal

import mysql.connector
from pwdlib import PasswordHash
import redis


class RestaurantApiIntegrationTests(unittest.TestCase):
    base_url = os.getenv("API_TEST_BASE_URL", "http://load_balancer")

    def setUp(self):
        self.wait_for_api()
        self.suffix = secrets.token_hex(6)
        self.user_email = f"api-test-user-{self.suffix}@example.test"
        self.admin_email = f"api-test-admin-{self.suffix}@example.test"
        self.kitchen_email = f"api-test-kitchen-{self.suffix}@example.test"
        self.courier_email = f"api-test-courier-{self.suffix}@example.test"
        self.admin_order_name = f"API test admin order {self.suffix}"
        self.addCleanup(self.cleanup_test_data)

        connection = self.connect_to_database()
        cursor = connection.cursor()
        cursor.execute(
            """
            INSERT INTO usuarios (nombre, email, telefono, password_hash, rol)
            VALUES (%s, %s, %s, %s, 'admin')
            """,
            (
                "API test administrator",
                self.admin_email,
                "6000-0001",
                PasswordHash.recommended().hash("test-admin-password-123"),
            ),
        )
        connection.commit()
        cursor.close()
        connection.close()

        code, user = self.api_request(
            "/api/auth/register",
            method="POST",
            payload={
                "nombre": "API test customer",
                "email": self.user_email,
                "telefono": "6000-0002",
                "password": "test-customer-password-123",
                "rol": "admin",
            },
        )
        self.assertEqual(code, 201, user)
        self.user_id = user["id"]
        self.assertEqual(user["rol"], "user")
        self.assertEqual(user["telefono"], "6000-0002")

        code, result = self.api_request(
            "/api/auth/token",
            method="POST",
            form={
                "username": self.user_email,
                "password": "test-customer-password-123",
            },
        )
        self.assertEqual(code, 200, result)
        self.user_token = result["access_token"]

        code, result = self.api_request(
            "/api/auth/token",
            method="POST",
            form={
                "username": self.admin_email,
                "password": "test-admin-password-123",
            },
        )
        self.assertEqual(code, 200, result)
        self.admin_token = result["access_token"]

    def wait_for_api(self):
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            try:
                code, _ = self.api_request("/health")
                if code == 200:
                    return
            except urllib.error.URLError:
                time.sleep(0.25)
        self.fail("FastAPI no respondió en el tiempo esperado.")

    def connect_to_database(self):
        with open(os.environ["DB_PASSWORD_FILE"], encoding="utf-8") as secret_file:
            password = secret_file.read().strip()
        return mysql.connector.connect(
            host=os.getenv("DB_HOST", "mysql"),
            port=int(os.getenv("DB_PORT", "3306")),
            database=os.getenv("DB_NAME", "restaurante"),
            user=os.getenv("DB_USER", "restaurante_app"),
            password=password,
        )

    def api_request(self, path, method="GET", token=None, payload=None, form=None):
        headers = {}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        if form is not None:
            headers["Content-Type"] = "application/x-www-form-urlencoded"
            body = urllib.parse.urlencode(form).encode()
        elif payload is not None:
            headers["Content-Type"] = "application/json"
            body = json.dumps(payload).encode()
        else:
            body = None

        request = urllib.request.Request(
            self.base_url + path,
            data=body,
            headers=headers,
            method=method,
        )
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                body = response.read()
                return response.status, json.loads(body) if body else None
        except urllib.error.HTTPError as error:
            body = error.read()
            return error.code, json.loads(body) if body else None

    def cleanup_test_data(self):
        connection = self.connect_to_database()
        cursor = connection.cursor()
        cursor.execute(
            """
            DELETE FROM pedidos
            WHERE cliente_nombre = %s
               OR usuario_id IN (
                   SELECT id FROM usuarios
                   WHERE email IN (%s, %s)
               )
            """,
            (self.admin_order_name, self.user_email, self.admin_email),
        )
        cursor.execute(
            "DELETE FROM usuarios WHERE email IN (%s, %s, %s, %s)",
            (
                self.user_email,
                self.admin_email,
                self.kitchen_email,
                self.courier_email,
            ),
        )
        connection.commit()
        cursor.close()
        connection.close()

    def create_staff_token(self, email, role):
        connection = self.connect_to_database()
        cursor = connection.cursor()
        cursor.execute(
            """
            INSERT INTO usuarios (nombre, email, telefono, password_hash, rol)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                role.title(),
                email,
                "6000-0005",
                PasswordHash.recommended().hash("test-staff-password-123"),
                role,
            ),
        )
        connection.commit()
        cursor.close()
        connection.close()
        code, result = self.api_request(
            "/api/auth/token",
            method="POST",
            form={
                "username": email,
                "password": "test-staff-password-123",
            },
        )
        self.assertEqual(code, 200, result)
        return result["access_token"]

    def test_customer_order_and_admin_order_management(self):
        code, invalid_phone = self.api_request(
            "/api/auth/register",
            method="POST",
            payload={
                "nombre": "Invalid phone test",
                "email": f"invalid-phone-{self.suffix}@example.test",
                "telefono": "60000004",
                "password": "test-customer-password-123",
            },
        )
        self.assertEqual(code, 422, invalid_phone)
        self.assertEqual(invalid_phone["detail"][0]["loc"][-1], "telefono")

        code, current_user = self.api_request(
            "/api/auth/me",
            token=self.user_token,
        )
        self.assertEqual(code, 200)
        self.assertEqual(current_user["rol"], "user")
        self.assertEqual(current_user["telefono"], "6000-0002")

        code, invalid_update = self.api_request(
            "/api/auth/me",
            method="PATCH",
            token=self.user_token,
            payload={"telefono": "60000003"},
        )
        self.assertEqual(code, 422, invalid_update)

        code, updated_user = self.api_request(
            "/api/auth/me",
            method="PATCH",
            token=self.user_token,
            payload={"telefono": "6000-0003"},
        )
        self.assertEqual(code, 200, updated_user)
        self.assertEqual(updated_user["telefono"], "6000-0003")

        menu_cache = redis.Redis(
            host=os.getenv("REDIS_HOST", "redis"),
            port=int(os.getenv("REDIS_PORT", "6379")),
            decode_responses=True,
        )
        menu_cache.delete("restaurante:menu:v1")
        code, menu = self.api_request("/api/platos")
        self.assertEqual(code, 200)
        self.assertTrue(menu_cache.exists("restaurante:menu:v1"))
        dishes = {dish["nombre"]: dish for dish in menu}
        selected = [
            dishes["Hamburguesa clásica"],
            dishes["Limonada"],
            dishes["Papas fritas"],
        ]
        items = [
            {"plato_id": dish["id"], "cantidad": 1}
            for dish in selected
        ]
        expected_total = sum(
            (Decimal(dish["precio"]) for dish in selected),
            Decimal("0.00"),
        )

        code, order = self.api_request(
            "/api/pedidos",
            method="POST",
            token=self.user_token,
            payload={
                "tipo_pedido": "delivery",
                "direccion_entrega": "Test address",
                "items": items,
            },
        )
        self.assertEqual(code, 201, order)
        self.assertEqual(len(order["items"]), 3)
        self.assertEqual(Decimal(order["total"]), expected_total)
        self.assertEqual(order["usuario_id"], self.user_id)
        self.assertEqual(order["cliente_telefono"], "6000-0003")
        order_id = order["id"]

        code, own_orders = self.api_request(
            "/api/pedidos/mis-pedidos",
            token=self.user_token,
        )
        self.assertEqual(code, 200)
        self.assertIn(order_id, [item["id"] for item in own_orders])

        code, _ = self.api_request("/api/admin/pedidos")
        self.assertEqual(code, 401)
        code, _ = self.api_request(
            "/api/admin/pedidos",
            token=self.user_token,
        )
        self.assertEqual(code, 403)
        code, _ = self.api_request(
            f"/api/admin/pedidos/{order_id}",
            method="PATCH",
            token=self.user_token,
            payload={"estado": "en_cocina"},
        )
        self.assertEqual(code, 403)

        code, admin_orders = self.api_request(
            "/api/admin/pedidos",
            token=self.admin_token,
        )
        self.assertEqual(code, 200)
        self.assertIn(order_id, [item["id"] for item in admin_orders])

        code, updated_order = self.api_request(
            f"/api/admin/pedidos/{order_id}",
            method="PATCH",
            token=self.admin_token,
            payload={
                "estado": "en_cocina",
                "items": [{"plato_id": selected[1]["id"], "cantidad": 2}],
            },
        )
        self.assertEqual(code, 200, updated_order)
        self.assertEqual(updated_order["estado"], "en_cocina")
        self.assertEqual(
            Decimal(updated_order["total"]),
            Decimal(selected[1]["precio"]) * 2,
        )

        code, admin_order = self.api_request(
            "/api/admin/pedidos",
            method="POST",
            token=self.admin_token,
            payload={
                "cliente_nombre": self.admin_order_name,
                "cliente_telefono": "6000-0001",
                "tipo_pedido": "pickup",
                "items": [{"plato_id": selected[1]["id"], "cantidad": 1}],
            },
        )
        self.assertEqual(code, 201, admin_order)
        code, _ = self.api_request(
            f"/api/admin/pedidos/{admin_order['id']}",
            method="DELETE",
            token=self.admin_token,
        )
        self.assertEqual(code, 204)
        code, _ = self.api_request(
            f"/api/admin/pedidos/{order_id}",
            method="DELETE",
            token=self.admin_token,
        )
        self.assertEqual(code, 204)

    def test_staff_workflow_tracks_roles_and_order_history(self):
        kitchen_token = self.create_staff_token(self.kitchen_email, "cocina")
        courier_token = self.create_staff_token(self.courier_email, "repartidor")
        code, dishes = self.api_request("/api/platos")
        self.assertEqual(code, 200)

        code, order = self.api_request(
            "/api/pedidos",
            method="POST",
            token=self.user_token,
            payload={
                "tipo_pedido": "delivery",
                "direccion_entrega": "Staff workflow test address",
                "items": [{"plato_id": dishes[0]["id"], "cantidad": 1}],
            },
        )
        self.assertEqual(code, 201, order)
        order_id = order["id"]
        self.assertEqual([event["estado"] for event in order["historial"]], ["pendiente"])

        code, _ = self.api_request("/api/staff/pedidos", token=self.user_token)
        self.assertEqual(code, 403)

        code, kitchen_orders = self.api_request(
            "/api/staff/pedidos",
            token=kitchen_token,
        )
        self.assertEqual(code, 200)
        self.assertIn(order_id, [item["id"] for item in kitchen_orders])

        code, invalid_transition = self.api_request(
            f"/api/staff/pedidos/{order_id}/estado",
            method="PATCH",
            token=kitchen_token,
            payload={"estado": "en_camino"},
        )
        self.assertEqual(code, 409, invalid_transition)

        for state in ("en_cocina", "listo"):
            code, updated = self.api_request(
                f"/api/staff/pedidos/{order_id}/estado",
                method="PATCH",
                token=kitchen_token,
                payload={"estado": state},
            )
            self.assertEqual(code, 200, updated)
            self.assertEqual(updated["estado"], state)

        code, courier_orders = self.api_request(
            "/api/staff/pedidos",
            token=courier_token,
        )
        self.assertEqual(code, 200)
        self.assertIn(order_id, [item["id"] for item in courier_orders])

        for state in (
            "llegando_a_recoger",
            "pedido_recogido",
            "en_camino",
            "en_destino",
            "entregado",
        ):
            code, updated = self.api_request(
                f"/api/staff/pedidos/{order_id}/estado",
                method="PATCH",
                token=courier_token,
                payload={"estado": state},
            )
            self.assertEqual(code, 200, updated)
            self.assertEqual(updated["estado"], state)

        self.assertEqual(updated["repartidor_id"], self.staff_user_id(self.courier_email))
        self.assertEqual(
            [event["estado"] for event in updated["historial"]],
            [
                "pendiente",
                "en_cocina",
                "listo",
                "llegando_a_recoger",
                "pedido_recogido",
                "en_camino",
                "en_destino",
                "entregado",
            ],
        )

        code, courier_orders = self.api_request(
            "/api/staff/pedidos",
            token=courier_token,
        )
        self.assertEqual(code, 200)
        self.assertNotIn(order_id, [item["id"] for item in courier_orders])

        code, pickup_order = self.api_request(
            "/api/pedidos",
            method="POST",
            token=self.user_token,
            payload={
                "tipo_pedido": "pickup",
                "items": [{"plato_id": dishes[0]["id"], "cantidad": 1}],
            },
        )
        self.assertEqual(code, 201, pickup_order)
        for state in ("en_cocina", "listo", "entregado"):
            code, updated_pickup = self.api_request(
                f"/api/staff/pedidos/{pickup_order['id']}/estado",
                method="PATCH",
                token=kitchen_token,
                payload={"estado": state},
            )
            self.assertEqual(code, 200, updated_pickup)
            self.assertEqual(updated_pickup["estado"], state)

    def staff_user_id(self, email):
        connection = self.connect_to_database()
        cursor = connection.cursor()
        cursor.execute("SELECT id FROM usuarios WHERE email = %s", (email,))
        user_id = cursor.fetchone()[0]
        cursor.close()
        connection.close()
        return user_id
