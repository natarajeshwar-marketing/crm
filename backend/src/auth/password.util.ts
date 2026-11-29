import * as bcrypt from "bcryptjs"

const SALT_ROUNDS = 10

/**
 * Hash a plain text password using bcrypt with salt rounds = 10.
 */
export async function hashPassword(plainText: string): Promise<string> {
  return bcrypt.hash(plainText, SALT_ROUNDS)
}

/**
 * Compare plain text password against hashed password.
 * Supports backward-compatibility fallback for unhashed legacy records.
 */
export async function comparePassword(plainText: string, hashedOrPlain: string): Promise<boolean> {
  if (!plainText || !hashedOrPlain) return false

  // If already a bcrypt hash (starts with $2a$, $2b$, or $2y$)
  if (/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(hashedOrPlain)) {
    return bcrypt.compare(plainText, hashedOrPlain)
  }

  // Fallback for plain text during migration
  return plainText === hashedOrPlain
}
