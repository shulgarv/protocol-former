// Donation addresses shown in Settings. A typo can irreversibly misdirect funds.
// Verify any change independently; src/__tests__/donate/wallets.test.ts pins the exact strings.

interface DonateWallet {
  readonly name: string;
  readonly networks?: readonly string[];
  readonly address: string;
}

export const DONATE_WALLETS: ReadonlyArray<DonateWallet> = [
  {
    name: 'EVM',
    networks: ['Ethereum', 'Linea', 'Base', 'Arbitrum', 'BNB Chain', 'Polygon'],
    address: '0x0B528dAF919516899617C536ec26D2d5ab7fB02A',
  },
  {
    name: 'Bitcoin',
    address: 'bc1qqexgw3dfv6hgu682syufm02d7rfs6myllfmhh7',
  },
  {
    name: 'Solana',
    address: 'HenUEuxAADZqAb7AT6GXL5mz9VNqx6akzwf9w84wNpUA',
  },
  {
    name: 'Tron',
    address: 'TPBbBauXk56obAiQMSKzMQgsnUiea12hAB',
  },
];

// Phase 84 (I18N-01): user-facing strings moved to src/i18n/locales/*.json.
// Consumers should use plugin.i18n.t('donate.invitation') etc.