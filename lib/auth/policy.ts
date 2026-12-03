// Account security settings in one place

export const SESSION_COOKIE = "sb_session";
export const SESSION_DAYS = 30;

export const VERIFY_EMAIL_TOKEN_HOURS = 24;
export const RESET_PASSWORD_TOKEN_MINUTES = 60;
export const RESEND_COOLDOWN_SECONDS = 60;

// 5 failed sign-ins within 15 minutes locks the account until the oldest of them is 15 minutes old
export const LOCKOUT_ATTEMPTS = 5;
export const LOCKOUT_WINDOW_MINUTES = 15;

// Two-step sign-in: on a device that is not trusted, the right password leads to an emailed 6-digit code.
// The code works for 10 minutes and for 5 tries; the person may then trust the device for 90 days.
export const SIGN_IN_COOKIE = "sb_signin";
export const SIGN_IN_CODE_MINUTES = 10;
export const SIGN_IN_CODE_ATTEMPTS = 5;
export const DEVICE_COOKIE = "sb_device";
export const TRUSTED_DEVICE_DAYS = 90;

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 72;        // bcrypt ignores anything longer
