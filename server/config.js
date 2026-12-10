// Reads settings from the environment (and .env if present).
// Keys never leave this process: the extension and web pages only ever see
// the answers, never the keys.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** A pro-api.* base URL means a Pro/Analyst key; any other CoinGecko host means Demo. */
export function planFromBaseUrl(url) {
  if (!url) return '';
  try { return new URL(url).hostname.startsWith('pro-api.') ? 'pro' : 'demo'; } catch { return ''; }
}

export function loadConfig(env = process.env) {
  const envPath = join(ROOT, '.env');
  if (env === process.env && existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
  const pick = (...names) => names.map((n) => env[n]).find((v) => v && v.trim())?.trim() || '';
  const helius = pick('HELIUS_API_KEY');
  const any = pick('SOLANA_RPC_URL', 'RPC_URL');
  // A Helius mainnet URL has a devnet twin on the same key.
  const heliusDevnet = /^https:\/\/mainnet\.helius-rpc\.com\//.test(any) ? any.replace('://mainnet.', '://devnet.') : '';
  return {
    port: Number(pick('PORT') || 8787),
    host: pick('HOST') || '127.0.0.1',
    coingeckoKey: pick('COINGECKO_API_KEY', 'COINGECKO_PRO_API_KEY', 'COINGECKO_DEMO_API_KEY', 'CG_API_KEY', 'COINGECKO_KEY'),
    coingeckoPlan: planFromBaseUrl(pick('COINGECKO_BASE_URL')) || pick('COINGECKO_PLAN') || (env.COINGECKO_DEMO_API_KEY ? 'demo' : ''),
    jupiterKey: pick('JUPITER_API_KEY', 'JUP_API_KEY'),
    rpcDevnet: pick('SOLANA_RPC_DEVNET', 'DEVNET_RPC_URL') || heliusDevnet ||
      (helius ? `https://devnet.helius-rpc.com/?api-key=${helius}` : 'https://api.devnet.solana.com'),
    // A generic SOLANA_RPC_URL may point at either cluster; the server asks
    // its genesis hash at startup and uses it for the cluster it serves.
    rpcAny: any,
    rpcMainnet: pick('SOLANA_RPC_MAINNET', 'MAINNET_RPC_URL') ||
      (helius ? `https://mainnet.helius-rpc.com/?api-key=${helius}` : 'https://api.mainnet-beta.solana.com'),
    allowMainnet: /^(1|true|yes)$/i.test(pick('ALLOW_MAINNET')),
    devnetSponsor: pick('DEVNET_SPONSOR_SECRET'),
  };
}
