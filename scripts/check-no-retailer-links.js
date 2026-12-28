#!/usr/bin/env node
/**
 * Fail if the National Braai Index grows a retailer product link again.
 *
 * The basket is a citation, not a shop. public/data/braai-index.json may
 * name the shelf read in plain text. It may not carry a product url.
 *
 * Buying-guide pages may carry clearly disclosed affiliate links.
 * Every other public page, the index JSON, and the /braai-index/ pages
 * stay free of retailer URLs and hosts.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const publicDir = path.join(root, 'public');
const indexPath = path.join(publicDir, 'data', 'braai-index.json');

const RETAILER_HOSTS = [
  'checkers.co.za',
  'sixty60.co.za',
  'shoprite.co.za',
  'pnp.co.za',
  'picknpay.co.za',
  'woolworths.co.za',
  'takealot.com',
  'makro.co.za',
  'game.co.za',
  'spar.co.za',
  'foodloversmarket.co.za',
  'clicks.co.za',
  'dischem.co.za',
  'usave.co.za',
  'boxer.co.za',
  'massmart.co.za',
  'amazon.co.za',
  'amazon.com',
  'amzn.to'
];

const LINK_KEYS = new Set([
  'url',
  'href',
  'link',
  'product_url',
  'producturl',
  'productUrl'
]);

const TEXT_EXT = new Set([
  '.html', '.js', '.json', '.txt', '.xml', '.css', '.webmanifest', '.svg', '.md'
]);

const INDEX_PAGES = [
  'public/braai-index/index.html',
  'public/af/braai-index/index.html',
  'public/zu/braai-index/index.html',
  'public/index.html',
  'public/app/app.js'
];

const BUYING_GUIDE_PAGES = new Set([
  'public/gear/index.html',
  'public/gear/braai-rooster/index.html',
  'public/potjie/index.html',
  'public/recipes/braaibroodjies/index.html'
]);

const INDEX_STRICT_FILES = new Set([
  'public/data/braai-index.json',
  'public/braai-index/index.html',
  'public/af/braai-index/index.html',
  'public/zu/braai-index/index.html'
]);

const errors = [];

function rel(file) {
  return path.relative(root, file).split(path.sep).join('/');
}

function retailerHits(text) {
  const hits = [];
  const lower = String(text).toLowerCase();
  for (const host of RETAILER_HOSTS) {
    if (lower.includes(host)) hits.push('host ' + host);
  }
  if (lower.includes('checkers%2eco%2eza')) hits.push('percent-encoded checkers.co.za URL');
  if (/href\s*=\s*["'][^"']*checkers\.co\.za/i.test(text)) hits.push('checkers.co.za href');
  if (/https?:\/\/(?:www\.)?checkers\.co\.za/i.test(text)) hits.push('checkers.co.za URL');
  return hits;
}

function hasAffiliateDisclosure(text) {
  return /affiliate/i.test(text) && /disclos/i.test(text);
}

function walk(dir, acc) {
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const file = path.join(dir, name);
    const stat = fs.statSync(file);
    if (stat.isDirectory()) walk(file, acc);
    else acc.push(file);
  }
  return acc;
}

function scriptBodies(html) {
  const bodies = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = re.exec(html))) {
    const attrs = match[1] || '';
    if (/type\s*=\s*["']application\/ld\+json["']/i.test(attrs)) continue;
    bodies.push(match[2]);
  }
  return bodies;
}

const files = walk(publicDir, []);
const extraRoots = [path.join(root, 'scripts')];
for (const dir of extraRoots) {
  if (!fs.existsSync(dir)) continue;
  for (const file of walk(dir, [])) {
    if (path.resolve(file) === path.resolve(__filename)) continue;
    files.push(file);
  }
}

for (const file of files) {
  if (!TEXT_EXT.has(path.extname(file).toLowerCase())) continue;
  const text = fs.readFileSync(file, 'utf8');
  const hits = retailerHits(text);
  if (!hits.length) continue;
  const page = rel(file);
  if (INDEX_STRICT_FILES.has(page) || page.indexOf('/braai-index/') !== -1) {
    for (const hit of hits) {
      errors.push(page + ' contains retailer ' + hit + ' (braai-index stays free of retailer links)');
    }
    continue;
  }
  if (BUYING_GUIDE_PAGES.has(page)) {
    if (!hasAffiliateDisclosure(text)) {
      errors.push(page + ' has a retailer link without a clear affiliate disclosure');
    }
    continue;
  }
  for (const hit of hits) {
    errors.push(page + ' contains retailer ' + hit);
  }
}

const probes = [
  '<a href="https://www.checkers.co.za/product/boerewors">wors</a>',
  'https://checkers.co.za/c/meat',
  'href="https://checkers.co.za/All-Departments/Food"',
  'see checkers%2Eco%2Eza/product'
];
probes.forEach(function (probe) {
  if (!retailerHits(probe).length) {
    errors.push('detector missed a checkers.co.za href/URL probe');
  }
});

let data;
try {
  data = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
} catch (err) {
  errors.push('public/data/braai-index.json is not valid JSON: ' + err.message);
}

function walkJson(node, trail) {
  if (Array.isArray(node)) {
    node.forEach(function (value, i) {
      walkJson(value, trail + '[' + i + ']');
    });
    return;
  }
  if (node && typeof node === 'object') {
    Object.keys(node).forEach(function (key) {
      if (LINK_KEYS.has(key) || LINK_KEYS.has(key.toLowerCase())) {
        errors.push('public/data/braai-index.json has link field ' + trail + '.' + key);
      }
      walkJson(node[key], trail ? trail + '.' + key : key);
    });
    return;
  }
  if (typeof node === 'string' && /https?:\/\//i.test(node)) {
    errors.push('public/data/braai-index.json has a URL at ' + trail);
  }
}

if (data) {
  walkJson(data, '');
  if (typeof data.source !== 'string' || !data.source.trim()) {
    errors.push('public/data/braai-index.json needs a plain-text source note');
  } else if (/https?:\/\//i.test(data.source)) {
    errors.push('public/data/braai-index.json source note must not be a URL');
  } else if (!/shelf read/i.test(data.source)) {
    errors.push('public/data/braai-index.json source note must stay a shelf read, not a shop link');
  }
}

for (const page of INDEX_PAGES) {
  const file = path.join(root, page);
  if (!fs.existsSync(file)) {
    errors.push(page + ' is missing');
    continue;
  }
  const text = fs.readFileSync(file, 'utf8');
  const scripts = page.endsWith('.js') ? [text] : scriptBodies(text);
  const joined = scripts.join('\n');
  if (/\bit\.url\b|\bitem\.url\b|\bproduct_url\b/.test(joined)) {
    errors.push(page + ' renders a basket item from a url field');
  }
  if (page.indexOf('braai-index/index.html') !== -1 && /<a\b/i.test(joined)) {
    errors.push(page + ' basket script builds an anchor; basket lines must stay plain text');
  }
}

if (errors.length) {
  console.error('Retailer-link check failed:');
  errors.forEach(function (line) { console.error(' - ' + line); });
  process.exit(1);
}

console.log('Retailer-link check passed (' + files.length + ' public files, no undisclosed product urls).');
