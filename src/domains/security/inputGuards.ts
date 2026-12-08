/**
 * Guards de segurança e validação estrita de entradas para os domínios da KONECTA.
 * Previne payloads malformados, URLs inseguras e identificadores inválidos.
 */

export interface ValidationResult<T = string> {
  valid: boolean;
  value?: T;
  error?: string;
}

const KEY_PATTERN = /^[a-z][a-z0-9_.-]{2,79}$/;
const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/;

export function sanitizeTextInput(raw: unknown, maxLength = 500): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function validateModuleKey(raw: unknown): ValidationResult<string> {
  const clean = sanitizeTextInput(raw, 80).toLowerCase();
  if (!clean) {
    return { valid: false, error: 'A chave do módulo (module_key) é obrigatória.' };
  }
  if (!KEY_PATTERN.test(clean)) {
    return {
      valid: false,
      error: 'module_key deve começar por letra minúscula e conter apenas [a-z0-9_.-] (3 a 80 caracteres).'
    };
  }
  return { valid: true, value: clean };
}

export function validateFeatureKey(raw: unknown): ValidationResult<string> {
  const clean = sanitizeTextInput(raw, 80).toLowerCase();
  if (!clean) {
    return { valid: false, error: 'A chave da funcionalidade (feature_key) é obrigatória.' };
  }
  if (!KEY_PATTERN.test(clean)) {
    return {
      valid: false,
      error: 'feature_key deve começar por letra minúscula e conter apenas [a-z0-9_.-] (3 a 80 caracteres).'
    };
  }
  return { valid: true, value: clean };
}

export function validateSemver(raw: unknown): ValidationResult<string> {
  const clean = sanitizeTextInput(raw, 32);
  if (!clean || !SEMVER_PATTERN.test(clean)) {
    return { valid: false, error: 'A versão deve seguir o formato SemVer (ex: 1.0.0).' };
  }
  return { valid: true, value: clean };
}

export function isSafeHttpsUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizePriority(raw: unknown, min = 0, max = 100): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, Math.round(num)));
}
