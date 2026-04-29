const allowedAuditEvents = new Set([
  "signup_attempt",
  "signup_success",
  "login_success",
  "login_failed",
  "token_refreshed",
  "logout",
  "admin_login_success",
  "admin_action",
  "mfa_otp_sent",
  "mfa_verified",
  "suspicious_activity",
]);

export const auditLog = (event, details = {}) => {
  if (!allowedAuditEvents.has(event)) {
    return;
  }

  const payload = {
    event,
    at: new Date().toISOString(),
    ...details,
  };

  console.info("[AUDIT]", JSON.stringify(payload));
};
