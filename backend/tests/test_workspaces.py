def test_workspace_crud_and_isolation(client):
    token_a = client.post("/api/v1/auth/register", json={"name": "Alpha", "email": "alpha@dataforge.ai", "password": "PassAlpha123!"}).json()["access_token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    token_b = client.post("/api/v1/auth/register", json={"name": "Beta", "email": "beta@dataforge.ai", "password": "PassBeta123!"}).json()["access_token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    ws_a_id = client.post("/api/v1/workspaces", json={"name": "Alpha Private", "description": "Secret"}, headers=headers_a).json()["id"]
    assert client.get(f"/api/v1/workspaces/{ws_a_id}", headers=headers_a).status_code == 200
    assert client.get(f"/api/v1/workspaces/{ws_a_id}", headers=headers_b).status_code == 403
    assert client.patch(f"/api/v1/workspaces/{ws_a_id}", json={"name": "Hack"}, headers=headers_b).status_code == 403
    assert client.delete(f"/api/v1/workspaces/{ws_a_id}", headers=headers_b).status_code == 403

    assert client.patch(f"/api/v1/workspaces/{ws_a_id}", json={"name": "Alpha Q4"}, headers=headers_a).json()["name"] == "Alpha Q4"
    assert client.delete(f"/api/v1/workspaces/{ws_a_id}", headers=headers_a).status_code == 200
