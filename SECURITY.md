# Security

- The panel only scans folders inside `TALVO_ALLOWED_ROOTS` (real paths);
  anything outside is refused.
- The engine is invoked with an argument array, never through a shell.
- Nothing is ever deleted: quarantine moves files and records each move;
  restore refuses to overwrite an existing original.
- Passwords use scrypt; sessions and reset tokens are stored hashed.
- Payment webhooks require valid Stripe/Mercado Pago signatures.
- Report issues privately to the repository owner.
