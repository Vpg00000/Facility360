# Security baseline

- Never commit credentials, API keys, private keys or production connection strings.
- Use managed secrets in hosted environments.
- Enforce server-side authorization on every protected operation.
- Verify tenant membership for every tenant-scoped request.
- Use MFA for privileged accounts before production.
- Rate-limit authentication and public endpoints.
- Store uploaded files privately and serve them using short-lived signed URLs.
- Verify payment webhook signatures and make webhook processing idempotent.
- Log security-relevant events without logging passwords, tokens or sensitive payment data.
- Back up production data and regularly test restoration.
- Complete privacy, retention and applicable Indian data-protection reviews before launch.
