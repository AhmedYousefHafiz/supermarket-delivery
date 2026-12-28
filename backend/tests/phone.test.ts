import { describe, expect, it } from 'vitest';
import { isValidEgyptianE164, normalizeEgyptianMobile } from '../src/core/utils/phone.js';

describe('normalizeEgyptianMobile', () => {
  it.each([
    '01012345678',
    '1012345678',
    '201012345678',
    '+201012345678',
    '00201012345678',
    '+20 101 234 5678',
    '010-1234-5678',
    '٠١٠١٢٣٤٥٦٧٨',
  ])('normalizes %s to E.164', (input) => {
    expect(normalizeEgyptianMobile(input)).toBe('+201012345678');
  });

  it.each([
    '011',
    '01312345678',
    '0101234567',
    '010123456789',
    'abc',
    '',
    '+441012345678',
    '02 2555 0100',
  ])('rejects %s', (input) => {
    expect(normalizeEgyptianMobile(input)).toBeNull();
  });

  it('supports all Egyptian mobile operators', () => {
    for (const prefix of ['010', '011', '012', '015']) {
      expect(normalizeEgyptianMobile(`${prefix}12345678`)).toBe(`+20${prefix.slice(1)}12345678`);
    }
  });

  it('validates stored E.164 values', () => {
    expect(isValidEgyptianE164('+201012345678')).toBe(true);
    expect(isValidEgyptianE164('01012345678')).toBe(false);
  });
});
