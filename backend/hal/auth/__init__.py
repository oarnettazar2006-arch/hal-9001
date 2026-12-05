"""Sign-in and access levels of the Formation base (O15).

- `passwords`: scrypt hashes from the standard library.
- `sessions`: HMAC-signed session cookie, nothing stored on the server.
- `accounts`: the fictional demo accounts of backend/config/comptes.json.
- `router`: POST /auth/connexion, POST /auth/deconnexion, GET /auth/moi.

A Formation chunk carries a level (1, 2 or 3). A user reads the chunks at or
below their level; the administrator reads everything; without a session,
level 1.
"""
