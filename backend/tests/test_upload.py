"""
Tests for POST /api/v1/sources/{source}/upload

Coverage:
- 401 when unauthenticated
- 404 for unknown source
- 400 for wrong file extension (each source)
- 413 when file exceeds 10 MB
- 200 + file written + response body when valid
- Case-insensitive extension matching
"""
import io
from unittest.mock import patch


UPLOAD_URL = "/api/v1/sources/{source}/upload"


def _upload(client, source: str, content: bytes, filename: str):
    """POST to the upload endpoint with a multipart/form-data body."""
    return client.post(
        UPLOAD_URL.format(source=source),
        files={"file": (filename, io.BytesIO(content), "application/octet-stream")},
    )


class TestUploadAuthentication:
    def test_should_return_401_when_unauthenticated(self, anonymous_client):
        r = _upload(anonymous_client, "excel", b"data", "test.xlsx")
        assert r.status_code == 401

    def test_should_return_auth_required_code_when_unauthenticated(self, anonymous_client):
        r = _upload(anonymous_client, "excel", b"data", "test.xlsx")
        assert r.json()["detail"]["code"] == "auth_required"


class TestUploadValidation:
    def test_should_return_404_for_unknown_source(self, api_client):
        r = _upload(api_client, "sms", b"data", "test.txt")
        assert r.status_code == 404
        assert r.json()["detail"]["code"] == "source_not_found"

    def test_should_return_400_for_wrong_extension_excel(self, api_client):
        r = _upload(api_client, "excel", b"data", "file.csv")
        assert r.status_code == 400
        assert r.json()["detail"]["code"] == "source_invalid_extension"

    def test_should_return_400_for_wrong_extension_access(self, api_client):
        r = _upload(api_client, "access", b"data", "file.txt")
        assert r.status_code == 400
        assert r.json()["detail"]["code"] == "source_invalid_extension"

    def test_should_return_400_for_wrong_extension_whatsapp(self, api_client):
        r = _upload(api_client, "whatsapp", b"data", "file.csv")
        assert r.status_code == 400
        assert r.json()["detail"]["code"] == "source_invalid_extension"

    def test_should_return_400_for_wrong_extension_momo(self, api_client):
        r = _upload(api_client, "momo", b"data", "file.mdb")
        assert r.status_code == 400
        assert r.json()["detail"]["code"] == "source_invalid_extension"

    def test_should_return_413_when_file_too_large(self, api_client):
        # 10 MB + 1 byte exceeds the limit
        big = b"x" * (10 * 1024 * 1024 + 1)
        r = _upload(api_client, "excel", big, "big.xlsx")
        assert r.status_code == 413
        assert r.json()["detail"]["code"] == "source_file_too_large"

    def test_should_accept_exactly_10mb(self, api_client, tmp_path, monkeypatch):
        monkeypatch.setattr("api.upload.DATA_DIR", str(tmp_path))
        exactly_10mb = b"x" * (10 * 1024 * 1024)
        with patch("api.sources.get_connectors") as mock_gc:
            mock_gc.return_value = {}
            r = _upload(api_client, "excel", exactly_10mb, "max.xlsx")
        assert r.status_code == 200


class TestUploadSuccess:
    def test_should_write_file_and_return_200(self, api_client, tmp_path, monkeypatch):
        monkeypatch.setattr("api.upload.DATA_DIR", str(tmp_path))
        with patch("api.sources.get_connectors") as mock_gc:
            mock_gc.return_value = {}
            content = b"PK\x03\x04fake xlsx content"
            r = _upload(api_client, "excel", content, "my_tarifs.xlsx")

        assert r.status_code == 200
        body = r.json()
        assert body["source"] == "excel"
        assert body["filename"] == "tarifs_fournisseurs.xlsx"
        assert body["size_bytes"] == len(content)
        assert "timestamp" in body
        # File written at canonical path, not at the uploaded filename
        assert (tmp_path / "tarifs_fournisseurs.xlsx").read_bytes() == content
        assert not (tmp_path / "my_tarifs.xlsx").exists()

    def test_should_write_access_file_at_canonical_path(self, api_client, tmp_path, monkeypatch):
        monkeypatch.setattr("api.upload.DATA_DIR", str(tmp_path))
        with patch("api.sources.get_connectors") as mock_gc:
            mock_gc.return_value = {}
            r = _upload(api_client, "access", b"MDB", "new_stock.mdb")

        assert r.status_code == 200
        assert r.json()["filename"] == "STOCK_ZOBO.mdb"
        assert (tmp_path / "STOCK_ZOBO.mdb").read_bytes() == b"MDB"

    def test_should_accept_case_insensitive_extension(self, api_client, tmp_path, monkeypatch):
        monkeypatch.setattr("api.upload.DATA_DIR", str(tmp_path))
        with patch("api.sources.get_connectors") as mock_gc:
            mock_gc.return_value = {}
            r = _upload(api_client, "momo", b"a,b,c", "transactions.CSV")

        assert r.status_code == 200
        assert r.json()["filename"] == "momo_transactions.csv"

    def test_should_return_timestamp_in_response(self, api_client, tmp_path, monkeypatch):
        monkeypatch.setattr("api.upload.DATA_DIR", str(tmp_path))
        with patch("api.sources.get_connectors") as mock_gc:
            mock_gc.return_value = {}
            r = _upload(api_client, "whatsapp", b"msg", "chat.txt")

        assert r.status_code == 200
        ts = r.json()["timestamp"]
        # ISO 8601 timestamp
        assert "T" in ts
        assert "Z" in ts or "+" in ts or ts.endswith("00:00")
