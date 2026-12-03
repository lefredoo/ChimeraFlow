"""
Per-source file upload: POST /api/v1/sources/{source}/upload

Replaces the data file of a source (connector reads from DATA_DIR) with an
uploaded one, then invalidates the connector health cache.
"""
import logging
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, File, Request, UploadFile
from fastapi.concurrency import run_in_threadpool

from api.errors import SOURCE_FILE_TOO_LARGE, SOURCE_INVALID_EXTENSION, SOURCE_NOT_FOUND, api_error
from api.rate_limit import limiter, mutation_limit
from config import DATA_DIR

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/sources", tags=["sources"])

# Source → (expected extension, canonical filename in DATA_DIR)
_SOURCE_FILES: dict[str, tuple[str, str]] = {
    "excel":    (".xlsx", "tarifs_fournisseurs.xlsx"),
    "access":   (".mdb",  "STOCK_ZOBO.mdb"),
    "whatsapp": (".txt",  "commandes_clients.txt"),
    "momo":     (".csv",  "momo_transactions.csv"),
}

UPLOAD_MAX_BYTES = 10 * 1024 * 1024  # 10 MB


@router.post("/{source}/upload")
@limiter.limit(mutation_limit)
async def upload_source_file(
    source: str,
    request: Request,
    file: UploadFile = File(...),
) -> dict:
    """
    Replace the data file of a source with an uploaded one.

    Security:
    - Auth required (attached at router level in main.py)
    - Rate limited per IP (mutation_limit, same as other mutations)
    - Extension validated against the expected type for the source
    - Size capped at 10 MB
    - Written to DATA_DIR only; path is derived from the canonical filename,
      never from the uploaded filename (no path traversal)

    Args:
        source: Source name (excel, access, whatsapp, momo).
        request: Incoming request (required by the rate limiter).
        file: Uploaded file (multipart form field "file").

    Returns:
        Upload confirmation: source, canonical filename, size in bytes, timestamp.
    """
    if source not in _SOURCE_FILES:
        raise api_error(404, SOURCE_NOT_FOUND, "Source not found")

    expected_ext, canonical_name = _SOURCE_FILES[source]

    # Validate extension (case-insensitive, against the original filename only)
    filename = file.filename or ""
    if not filename.lower().endswith(expected_ext):
        raise api_error(
            400,
            SOURCE_INVALID_EXTENSION,
            f"Expected a {expected_ext} file for source '{source}'",
        )

    # Read entirely and check size before writing
    content = await file.read()
    if len(content) > UPLOAD_MAX_BYTES:
        raise api_error(413, SOURCE_FILE_TOO_LARGE, "File exceeds the 10 MB limit")

    # Write to DATA_DIR using the canonical filename (overwrite existing demo file)
    dest = Path(DATA_DIR) / canonical_name
    await run_in_threadpool(dest.write_bytes, content)

    # Invalidate the connector health cache by running health_check on the new file.
    # Import deferred to avoid circular dependency with sources.py at module load time.
    from api.sources import _off_loop, get_connectors  # noqa: PLC0415
    connectors = get_connectors()
    if source in connectors:
        try:
            await _off_loop(connectors[source].health_check)
        except Exception:  # noqa: BLE001
            logger.warning("health_check after upload failed for source %s", source)

    logger.info(
        "Uploaded %s for source %s (%d bytes)",
        canonical_name,
        source,
        len(content),
    )

    return {
        "source": source,
        "filename": canonical_name,
        "size_bytes": len(content),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
