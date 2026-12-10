// Reads settings from the environment (and .env if present).
// Keys never leave this process: the extension and web pages only ever see
// the answers, never the keys.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function loadConfig(env = process.env) {
  const envPath = join(ROOT, '.env');
  if (env === process.env && existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
  const pick = (...names) => names.map((n) => env[n]).find((v) => v && v.trim())?.trim() || '';
  const helius = pick('HELIUS_API_KEY');
  return {
    port: Number(pick('PORT') || 8787),
    host: pick('HOST') || '127.0.0.1',
    coingeckoKey: pick('COINGECKO_API_KEY', 'COINGECKO_PRO_API_KEY', 'COINGECKO_DEMO_API_KEY', 'CG_API_KEY', 'COINGECKO_KEY'),
    coingeckoPlan: pick('COINGECKO_PLAN') || (env.COINGECKO_DEMO_API_KEY ? 'demo' : ''),
    jupiterKey: pick('JUPITER_API_KEY', 'JUP_API_KEY'),
    rpcDevnet: pick('SOLANA_RPC_DEVNET', 'DEVNET_RPC_URL') ||
      (helius ? `https://devnet.helius-rpc.com/?api-key=${helius}` : 'https://api.devnet.solana.com'),
    rpcMainnet: pick('SOLANA_RPC_MAINNET', 'SOLANA_RPC_URL', 'RPC_URL', 'MAINNET_RPC_URL') ||
      (helius ? `https://mainnet.helius-rpc.com/?api-key=${helius}` : 'https://api.mainnet-beta.solana.com'),
    allowMainnet: /^(1|true|yes)$/i.test(pick('ALLOW_MAINNET')),
    devnetSponsor: pick('DEVNET_SPONSOR_SECRET'),
  };
}
