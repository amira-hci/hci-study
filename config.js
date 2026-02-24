// Public Configuration - No secret keys here!
export const CONFIG = {
  STUDY_PREFIX: 'HCI2025',
  ADMIN_USERNAME: 'SILAB@2026',
  ADMIN_PASSWORD_HASH: '7f8c4e9d2a1b3f6e8d5c7a9e4b2f1d8c6a3e5b7d9f4e2c8a1b6d3e7f9c5a4b8d'
};

export function hashPassword(password) {
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    const char = password.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  const hashHex = Math.abs(hash).toString(16).padStart(32, '0');
  return hashHex + password.length.toString(16);
}

export function verifyPassword(input) {
  return hashPassword(input) === CONFIG.ADMIN_PASSWORD_HASH;
}
