#!/usr/bin/env node
// Fails the deploy if the Index title, description, Open Graph text, or
// WebPage JSON-LD description drift from public/data/braai-index.json.
// Complete weeks use the family total. Incomplete weeks (total_zar null,
// complete false) use honest wording and never invent a family total.
// Also checks the weekly signup, the press line, the partner slot, and
// that the static basket lines match the JSON — including incomplete
// weeks and missing prices, which stay gaps and never invent a price.
//
// Weekly refresh:
//   node scripts/check-index-meta.js --print
//   node scripts/check-index-meta.js --write
//   node scripts/check-index-meta.js

'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dash = '\u2014';

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  if (i === -1) return null;
  return process.argv[i + 1] || null;
}

const dataPath = path.resolve(argValue('--data') || path.join(root, 'public/data/braai-index.json'));
const pagesRoot = path.resolve(argValue('--pages-root') || root);
const doPrint = process.argv.includes('--print');
const doWrite = process.argv.includes('--write');

function money(n) {
  return 'R' + Number(n).toFixed(2);
}

function finite(n) {
  return n != null && n !== '' && Number.isFinite(Number(n));
}

function readIndex(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function familyTotal(data) {
  const family = data.variants && data.variants.family ? data.variants.family.total_zar : null;
  if (finite(family)) return Number(family);
  if (finite(data.total_zar)) return Number(data.total_zar);
  return null;
}

function incompleteFigure(data) {
  if (finite(data.total_excluding_rolls_zar)) {
    return { amount: Number(data.total_excluding_rolls_zar), kind: 'rolls' };
  }
  if (finite(data.total_excluding_salt_zar)) {
    return { amount: Number(data.total_excluding_salt_zar), kind: 'salt' };
  }
  const familyConfirmed = data.variants && data.variants.family ? data.variants.family.confirmed_zar : null;
  if (finite(familyConfirmed)) return { amount: Number(familyConfirmed), kind: 'confirmed' };
  if (finite(data.confirmed_zar)) return { amount: Number(data.confirmed_zar), kind: 'confirmed' };
  return null;
}

function exclPhrase(kind, lang) {
  if (kind === 'rolls') {
    if (lang === 'af') return 'sonder rolletjies';
    if (lang === 'zu') return 'ngaphandle kwama-rolls';
    return 'excluding rolls';
  }
  if (kind === 'salt') {
    if (lang === 'af') return 'sonder braaisout';
    if (lang === 'zu') return 'ngaphandle kosawoti we-braai';
    return 'excluding braai salt';
  }
  return '';
}

function expectedMeta(data) {
  const week = data.week_label;
  if (!week) {
    throw new Error('braai-index.json is missing week_label');
  }

  const family = familyTotal(data);
  const complete = !!(data.complete && family != null);
  const figure = complete ? null : incompleteFigure(data);

  function page(lang, file, line, press, completeBits, incompleteBits) {
    if (complete) {
      const rand = money(family);
      return {
        file: file,
        lang: lang,
        title: completeBits.title(rand, week),
        ogTitle: completeBits.ogTitle(rand, week),
        description: completeBits.description(rand, week),
        painted: rand,
        weekLine: completeBits.weekLine(week),
        line: line,
        press: press,
      };
    }

    const rand = figure ? money(figure.amount) : null;
    const excl = figure ? exclPhrase(figure.kind, lang) : '';
    const shown = rand ? (excl ? rand + ' ' + excl : rand) : null;
    return {
      file: file,
      lang: lang,
      title: incompleteBits.title(shown, week),
      ogTitle: incompleteBits.ogTitle(shown, week),
      description: incompleteBits.description(shown, week),
      painted: shown || 'R\u2014',
      weekLine: incompleteBits.weekLine(week),
      line: line,
      press: press,
    };
  }

  return {
    week: week,
    complete: complete,
    familyTotal: complete ? money(family) : null,
    pages: [
      page(
        'en',
        'public/braai-index/index.html',
        'One email a week with the latest published Index. Free. Unsubscribe any time.',
        'For press and data requests:',
        {
          title: (rand, week) => `National Braai Index ${dash} latest published family fire ${rand} (${week}) | braai.co.za`,
          ogTitle: (rand, week) => `National Braai Index ${dash} latest published family fire ${rand} (${week})`,
          description: (rand, week) => `Latest published family Saturday braai: ${rand} for the week of ${week}. Meat, fire, sides, extras and a cooldrink, from confirmed public prices. Not a shop.`,
          weekLine: (week) => `${week} \u00b7 basket v2, complete`,
        },
        {
          title: (shown, week) => shown
            ? `National Braai Index ${dash} latest published confirmed lines ${shown} (${week}) | braai.co.za`
            : `National Braai Index ${dash} latest published family fire incomplete (${week}) | braai.co.za`,
          ogTitle: (shown, week) => shown
            ? `National Braai Index ${dash} latest published confirmed lines ${shown} (${week})`
            : `National Braai Index ${dash} latest published family fire incomplete (${week})`,
          description: (shown, week) => shown
            ? `Latest published week of ${week}: family total not published. Confirmed lines ${shown}. Meat, fire, sides, extras and a cooldrink, from confirmed public prices. Not a shop.`
            : `Latest published week of ${week}: family total not published. A missing basket line stays a gap. Not a shop.`,
          weekLine: (week) => `${week} \u00b7 basket v2, incomplete`,
        }
      ),
      page(
        'af',
        'public/af/braai-index/index.html',
        'Een e-pos \u2019n week met die jongste gepubliseerde indeks. Gratis. Teken enige tyd uit.',
        'Vir pers- en datanavrae:',
        {
          title: (rand, week) => `Nasionale Braai-indeks ${dash} jongste gepubliseerde gesinsbraai ${rand} (${week}) | braai.co.za`,
          ogTitle: (rand, week) => `Nasionale Braai-indeks ${dash} jongste gepubliseerde gesinsbraai ${rand} (${week})`,
          description: (rand, week) => `Jongste gepubliseerde gesinsbraai: ${rand} vir die week ${week}. Vleis, vuur, bykosse, ekstras en koeldrank, uit bevestigde openbare pryse. Nie \u2019n winkel nie.`,
          weekLine: (week) => `${week} \u00b7 mandjie v2, volledig`,
        },
        {
          title: (shown, week) => shown
            ? `Nasionale Braai-indeks ${dash} jongste gepubliseerde bevestigde lyne ${shown} (${week}) | braai.co.za`
            : `Nasionale Braai-indeks ${dash} jongste gepubliseerde gesinsbraai onvolledig (${week}) | braai.co.za`,
          ogTitle: (shown, week) => shown
            ? `Nasionale Braai-indeks ${dash} jongste gepubliseerde bevestigde lyne ${shown} (${week})`
            : `Nasionale Braai-indeks ${dash} jongste gepubliseerde gesinsbraai onvolledig (${week})`,
          description: (shown, week) => shown
            ? `Jongste gepubliseerde week ${week}: gesinstotaal nie gepubliseer nie. Bevestigde lyne ${shown}. Vleis, vuur, bykosse, ekstras en koeldrank, uit bevestigde openbare pryse. Nie \u2019n winkel nie.`
            : `Jongste gepubliseerde week ${week}: gesinstotaal nie gepubliseer nie. \u2019n Ontbrekende mandjielyn bly \u2019n gaping. Nie \u2019n winkel nie.`,
          weekLine: (week) => `${week} \u00b7 mandjie v2, onvolledig`,
        }
      ),
      page(
        'zu',
        'public/zu/braai-index/index.html',
        'I-imeyili eyodwa ngeviki nge-Index eshicilelwe kamuva. Mahhala. Ungazikhipha noma nini.',
        'Ngezicelo zabezindaba nedatha:',
        {
          title: (rand, week) => `I-Braai Index Kazwelonke ${dash} umlilo womndeni owashicilelwa kamuva ${rand} (${week}) | braai.co.za`,
          ogTitle: (rand, week) => `I-Braai Index Kazwelonke ${dash} umlilo womndeni owashicilelwa kamuva ${rand} (${week})`,
          description: (rand, week) => `Umlilo womndeni owashicilelwa kamuva: ${rand} ngeviki lika-${week}. Inyama, umlilo, okuhambisana, okungeziwe nokuphuzwayo, ngezintengo zomphakathi eziqinisekisiwe. Akusona isitolo.`,
          weekLine: (week) => `${week} \u00b7 umgqomu v2, ophelele`,
        },
        {
          title: (shown, week) => shown
            ? `I-Braai Index Kazwelonke ${dash} imigqa eqinisekisiwe eyashicilelwa kamuva ${shown} (${week}) | braai.co.za`
            : `I-Braai Index Kazwelonke ${dash} umlilo womndeni owashicilelwa kamuva awuphelele (${week}) | braai.co.za`,
          ogTitle: (shown, week) => shown
            ? `I-Braai Index Kazwelonke ${dash} imigqa eqinisekisiwe eyashicilelwa kamuva ${shown} (${week})`
            : `I-Braai Index Kazwelonke ${dash} umlilo womndeni owashicilelwa kamuva awuphelele (${week})`,
          description: (shown, week) => shown
            ? `Iviki elishicilelwe kamuva lika-${week}: inani lomndeni alishicilelwanga. Imigqa eqinisekisiwe ${shown}. Inyama, umlilo, okuhambisana, okungeziwe nokuphuzwayo, ngezintengo zomphakathi eziqinisekisiwe. Akusona isitolo.`
            : `Iviki elishicilelwe kamuva lika-${week}: inani lomndeni alishicilelwanga. Umugqa olahlekile uhlala uyisikhala. Akusona isitolo.`,
          weekLine: (week) => `${week} \u00b7 umgqomu v2, awuphelele`,
        }
      ),
    ],
  };
}

function encodeAttr(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;');
}

function decode(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function attr(html, key, value) {
  const re = new RegExp('<meta\\s[^>]*\\b' + key + '="' + value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[^>]*>', 'i');
  const tag = html.match(re);
  if (!tag) return null;
  const content = tag[0].match(/\bcontent="([^"]*)"/);
  return content ? decode(content[1]) : null;
}

function setAttr(html, key, value, content) {
  const re = new RegExp('(<meta\\s[^>]*\\b' + key + '="' + value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[^>]*\\bcontent=")([^"]*)(")', 'i');
  if (!re.test(html)) throw new Error('missing meta ' + key + '=' + value);
  return html.replace(re, '$1' + encodeAttr(content) + '$3');
}

function webPageDescription(html) {
  const blocks = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) || [];
  for (const block of blocks) {
    const raw = block.replace(/^<script type="application\/ld\+json">/, '').replace(/<\/script>$/, '');
    let parsed;
    try { parsed = JSON.parse(raw); } catch (err) {
      throw new Error('JSON-LD did not parse: ' + err.message);
    }
    if (parsed && parsed['@type'] === 'WebPage') return parsed.description || '';
  }
  return null;
}

function setWebPageDescription(html, description) {
  return html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, function (block, raw) {
    let parsed;
    try { parsed = JSON.parse(raw); } catch (err) {
      return block;
    }
    if (!parsed || parsed['@type'] !== 'WebPage') return block;
    parsed.description = description;
    const pad = raw.startsWith('\n') ? '\n' : '';
    return '<script type="application/ld+json">' + pad + JSON.stringify(parsed) + (pad ? '\n' : '') + '</script>';
  });
}

function elementText(html, id) {
  const re = new RegExp('id="' + id + '"[^>]*>([^<]*)');
  const m = html.match(re);
  return m ? decode(m[1].trim()) : null;
}

function setElementText(html, id, text) {
  const re = new RegExp('(id="' + id + '"[^>]*>)([^<]*)');
  if (!re.test(html)) throw new Error('missing element #' + id);
  return html.replace(re, '$1' + text);
}

function htmlEsc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

const BASKET_I18N = {
  en: {
    gap: 'Gap',
    cite: 'Citation:',
    sections: null,
  },
  af: {
    gap: 'Gaping',
    cite: 'Bron:',
    sections: { Meat: 'Vleis', Fire: 'Vuur', Sides: 'Bykosse', Extras: 'Ekstras', Drinks: 'Drankies' },
  },
  zu: {
    gap: 'Isikhala',
    cite: 'Umthombo:',
    sections: { Meat: 'Inyama', Fire: 'Umlilo', Sides: 'Okuhambisana', Extras: 'Okungeziwe', Drinks: 'Okuphuzwayo' },
  },
};

function sectionLabel(sec, lang) {
  const map = BASKET_I18N[lang] && BASKET_I18N[lang].sections;
  return (map && map[sec]) || sec;
}

function pricedZar(n) {
  if (n === null || typeof n === 'undefined' || n === '') return null;
  if (!Number.isFinite(Number(n))) return null;
  return money(n);
}

function basketLinesHtml(data, lang) {
  const i18n = BASKET_I18N[lang] || BASKET_I18N.en;
  const bySection = {};
  (data.items || []).forEach(function (it) {
    const sec = it.section || 'Basket';
    (bySection[sec] = bySection[sec] || []).push(it);
  });
  const order = (data.sections && data.sections.length) ? data.sections : Object.keys(bySection);
  return order.map(function (sec) {
    const items = bySection[sec] || [];
    if (!items.length) return '';
    return '<li class="idx-sec"><strong>' + htmlEsc(sectionLabel(sec, lang)) + '</strong></li>' + items.map(function (it) {
      const priceVal = pricedZar(it.zar);
      const price = priceVal == null
        ? '<span class="idx-gap-flag">' + htmlEsc(i18n.gap) + '</span>'
        : '<b>' + htmlEsc(priceVal) + '</b>' + (it.qty ? '<span class="idx-per"> / ' + htmlEsc(it.qty) + '</span>' : '');
      let cite = '';
      if (priceVal != null && it.store) {
        const shelf = 'Checkers Sixty60 shelf read, ' + (data.as_of_range || it.as_of || '');
        cite = '<span class="idx-cite">' + htmlEsc(i18n.cite) + ' ' + htmlEsc(shelf) + '</span>';
      }
      let extra = it.product ? '<span class="idx-cite">' + htmlEsc(it.product) + '</span>' : '';
      if (it.gap) extra += '<span class="idx-cite">' + htmlEsc(it.gap) + '</span>';
      if (it.note) extra += '<span class="idx-cite">' + htmlEsc(it.note) + '</span>';
      return '<li><div class="idx-line-top"><span>' + htmlEsc(it.name) + '</span>' + price + '</div>' + cite + extra + '</li>';
    }).join('');
  }).join('');
}

function idxLinesInner(html) {
  const m = html.match(/<ul class="idx-lines" id="idxLines">([\s\S]*?)<\/ul>/);
  return m ? m[1] : null;
}

function setIdxLines(html, inner) {
  const re = /<ul class="idx-lines" id="idxLines">[\s\S]*?<\/ul>/;
  if (!re.test(html)) throw new Error('missing #idxLines');
  return html.replace(re, '<ul class="idx-lines" id="idxLines">' + inner + '</ul>');
}

function writePage(file, page, data) {
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<title>[^<]*<\/title>/, '<title>' + page.title + '</title>');
  html = setAttr(html, 'name', 'description', page.description);
  html = setAttr(html, 'property', 'og:title', page.ogTitle);
  html = setAttr(html, 'property', 'og:description', page.description);
  html = setAttr(html, 'name', 'twitter:title', page.ogTitle);
  html = setAttr(html, 'name', 'twitter:description', page.description);
  html = setWebPageDescription(html, page.description);
  html = setElementText(html, 'idxRand', page.painted);
  html = setElementText(html, 'idxWeek', page.weekLine);
  html = setIdxLines(html, basketLinesHtml(data, page.lang));
  fs.writeFileSync(file, html);
}

function incompleteBasketFixture() {
  return {
    as_of_range: '10 December 2026',
    sections: ['Meat', 'Sides'],
    items: [
      { section: 'Meat', name: 'Boerewors', product: 'Championship Boerewors', qty: '1 kg', zar: 110, store: 'Checkers Sixty60 (online)' },
      { section: 'Sides', name: 'Braai rolls', product: 'SASKO Regular White Rolls 6 Pack', qty: '6 pack', zar: null, store: 'Checkers Sixty60 (online)', note: 'Not found on the shelf. No substitute.' },
    ],
  };
}

function assertIncompleteBasketRenderer() {
  const fixture = incompleteBasketFixture();
  for (const lang of ['en', 'af', 'zu']) {
    const html = basketLinesHtml(fixture, lang);
    const gapWord = BASKET_I18N[lang].gap;
    if (!html.includes(gapWord)) {
      throw new Error('incomplete basket renderer did not mark a missing price as a gap (' + lang + ')');
    }
    if (!html.includes('R110.00')) {
      throw new Error('incomplete basket renderer dropped a confirmed price (' + lang + ')');
    }
    if (/Braai rolls[\s\S]*R\d/.test(html)) {
      throw new Error('incomplete basket renderer invented a price for a missing line (' + lang + ')');
    }
    if (/<a\b/i.test(html)) {
      throw new Error('basket renderer wrote an anchor; basket lines must stay plain text');
    }
  }
}

function printMeta(meta) {
  for (const page of meta.pages) {
    console.log(page.file);
    console.log('  title: ' + page.title);
    console.log('  description: ' + page.description);
    console.log('  og:title: ' + page.ogTitle);
    console.log('  painted: ' + page.painted);
  }
}

let data;
try {
  data = readIndex(dataPath);
} catch (err) {
  console.error('::error::' + dataPath + ' is not valid JSON: ' + err.message);
  process.exit(1);
}

let meta;
try {
  meta = expectedMeta(data);
} catch (err) {
  console.error('::error::' + err.message);
  process.exit(1);
}

if (doPrint) {
  printMeta(meta);
  if (!doWrite) process.exit(0);
}

if (doWrite) {
  for (const page of meta.pages) {
    writePage(path.join(pagesRoot, page.file), page, data);
  }
  console.log('Wrote Index metadata for ' + meta.week + (meta.complete ? ' ' + meta.familyTotal : ' incomplete'));
}

try {
  assertIncompleteBasketRenderer();
} catch (err) {
  console.error('::error::' + err.message);
  process.exit(1);
}

const stale = ['this week'];
let failed = false;

function fail(msg) {
  failed = true;
  console.error('::error::' + msg);
}

for (const page of meta.pages) {
  const file = path.join(pagesRoot, page.file);
  const html = fs.readFileSync(file, 'utf8');
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  let description;
  let ld;
  try {
    description = attr(html, 'name', 'description');
    ld = webPageDescription(html);
  } catch (err) {
    fail(page.file + ' ' + err.message);
    continue;
  }
  const ogTitle = attr(html, 'property', 'og:title');
  const ogDescription = attr(html, 'property', 'og:description');
  const twTitle = attr(html, 'name', 'twitter:title');
  const twDescription = attr(html, 'name', 'twitter:description');
  const fields = {
    title: title,
    description: description,
    'og:title': ogTitle,
    'og:description': ogDescription,
    'twitter:title': twTitle,
    'twitter:description': twDescription,
    'json-ld description': ld,
  };

  const expect = {
    title: page.title,
    description: page.description,
    'og:title': page.ogTitle,
    'og:description': page.description,
    'twitter:title': page.ogTitle,
    'twitter:description': page.description,
    'json-ld description': page.description,
  };

  for (const [name, actual] of Object.entries(fields)) {
    if (actual == null) {
      fail(page.file + ' is missing ' + name);
      continue;
    }
    if (actual !== expect[name]) {
      fail(page.file + ' ' + name + ' does not match braai-index.json\n  expected: ' + expect[name] + '\n  actual:   ' + actual);
    }
    const hay = actual.toLowerCase();
    for (const needle of stale) {
      if (hay.includes(needle.toLowerCase())) {
        fail(page.file + ' ' + name + ' still says "' + needle + '"');
      }
    }
    if (!meta.complete && /family (total|braai|fire) R\d/i.test(actual)) {
      fail(page.file + ' ' + name + ' invents a family total on an incomplete week');
    }
  }

  if (!html.includes('action="/api/subscribe"')) fail(page.file + ' form does not post to /api/subscribe');
  if (!html.includes('name="hp"')) fail(page.file + ' signup form is missing the honeypot');
  if (!html.includes('name="email"')) fail(page.file + ' signup form is missing the email field');
  if (!html.includes(page.line)) fail(page.file + ' is missing the weekly Index line');
  if (!html.includes(page.press)) fail(page.file + ' is missing the press line');
  if (!html.includes('id="idxPartner"')) fail(page.file + ' is missing the partner slot');
  if (!html.includes('mailto:lekker@braai.co.za?subject=Braai%20Index%20weekly')) {
    fail(page.file + ' is missing the mailto fallback (subject Braai Index weekly)');
  }
  if (!html.includes('href="mailto:lekker@braai.co.za"')) fail(page.file + ' press mailto is missing');
  const retailerHost = ['checkers', 'co', 'za'].join('.');
  if (html.toLowerCase().includes(retailerHost)) fail(page.file + ' contains a retailer host link');
  if (/meatmasters/i.test(html)) fail(page.file + ' mentions Meatmasters');

  const painted = elementText(html, 'idxRand');
  if (painted !== page.painted) {
    fail(page.file + ' visible total is ' + painted + ', expected ' + page.painted);
  }
  const weekLine = elementText(html, 'idxWeek') || '';
  if (!weekLine.includes(meta.week)) fail(page.file + ' visible week line does not include ' + meta.week);

  const expectedBasket = basketLinesHtml(data, page.lang);
  const actualBasket = idxLinesInner(html);
  if (actualBasket == null) {
    fail(page.file + ' is missing the static basket list #idxLines');
  } else if (actualBasket !== expectedBasket) {
    fail(page.file + ' static basket does not match braai-index.json');
  }
  if (actualBasket && /<a\b/i.test(actualBasket)) {
    fail(page.file + ' static basket contains an anchor; basket lines must stay plain text');
  }
  if (!meta.complete) {
    const missing = (data.items || []).filter(function (it) { return pricedZar(it.zar) == null; });
    for (const it of missing) {
      const gapWord = BASKET_I18N[page.lang].gap;
      if (actualBasket && actualBasket.includes(htmlEsc(it.name)) && !actualBasket.includes(gapWord)) {
        fail(page.file + ' missing price for ' + it.name + ' is not marked as a gap');
      }
    }
  }
}

const thanks = [
  'public/braai-index/thanks/index.html',
  'public/af/braai-index/thanks/index.html',
  'public/zu/braai-index/thanks/index.html',
];
for (const file of thanks) {
  const full = path.join(pagesRoot, file);
  if (!fs.existsSync(full)) continue;
  const html = fs.readFileSync(full, 'utf8');
  if (!/noindex/i.test(html)) fail(file + ' must be noindex');
  if (/this week/i.test(html)) fail(file + ' says "this week"');
  if (/meatmasters/i.test(html)) fail(file + ' mentions Meatmasters');
}

if (failed) process.exit(1);
if (!doPrint && !doWrite) {
  console.log('Index meta matches ' + meta.week + ' ' + (meta.complete ? meta.familyTotal : 'incomplete'));
} else if (doWrite) {
  console.log('Index meta matches ' + meta.week + ' ' + (meta.complete ? meta.familyTotal : 'incomplete'));
}
