export const billIssuers = ['mustak', 'mushahid', 'mujahid'] as const;
export type Issuer = (typeof billIssuers)[number];
export type MustakTemplateIssuer = 'mustak' | 'mujahid';

export function isBillIssuer(value: unknown): value is Issuer {
  return billIssuers.some((issuer) => issuer === value);
}

export const issuerLabels = {
  mustak: 'Mustak',
  mushahid: 'Mushahid',
  mujahid: 'Mujahid',
} satisfies Record<Issuer, string>;
