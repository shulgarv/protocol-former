#!/usr/bin/env node
import { checkThirdPartyNotices, generateReadableNotices } from './third-party-notices.mjs';

try {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--write') {
    generateReadableNotices();
    console.log('Generated THIRD-PARTY-NOTICES.md from reviewed sources.');
  } else if (args.length === 0) {
    const result = checkThirdPartyNotices();
    console.log(`Third-party notices verified in main.js: ${result.packages.join(', ')}; SHA-256 ${result.bundleSha256}`);
  } else {
    throw new Error('Unknown options; use no arguments to check or --write to generate readable notices');
  }
} catch (error) {
  console.error(`Third-party notices check failed: ${error.message}`);
  process.exitCode = 1;
}
