export function toCentimos(amountAoa: number): number {
  if (!Number.isFinite(amountAoa) || amountAoa < 0) {
    throw new Error('Valor em Kwanzas inválido.');
  }
  return Math.round(amountAoa * 100);
}

export function fromCentimos(centimos: number): number {
  if (!Number.isFinite(centimos) || centimos < 0) {
    throw new Error('Valor em cêntimos inválido.');
  }
  return Math.round(centimos) / 100;
}

export function formatKwanza(amountAoa: number): string {
  const safe = fromCentimos(toCentimos(amountAoa));
  const formatted = new Intl.NumberFormat('pt-AO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(safe);
  return `${formatted} Kz`;
}

export function validateAngolanIban(rawIban: string): { valid: boolean; normalized?: string; error?: string } {
  const normalized = rawIban.replace(/\s+/g, '').toUpperCase();
  if (!/^AO06\d{21}$/.test(normalized)) {
    return { valid: false, error: 'IBAN angolano deve começar por AO06 seguido de 21 dígitos.' };
  }
  return { valid: true, normalized };
}
