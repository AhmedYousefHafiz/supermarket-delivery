/**
 * Egyptian mobile numbers -> E.164 (+20 1X XXXXXXXX).
 * Accepts: 01012345678, 1012345678, 201012345678, +201012345678, 00201012345678,
 * spaces/dashes/parentheses and Arabic-Indic digits. Operators: 010, 011, 012, 015.
 */
const E164_EGYPT_MOBILE = /^\+201[0125]\d{8}$/;

const ARABIC_INDIC_ZERO = 0x0660;
const EXTENDED_ARABIC_INDIC_ZERO = 0x06f0;

function toAsciiDigits(value: string): string {
  return value.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(
      code >= EXTENDED_ARABIC_INDIC_ZERO
        ? code - EXTENDED_ARABIC_INDIC_ZERO
        : code - ARABIC_INDIC_ZERO,
    );
  });
}

export function normalizeEgyptianMobile(input: string): string | null {
  let value = toAsciiDigits(input).replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(value)) return null;
  if (value.startsWith('+')) value = value.slice(1);
  if (value.startsWith('0020')) value = value.slice(4);
  else if (value.startsWith('20')) value = value.slice(2);
  else if (value.startsWith('0')) value = value.slice(1);
  const e164 = `+20${value}`;
  return E164_EGYPT_MOBILE.test(e164) ? e164 : null;
}

export const isValidEgyptianE164 = (value: string): boolean => E164_EGYPT_MOBILE.test(value);

/** Masks a number for logs/messages: +20101***5678. */
export const maskMobile = (e164: string): string => `${e164.slice(0, 6)}***${e164.slice(-4)}`;
