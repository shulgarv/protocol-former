#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8');
const en = JSON.parse(read('src/i18n/locales/en.json'));
const ru = JSON.parse(read('src/i18n/locales/ru.json'));
const docs = [
  { file: 'README.md', text: read('README.md'), locale: en, other: 'README.ru.md' },
  { file: 'README.ru.md', text: read('README.ru.md'), locale: ru, other: 'README.md' },
];
const errors = [];

function localeKeys(messages, prefix = '') {
  return Object.entries(messages).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? localeKeys(value, path) : [path];
  });
}

const enKeys = new Set(localeKeys(en));
const ruKeys = new Set(localeKeys(ru));
for (const [source, other, file] of [[enKeys, ruKeys, 'ru.json'], [ruKeys, enKeys, 'en.json']]) {
  const missing = [...source].filter(key => !other.has(key));
  if (missing.length) errors.push(`${file} is missing: ${missing.join(', ')}`);
}

for (const { file, text, other } of docs) {
  if (!text.includes(`](${other})`)) errors.push(`${file} must link to ${other}`);
  for (const asset of ['main.js', 'styles.css', 'manifest.json']) {
    if (!text.includes(asset)) errors.push(`${file} must mention release asset ${asset}`);
  }
}

const main = read('src/main.ts');
const registrations = main.match(/this\.addCommand\s*\(/g) ?? [];
const commands = [...main.matchAll(/this\.addCommand\s*\(\{\s*id:\s*'([^']+)',\s*name:\s*(?:'([^']+)'|this\.i18n\.t\('([^']+)'\))\s*,/g)];
if (!commands.length || commands.length !== registrations.length) {
  errors.push(`Extracted ${commands.length} command names for ${registrations.length} registrations in src/main.ts; check the command name extractor.`);
} else {
  for (const [, id, literal, key] of commands) {
    for (const { file, text, locale } of docs) {
      const name = key ? key.split('.').reduce((value, part) => value?.[part], locale) : literal;
      if (typeof name !== 'string' || !name.trim()) errors.push(`${file}: cannot resolve command ${id} (${key})`);
      else if (!text.includes(name)) errors.push(`${file} must mention command "${name}"`);
    }
  }
}

if (errors.length) {
  console.error(`Consistency check failed:\n- ${errors.join('\n- ')}`);
  process.exitCode = 1;
} else {
  console.log(`Consistency check passed: ${enKeys.size} locale keys, ${commands.length} commands documented in EN/RU.`);
}
