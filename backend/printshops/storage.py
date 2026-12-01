import hashlib
import mimetypes
import os
import re
import uuid
from abc import ABC, abstractmethod
from pathlib import Path

from django.conf import settings
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner
from django.utils.translation import gettext as _


class FileValidationError(ValueError):
    """Raised when an uploaded file fails extension, size, or magic-byte validation."""


class DownloadTokenError(ValueError):
    """Raised when a signed download token is invalid or expired."""


_MAGIC_SIGNATURES = {
    'pdf': (b'%PDF', 'application/pdf'),
    'png': (b'\x89PNG', 'image/png'),
    'jpg': (b'\xff\xd8\xff', 'image/jpeg'),
    'jpeg': (b'\xff\xd8\xff', 'image/jpeg'),
    'docx': (b'PK\x03\x04', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
    'xlsx': (b'PK\x03\x04', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
    'pptx': (b'PK\x03\x04', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'),
    'zip': (b'PK\x03\x04', 'application/zip'),
}

_DOWNLOAD_TOKEN_SALT = 'printshops.file_download'
DEFAULT_DOWNLOAD_TOKEN_MAX_AGE = 300


def sanitize_filename(filename: str) -> str:
    """Sanitize a user-supplied filename to prevent path traversal and unsafe characters."""
    base = os.path.basename(filename or '').strip()
    if not base:
        return 'file'
    stem, ext = os.path.splitext(base)
    safe_stem = re.sub(r'[^A-Za-z0-9._-]+', '_', stem).strip('._')
    safe_ext = re.sub(r'[^A-Za-z0-9.]+', '', ext).lower()
    if not safe_stem:
        safe_stem = 'file'
    return f'{safe_stem[:120]}{safe_ext[:16]}'


def generate_download_token(file_id) -> str:
    """Generate a time-limited signed token for downloading a private order file."""
    signer = TimestampSigner(salt=_DOWNLOAD_TOKEN_SALT)
    return signer.sign(str(file_id))


def verify_download_token(token: str, expected_file_id, max_age: int = DEFAULT_DOWNLOAD_TOKEN_MAX_AGE) -> str:
    """Verify a signed download token and confirm it matches the requested file_id."""
    if not token:
        raise DownloadTokenError(_("Jeton de téléchargement manquant."))
    signer = TimestampSigner(salt=_DOWNLOAD_TOKEN_SALT)
    try:
        signed_file_id = signer.unsign(token, max_age=max_age)
    except SignatureExpired as exc:
        raise DownloadTokenError(_("Le lien de téléchargement a expiré.")) from exc
    except BadSignature as exc:
        raise DownloadTokenError(_("Jeton de téléchargement invalide.")) from exc

    if str(signed_file_id) != str(expected_file_id):
        raise DownloadTokenError(_("Jeton de téléchargement invalide pour ce fichier."))
    return signed_file_id


class PrivateFileStorageBackend(ABC):
    """Abstract storage backend for private print order files."""

    @abstractmethod
    def validate_and_save(self, uploaded_file, shop, order) -> dict:
        """Validate uploaded_file against shop rules, persist it, and return metadata."""

    @abstractmethod
    def open_file(self, stored_path: str):
        """Open a stored private file for binary reading."""

    @abstractmethod
    def delete_file(self, stored_path: str) -> None:
        """Delete a stored private file if it exists."""


class LocalPrivateStorage(PrivateFileStorageBackend):
    """Local filesystem storage backend writing outside public media to PRIVATE_MEDIA_ROOT."""

    def get_root(self) -> Path:
        root = getattr(settings, 'PRIVATE_MEDIA_ROOT', None)
        if not root:
            root = os.path.join(settings.BASE_DIR, 'private_media')
        return Path(root).resolve()

    def _resolve_safe_path(self, relative_path: str) -> Path:
        root = self.get_root()
        target = (root / relative_path).resolve()
        if target != root and root not in target.parents:
            raise FileValidationError(_("Chemin de stockage invalide."))
        return target

    def validate_file(self, uploaded_file, shop) -> tuple[str, str, int, bytes]:
        """Validate extension, size, and magic bytes; return (safe_name, mime_type, size, first_chunk)."""
        raw_name = getattr(uploaded_file, 'name', '') or ''
        safe_name = sanitize_filename(raw_name)
        ext = os.path.splitext(safe_name)[1].lstrip('.').lower()

        accepted = [str(fmt).lstrip('.').lower() for fmt in (shop.accepted_formats or [])]
        if not ext or ext not in accepted:
            raise FileValidationError(
                _("Format de fichier non accepté : .%(ext)s.") % {'ext': ext or '?'}
            )

        size = getattr(uploaded_file, 'size', None)
        if size is None:
            uploaded_file.seek(0, os.SEEK_END)
            size = uploaded_file.tell()
            uploaded_file.seek(0)

        max_bytes = int(shop.max_file_size_mb) * 1024 * 1024
        if size <= 0:
            raise FileValidationError(_("Le fichier est vide."))
        if size > max_bytes:
            raise FileValidationError(
                _("Le fichier dépasse la taille maximale autorisée (%(max_mb)s Mo).")
                % {'max_mb': shop.max_file_size_mb}
            )

        uploaded_file.seek(0)
        header = uploaded_file.read(16)
        uploaded_file.seek(0)

        expected_sig = _MAGIC_SIGNATURES.get(ext)
        if expected_sig:
            magic_bytes, mime_type = expected_sig
            if not header.startswith(magic_bytes):
                raise FileValidationError(
                    _("Le contenu du fichier ne correspond pas au format .%(ext)s déclaré.")
                    % {'ext': ext}
                )
        else:
            mime_type = mimetypes.guess_type(safe_name)[0] or 'application/octet-stream'

        return safe_name, mime_type, int(size), header

    def validate_and_save(self, uploaded_file, shop, order) -> dict:
        safe_name, mime_type, size, _ = self.validate_file(uploaded_file, shop)
        relative_path = os.path.join(
            'orders',
            str(shop.id),
            str(order.id),
            f'{uuid.uuid4().hex}_{safe_name}',
        )
        dest_path = self._resolve_safe_path(relative_path)
        dest_path.parent.mkdir(parents=True, exist_ok=True)

        hasher = hashlib.sha256()
        uploaded_file.seek(0)
        with open(dest_path, 'wb') as out:
            for chunk in uploaded_file.chunks():
                hasher.update(chunk)
                out.write(chunk)

        return {
            'original_name': os.path.basename(getattr(uploaded_file, 'name', '') or safe_name)[:255],
            'stored_path': relative_path,
            'mime_type': mime_type,
            'size_bytes': size,
            'sha256': hasher.hexdigest(),
        }

    def open_file(self, stored_path: str):
        target = self._resolve_safe_path(stored_path)
        if not target.is_file():
            raise FileNotFoundError(_("Fichier introuvable sur le serveur."))
        return open(target, 'rb')

    def delete_file(self, stored_path: str) -> None:
        try:
            target = self._resolve_safe_path(stored_path)
            if target.is_file():
                target.unlink()
        except OSError:
            pass


default_private_storage = LocalPrivateStorage()
