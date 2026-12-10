// Create (once) a devnet key that pays the fee for skip receipts, so a
// brand-new wallet with no devnet SOL can still sign one. Devnet only:
// this key never touches real money. Stored in .devnet-keys/ (gitignored).
//   npm run devnet:sponsor
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Keypair, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { ROOT, loadConfig } from '../server/config.js';
import { connectionFor } from '../server/solana.js';

const dir = join(ROOT, '.devnet-keys');
const file = join(dir, 'sponsor.json');
let kp;
if (existsSync(file)) {
  kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, 'utf8'))));
} else {
  mkdirSync(dir, { recursive: true });
  kp = Keypair.generate();
  writeFileSync(file, JSON.stringify([...kp.secretKey]), { mode: 0o600 });
  console.log('Created a new devnet sponsor key in .devnet-keys/sponsor.json');
}
const cfg = loadConfig();
const conn = connectionFor(cfg.rpcDevnet);
const address = kp.publicKey.toBase58();
let balance = await conn.getBalance(kp.publicKey);
console.log(`Devnet sponsor: ${address}`);
console.log(`Balance: ${balance / LAMPORTS_PER_SOL} devnet SOL`);
if (balance < 0.01 * LAMPORTS_PER_SOL) {
  try {
    const sig = await conn.requestAirdrop(kp.publicKey, LAMPORTS_PER_SOL);
    await conn.confirmTransaction(sig, 'confirmed');
    balance = await conn.getBalance(kp.publicKey);
    console.log(`Airdropped. Balance: ${balance / LAMPORTS_PER_SOL} devnet SOL`);
  } catch {
    console.log('\nThis RPC has no airdrop. Get free devnet SOL for the address above at');
    console.log('  https://faucet.solana.com  (choose Devnet)');
    console.log('Each receipt costs 0.000005 SOL, so 1 devnet SOL covers about 200,000 receipts.');
  }
}
