#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';

const read = file => readFileSync(file, 'utf8');
const en = JSON.parse(read('src/i18n/locales/en.json'));
const ru = JSON.parse(read('src/i18n/locales/ru.json'));
const docs = [
  { file: 'README.md', text: read('README.md'), locale: en, other: 'README.ru.md', guide: 'docs/guide.md' },
  { file: 'README.ru.md', text: read('README.ru.md'), locale: ru, other: 'README.md', guide: 'docs/guide.ru.md' },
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

// Check local navigation between the manuals and their plain EN/RU headings, offline.
function checkLinks(file, text) {
  for (const [, href] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/i.test(href)) continue;
    const [path, anchor] = href.split('#');
    const target = path ? posix.join(posix.dirname(file), path) : file;
    if (target.startsWith('../') || !existsSync(target)) {
      errors.push(`${file}: broken link ${href}`);
    } else if (anchor && target.endsWith('.md')) {
      const titles = read(target).matchAll(/^#{1,6} (.+)$/gm);
      const slugs = Array.from(titles, ([, title]) => title.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-'));
      if (!slugs.includes(anchor)) errors.push(`${file}: missing heading ${href}`);
    }
  }
}

checkLinks('AGENTS.md', read('AGENTS.md'));
for (const { file, text, other, guide } of docs) {
  checkLinks(file, text);
  if (existsSync(guide)) checkLinks(guide, read(guide));
  for (const target of [other, guide]) {
    if (!text.includes(`](${target})`)) errors.push(`${file} must link to ${target}`);
  }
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
