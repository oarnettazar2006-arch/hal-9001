"""Password hashes with scrypt, from the Python standard library (O15).

Format: ``scrypt$<n>$<r>$<p>$<salt base64>$<hash base64>``. The relay of the
replay mode (frontend/app/api/_lib/session.ts) checks the same format with
Node's crypto.scrypt, so the demo accounts work without the Python server.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import os

SCHEME = "scrypt"
# 2**14 x 8 x 1: about 50 ms and 16 MB per check on a laptop.
COST_N = 2**14
BLOCK_R = 8
PARALLEL_P = 1
KEY_BYTES = 32
MAX_MEMORY = 64 * 1024 * 1024


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.scrypt(
        password.encode(), salt=salt, n=COST_N, r=BLOCK_R, p=PARALLEL_P, dklen=KEY_BYTES, maxmem=MAX_MEMORY
    )
    return "$".join(
        (SCHEME, str(COST_N), str(BLOCK_R), str(PARALLEL_P), base64.b64encode(salt).decode(), base64.b64encode(digest).decode())
    )


def verify_password(password: str, encoded: str) -> bool:
    """Constant-time check. A malformed hash never matches."""

    try:
        scheme, n, r, p, salt, expected = encoded.split("$")
        if scheme != SCHEME:
            return False
        wanted = base64.b64decode(expected, validate=True)
        digest = hashlib.scrypt(
            password.encode(),
            salt=base64.b64decode(salt, validate=True),
            n=int(n),
            r=int(r),
            p=int(p),
            dklen=len(wanted),
            maxmem=MAX_MEMORY,
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(digest, wanted)


def main() -> None:
    """Prints the hash of a password typed on the keyboard (never echoed)."""

    import getpass

    print(hash_password(getpass.getpass("Mot de passe : ")))


if __name__ == "__main__":
    main()
