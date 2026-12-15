process.env.MFA_ENFORCE_PRIVILEGED = "false";
if (!/^[0-9a-fA-F]{64}$/.test(process.env.MFA_ENCRYPTION_KEY ?? "")) {
  process.env.MFA_ENCRYPTION_KEY =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
}
