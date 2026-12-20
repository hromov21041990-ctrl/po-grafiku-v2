export const passwordHint = 'Пароль должен содержать от 8 до 128 символов, хотя бы одну цифру, одну строчную и одну заглавную латинскую букву.';

const passwordAlphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const hasRequiredCharacters = password => /[0-9]/.test(password) && /[a-z]/.test(password) && /[A-Z]/.test(password);

export function generatePassword() {
  const bytes = new Uint8Array(16);
  let password;
  do {
    crypto.getRandomValues(bytes);
    password = Array.from(bytes, byte => passwordAlphabet[byte % passwordAlphabet.length]).join('');
  } while (!hasRequiredCharacters(password));
  return password;
}

export function validateNewPassword(password) {
  if (password.length < 8 || password.length > 128) {
    throw Error('Пароль должен содержать от 8 до 128 символов.');
  }
  if (!hasRequiredCharacters(password)) {
    throw Error('Пароль должен содержать хотя бы одну цифру, одну строчную и одну заглавную латинскую букву.');
  }
}
