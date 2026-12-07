import pytest


def test_register_user(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"name": "Jane Doe", "email": "jane@dataforge.ai", "password": "Password123!"}
    )
    assert response.status_code == 201
    data = response.json()
    assert "access_token" in data
    assert data["user"]["email"] == "jane@dataforge.ai"
    assert data["user"]["role"] == "user"


def test_public_registration_cannot_create_admin(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Public Admin",
            "email": "public-admin@dataforge.ai",
            "password": "Password123!",
            "role": "admin",
        }
    )
    assert response.status_code == 201
    assert response.json()["user"]["role"] == "user"


@pytest.mark.parametrize("password", ["a" * 73, "é" * 37])
def test_register_rejects_passwords_over_bcrypt_byte_limit(client, password):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Long Password",
            "email": "long-password@dataforge.ai",
            "password": password,
        }
    )
    assert response.status_code == 422
    assert "72 UTF-8 bytes" in response.json()["detail"][0]["msg"]


def test_duplicate_registration_fails(client):
    payload = {"name": "Dup", "email": "dup@dataforge.ai", "password": "Password123!"}
    assert client.post("/api/v1/auth/register", json=payload).status_code == 201
    assert client.post("/api/v1/auth/register", json=payload).status_code == 400

def test_login_and_me(client):
    client.post("/api/v1/auth/register", json={"name": "Alex", "email": "alex@dataforge.ai", "password": "AlexSecret123!"})
    login = client.post("/api/v1/auth/login", json={"email": "alex@dataforge.ai", "password": "AlexSecret123!"})
    assert login.status_code == 200
    token = login.json()["access_token"]
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "alex@dataforge.ai"

def test_invalid_login(client):
    res = client.post("/api/v1/auth/login", json={"email": "admin@dataforge.ai", "password": "WrongPassword!"})
    assert res.status_code == 401
