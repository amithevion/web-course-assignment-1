/** bcrypt ignores everything after 72 bytes, so longer passwords are refused (not truncated). */
export const MAX_PASSWORD_BYTES = 72;
export const MAX_PASSWORD_CHARACTERS = 72;
export const MIN_PASSWORD_CHARACTERS = 8;

export const PASSWORD_LENGTH_MESSAGE =
  'Password must be 8 to 72 characters (72 bytes at most), with a letter and a digit.';

export function exceedsPasswordBytes(password: string): boolean {
  return Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES;
}
