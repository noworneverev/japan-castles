import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const [cmd = 'dev', ...rest] = process.argv.slice(2);
const nextBin = require.resolve('next/dist/bin/next');

const env = { ...process.env };
const args = [nextBin, cmd, ...rest];

// Detect if native SWC binary is blocked (e.g. Windows Application Control) and fall back cleanly to SWC WASM + webpack
if (process.platform === 'win32' && !env.NEXT_TEST_WASM_DIR) {
  try {
    require('@next/swc-win32-x64-msvc');
  } catch {
    env.NEXT_TEST_WASM_DIR = path.resolve(process.cwd(), 'node_modules', '@next', 'swc-wasm-nodejs');
    if ((cmd === 'dev' || cmd === 'build') && !args.includes('--webpack') && !args.includes('--turbopack')) {
      args.push('--webpack');
    }
  }
}

const child = spawn(process.execPath, args, {
  stdio: 'inherit',
  env,
});

child.on('exit', (code) => process.exit(code ?? 0));
