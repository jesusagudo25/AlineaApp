import type { Account, Bank } from './api';

// The current API has no separate account-number field. Mask only digits actually
// present in the alias; never invent a bank or suffix and never mutate source data.
export function maskAccountName(name: string): string {
  return name.replace(/\d(?:[\d -]*\d)?/g, sequence => {
    const digits = sequence.replace(/\D/g, '');
    return digits.length > 4 ? `•••• ${digits.slice(-4)}` : sequence;
  });
}
export function accountReference(account: Account, banks: Bank[] = [], allAccounts: Account[] = []): string {
  const label = (row: Account) => [banks.find(bank => bank.id === row.bankId)?.name, maskAccountName(row.name)].filter(Boolean).join(' · ');
  const text = label(account);
  const collisions = allAccounts.filter(row => label(row).toLocaleLowerCase('es') === text.toLocaleLowerCase('es')).sort((a, b) => a.id.localeCompare(b.id));
  return collisions.length > 1 ? `${text} · Cuenta ${collisions.findIndex(row => row.id === account.id) + 1}` : text;
}
