// The Button — checklist parser + rule evaluator.
//
// The checklist changes every round, so instead of hard-coding rules we parse each
// pasted line of the form "<conditions>: <N>s" (with or without "**" and "1." numbering)
// into clauses, and evaluate them against the bomb facts. "Use the first matching rule".

import { discordPlain } from '../../utils/discordText.js';
export const BUTTON_COLORS = ['white', 'blue', 'yellow', 'red', 'green', 'black', 'purple', 'orange'];
export const DEFAULT_LABELS = ['BLUE', 'WHITE', 'RED', 'YELLOW', 'GREEN', 'HOLD', 'PUNCH', 'PRESS', 'ABORT', 'DETONATE', 'TAP', 'PURPLE', 'ORANGE', 'BLACK'];

export const SAMPLE_CHECKLIST = `Defuse 3 buttons in order. The physical color and written label are separate. Ask for both, plus the serial, total modules, non-needy modules, needy modules, and Button modules.

Use the first matching rule. Count from the top each time.

button is white and label says Blue: 3s
there is exactly 1 needy module, button is blue, and label says Hold: 11s
there are at least 2 needy modules, button is yellow, and label says Punch: 3s
rightmost serial digit is odd and button is white: 12s
serial digit sum is odd and label says Punch: 10s
serial repeats a character and button is white: 2s
serial has at least 2 vowels and button is green: 7s
serial has fewer than 2 vowels and label says Green: 4s
total module count is even and button is red: 6s
Otherwise: 7s

Serial: E1ZQGHV1`;

const NUM_WORDS = { zero: 0, no: 0, none: 0, one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const toNum = (t) => (t in NUM_WORDS ? NUM_WORDS[t] : Number(t));
const NUM = '(\\d+|zero|no|none|one|a|an|two|three|four|five|six|seven|eight|nine|ten)';

/**
 * Parse a quantity phrase into a predicate on a number.
 * Handles: odd, even, N, exactly N, at least N, N or more, more/greater than N, over N,
 * fewer/less than N, under N, at most N, N or fewer/less, no/none/zero, a/an/any/some (≥1),
 * divisible by N, a multiple of N.
 */
export function parseQuantity(text) {
  const t = text.trim().toLowerCase().replace(/^(?:is|are|equals?|=)\s+/, '');
  let m;
  if (/^odd\b/.test(t)) return { test: n => Math.abs(n) % 2 === 1, desc: 'odd' };
  if (/^even\b/.test(t)) return { test: n => n % 2 === 0, desc: 'even' };
  if (/^(?:any|some|at least one|a|an)$/.test(t)) return { test: n => n >= 1, desc: '≥ 1' };
  if ((m = t.match(new RegExp(`^(?:divisible by|a multiple of)\\s+${NUM}$`)))) { const k = toNum(m[1]); return { test: n => k !== 0 && n % k === 0, desc: `multiple of ${k}` }; }
  if ((m = t.match(new RegExp(`^(?:at least|no fewer than|no less than|minimum of)\\s+${NUM}$`))) || (m = t.match(new RegExp(`^${NUM}\\s+or\\s+more$`)))) { const k = toNum(m[1]); return { test: n => n >= k, desc: `≥ ${k}` }; }
  if ((m = t.match(new RegExp(`^(?:more than|greater than|over|above|higher than)\\s+${NUM}$`)))) { const k = toNum(m[1]); return { test: n => n > k, desc: `> ${k}` }; }
  if ((m = t.match(new RegExp(`^(?:fewer than|less than|under|below|lower than)\\s+${NUM}$`)))) { const k = toNum(m[1]); return { test: n => n < k, desc: `< ${k}` }; }
  if ((m = t.match(new RegExp(`^(?:at most|no more than|maximum of)\\s+${NUM}$`))) || (m = t.match(new RegExp(`^${NUM}\\s+or\\s+(?:fewer|less)$`)))) { const k = toNum(m[1]); return { test: n => n <= k, desc: `≤ ${k}` }; }
  if ((m = t.match(new RegExp(`^(?:exactly|only|precisely)?\\s*${NUM}$`)))) { const k = toNum(m[1]); return { test: n => n === k, desc: `= ${k}` }; }
  if ((m = t.match(new RegExp(`^not\\s+${NUM}$`)))) { const k = toNum(m[1]); return { test: n => n !== k, desc: `≠ ${k}` }; }
  return null;
}

const serialDigits = (s) => (s.match(/\d/g) || []).map(Number);
const serialVowels = (s) => (s.toUpperCase().match(/[AEIOU]/g) || []).length;
const serialConsonants = (s) => (s.toUpperCase().match(/[B-DF-HJ-NP-TV-Z]/g) || []).length;
const serialLetters = (s) => (s.toUpperCase().match(/[A-Z]/g) || []).length;
const hasRepeat = (s) => { const c = s.toUpperCase().replace(/[^A-Z0-9]/g, ''); return new Set(c).size !== c.length; };

// A kind of serial character that can be counted: "letters", "digits"/"numbers", "vowels", "consonants",
// "odd digits", "even digits"
const SERIAL_KIND = '(odd\\s+(?:digit|number)s?|even\\s+(?:digit|number)s?|vowels?|consonants?|letters?|digits?|numbers?)';
function serialKind(word) {
  const w = word.replace(/\s+/g, ' ').replace(/s$/, '').replace(/number$/, 'digit');
  if (w === 'odd digit') return { name: 'odd digits', count: s => serialDigits(s).filter(d => d % 2 === 1).length };
  if (w === 'even digit') return { name: 'even digits', count: s => serialDigits(s).filter(d => d % 2 === 0).length };
  if (w === 'vowel') return { name: 'vowels', count: serialVowels };
  if (w === 'consonant') return { name: 'consonants', count: serialConsonants };
  if (w === 'letter') return { name: 'letters', count: serialLetters };
  return { name: 'digits', count: s => serialDigits(s).length };
}

const COMPARE = { '≥': (a, b) => a >= b, '≤': (a, b) => a <= b, '>': (a, b) => a > b, '<': (a, b) => a < b, '=': (a, b) => a === b };

// Two kinds of serial character compared with each other:
// "serial has (at least | at most | exactly)? as many letters as digits",
// "serial has (no)? more / fewer / less vowels than consonants",
// "serial has the same number of letters and digits", "there are more letters than digits in the serial"
function serialComparison(t) {
  const body = t.match(/^serial(?:\s+number)?\s+(?:has|contains|includes)\s+(.+)$/)
    || t.match(/^there\s+(?:are|is)\s+(.+?)\s+(?:in|on)\s+(?:the\s+)?serial(?:\s+number)?$/);
  if (!body) return null;
  const s = body[1], K = SERIAL_KIND;
  let m, op, a, b;
  if ((m = s.match(new RegExp(`^(?:(at least|no fewer than|no less than)|(at most|no more than)|exactly|precisely|just)?\\s*as many ${K} as\\s+(?:there are\\s+|it has\\s+)?${K}$`)))) {
    op = m[1] ? '≥' : m[2] ? '≤' : '='; a = m[3]; b = m[4];
  } else if ((m = s.match(new RegExp(`^(no\\s+)?(more|fewer|less)\\s+${K}\\s+than\\s+(?:there are\\s+|it has\\s+)?${K}$`)))) {
    const more = m[2] === 'more';
    op = m[1] ? (more ? '≤' : '≥') : (more ? '>' : '<'); a = m[3]; b = m[4];
  } else if ((m = s.match(new RegExp(`^(?:the\\s+same|an?\\s+equal|equal)\\s+(?:number|count|amount)\\s+of\\s+${K}\\s+(?:and|as)\\s+${K}$`)))) {
    op = '='; a = m[1]; b = m[2];
  } else return null;
  const A = serialKind(a), B = serialKind(b), test = COMPARE[op];
  return {
    kind: 'serial', desc: `serial ${A.name} ${op} ${B.name}`,
    eval: c => (c.serial ? test(A.count(c.serial), B.count(c.serial)) : null)
  };
}

// What a single serial character must be: "a digit", "an even digit", "a letter", "a vowel", "a consonant", "A", "7"
function charTest(what) {
  const w = what.toLowerCase().replace(/^(?:a|an|the)\s+/, '').trim();
  let m;
  if (/^(?:digit|number|numeral)$/.test(w)) return { desc: 'a digit', test: ch => /[0-9]/.test(ch) };
  if (/^letter$/.test(w)) return { desc: 'a letter', test: ch => /[A-Z]/.test(ch) };
  if (/^vowel$/.test(w)) return { desc: 'a vowel', test: ch => /[AEIOU]/.test(ch) };
  if (/^consonant$/.test(w)) return { desc: 'a consonant', test: ch => /[B-DF-HJ-NP-TV-Z]/.test(ch) };
  if ((m = w.match(/^(odd|even)\s+(?:digit|number)$/))) {
    const odd = m[1] === 'odd';
    return { desc: `an ${m[1]} digit`, test: ch => /[0-9]/.test(ch) && (Number(ch) % 2 === 1) === odd };
  }
  if ((m = w.match(/^(?:the\s+)?(?:letter|digit|character|number)?\s*([a-z0-9])$/))) {
    const want = m[1].toUpperCase();
    return { desc: want, test: ch => ch === want };
  }
  return null;
}

// "All characters are unique" and the like → a serial clause, or null when it isn't about that.
// "characters" can only be the serial's (no other part of a module has characters that repeat).
function uniqueCharsClause(t) {
  if (!/\b(?:characters?|chars?|symbols?)\b/.test(t) || /\b(?:label|button|wires?|modules?|words?)\b/.test(t)) return null;
  const rep = /\b(?:repeat\w*|duplicat\w*|twice|more\s+than\s+once|same|identical|shared)\b/.test(t);
  const uni = !rep && /\b(?:unique|distinct|different|once)\b/.test(t);
  if (!rep && !uni) return null;
  const neg = /\b(?:no|not|none|never|nothing|doesnt|dont|isnt|arent|without)\b/.test(t);
  const unique = uni !== neg; // "unique" or "no … repeats"
  return unique
    ? { kind: 'serial', desc: 'serial characters all unique', eval: c => (c.serial ? !hasRepeat(c.serial) : null) }
    : { kind: 'serial', desc: 'serial repeats a character', eval: c => (c.serial ? hasRepeat(c.serial) : null) };
}

// Which bomb fact a "count" subject refers to (order matters: non-needy before needy)
function countSubject(t) {
  if (/non[-\s]?needy/.test(t)) return 'nonNeedy';
  if (/needy/.test(t)) return 'needy';
  if (/button/.test(t)) return 'buttonMods';
  if (/batter/.test(t)) return 'batteries';
  if (/modules?|module count/.test(t)) return 'total';
  return null;
}

export const FACT_LABELS = {
  nonNeedy: 'non-needy modules', needy: 'needy modules', buttonMods: 'Button modules',
  total: 'total modules', batteries: 'batteries'
};

/**
 * Compile one clause (e.g. "label says Punch") into { kind, desc, eval(ctx) → true|false|null }.
 * eval returns null when the needed fact hasn't been entered yet.
 */
export function compileClause(raw) {
  let t = raw.trim().toLowerCase().replace(/[“”"']/g, '').replace(/\.$/, '').replace(/^(?:if|when)\s+/, '').replace(/^the\s+/, '');
  let m;
  if (!t) return null;
  if (/^(?:otherwise|else|default|any other case|in all other cases|none of the above)/.test(t)) {
    return { kind: 'always', desc: 'otherwise', eval: () => true };
  }

  // Label vs colour: "label is a color word matching the button color", "… different from the button color",
  // "label is (not) a color word", "label matches the button color"
  const colorWord = (c) => BUTTON_COLORS.includes(String(c.label || '').toLowerCase());
  if (/^(?:button\s+)?label\b/.test(t) && /colou?r/.test(t)) {
    const differs = /\b(?:different|differs?|not\s+(?:the\s+)?(?:same|match)|doesn'?t\s+match|does\s+not\s+match|other\s+than|mismatch)/.test(t);
    const matches = /\b(?:match(?:es|ing)?|same|equals?|names?\s+the\s+button)/.test(t) && /button/.test(t);
    if (/button/.test(t) && (differs || matches)) {
      // "different from the button color" still needs a colour word (a non-colour label isn't a different colour)
      const needWord = /colou?r\s+word|is\s+a\s+colou?r/.test(t) || differs;
      return {
        kind: 'labelColor', desc: differs ? 'label is a colour ≠ button colour' : 'label = button colour',
        eval: c => {
          if (!c.label || !c.color) return null;
          const same = String(c.label).toLowerCase() === c.color;
          return differs ? (!needWord || colorWord(c)) && !same : same;
        }
      };
    }
    if ((m = t.match(/^(?:button\s+)?label\s+(?:is|says|reads)\s+(not\s+)?(?:a|an|any)\s+colou?r(?:\s+word|\s+name)?$/)) || (m = t.match(/^(?:button\s+)?label\s+(does\s+not|doesn'?t)\s+(?:name|say)\s+a\s+colou?r$/))) {
      const neg = !!m[1];
      return { kind: 'labelColor', desc: neg ? 'label is not a colour word' : 'label is a colour word', eval: c => (c.label ? colorWord(c) !== neg : null) };
    }
  }

  // Physical colour: "button is white", "button is not red", "button colour is blue", "the button is a green one",
  // "button is red or blue"
  if ((m = t.match(/^button(?:'s)?\s+(?:colou?r\s+)?(?:is|=)\s+(not\s+)?(?:a\s+)?(\w+(?:(?:\s*,\s*|\s+or\s+|\s*,\s*or\s+)\w+)*)(?:\s+button)?$/))) {
    const neg = !!m[1], cols = m[2].split(/\s*,\s*(?:or\s+)?|\s+or\s+/).filter(Boolean);
    if (cols.every(col => BUTTON_COLORS.includes(col) || /^\w+$/.test(col))) {
      return { kind: 'color', desc: `button ${neg ? '≠' : '='} ${cols.join(' / ')}`, eval: c => (c.color ? cols.includes(c.color) !== neg : null) };
    }
  }
  if ((m = t.match(/^(\w+)\s+button$/)) && BUTTON_COLORS.includes(m[1])) {
    const col = m[1];
    return { kind: 'color', desc: `button = ${col}`, eval: c => (c.color ? c.color === col : null) };
  }

  // Label: "label says Hold", "label reads Abort", "label is not Press", "label does not say Blue"
  if ((m = t.match(/^(?:button\s+)?(?:label|text|word)\s+(?:(does\s+not|doesnt|doesn't)\s+(?:say|read)|says|reads|is|=)\s+(not\s+)?(.+)$/))) {
    const neg = !!(m[1] || m[2]);
    const words = m[3].trim().toUpperCase().split(/\s*,\s*(?:OR\s+)?|\s+OR\s+/).filter(Boolean);
    const word = words[0];
    return { kind: 'label', word, words, desc: `label ${neg ? '≠' : '='} ${words.join(' / ')}`, eval: c => (c.label ? words.includes(c.label.toUpperCase()) !== neg : null) };
  }

  // Serial digit position: "rightmost serial digit is odd", "last digit of the serial is even", "first serial digit is 5"
  if ((m = t.match(/^(rightmost|last|final|leftmost|first|largest|highest|biggest|smallest|lowest)\s+(?:serial(?:\s+number)?\s+digit|digit\s+(?:of|in)\s+(?:the\s+)?serial(?:\s+number)?)\s+(?:is\s+)?(.+)$/))) {
    const pos = m[1], q = parseQuantity(m[2]);
    if (q) {
      const pick = (d) => (/right|last|final/.test(pos) ? d[d.length - 1] : /left|first/.test(pos) ? d[0] : /large|high|big/.test(pos) ? Math.max(...d) : Math.min(...d));
      return { kind: 'serial', desc: `${pos} serial digit ${q.desc}`, eval: c => { if (!c.serial) return null; const d = serialDigits(c.serial); return d.length ? q.test(pick(d)) : false; } };
    }
  }
  if ((m = t.match(/^serial(?:\s+number)?\s+ends\s+(?:with|in)\s+(?:an?\s+)?(odd|even)(?:\s+(?:digit|number))?$/))) {
    const q = parseQuantity(m[1]);
    return { kind: 'serial', desc: `last serial digit ${q.desc}`, eval: c => { if (!c.serial) return null; const d = serialDigits(c.serial); return d.length ? q.test(d[d.length - 1]) : false; } };
  }

  // First / last character: "serial starts with a digit", "serial ends with a letter",
  // "serial starts with a vowel", "serial begins with an even digit", "first character of the serial is a letter",
  // "serial starts with A"
  if ((m = t.match(/^serial(?:\s+number)?\s+(?:(starts|begins)|(ends))\s+(?:with|in)\s+(.+)$/))
    || (m = t.match(/^(?:(first|leading)|(last|final))\s+(?:character|char|symbol)\s+(?:of|in)\s+(?:the\s+)?serial(?:\s+number)?\s+is\s+(.+)$/))) {
    const first = !!m[1], what = m[3].trim();
    const kindTest = charTest(what);
    if (kindTest) {
      return {
        kind: 'serial', desc: `serial ${first ? 'starts' : 'ends'} with ${kindTest.desc}`,
        eval: c => {
          const s = (c.serial || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (!s) return null;
          return kindTest.test(first ? s[0] : s[s.length - 1]);
        }
      };
    }
  }

  // Digit sum: "serial digit sum is odd", "sum of the serial digits is at least 10"
  if ((m = t.match(/^(?:serial(?:\s+number)?\s+digit\s+sum|sum\s+of\s+(?:the\s+)?(?:serial(?:\s+number)?\s+)?digits(?:\s+(?:in|of)\s+(?:the\s+)?serial(?:\s+number)?)?)\s+(?:is\s+)?(.+)$/))) {
    const q = parseQuantity(m[1]);
    if (q) return { kind: 'serial', desc: `serial digit sum ${q.desc}`, eval: c => (c.serial ? q.test(serialDigits(c.serial).reduce((a, b) => a + b, 0)) : null) };
  }

  // Repeated characters
  if (/^serial(?:\s+number)?\s+(?:repeats\s+(?:a|any)\s+(?:character|letter|digit|symbol)|has\s+(?:a\s+|any\s+)?(?:repeated|repeating|duplicate|duplicated)\s+(?:character|letter|digit|symbol)s?|contains\s+(?:a\s+)?(?:repeated|duplicate)\s+(?:character|letter|digit)s?)$/.test(t)) {
    return { kind: 'serial', desc: 'serial repeats a character', eval: c => (c.serial ? hasRepeat(c.serial) : null) };
  }
  if (/^serial(?:\s+number)?\s+(?:does\s+not|doesnt|doesn't)\s+repeat\s+(?:a|any)\s+(?:character|letter|digit)s?$|^serial(?:\s+number)?\s+has\s+no\s+(?:repeated|repeating|duplicate)\s+(?:character|letter|digit)s?$/.test(t)) {
    return { kind: 'serial', desc: 'serial has no repeats', eval: c => (c.serial ? !hasRepeat(c.serial) : null) };
  }

  // Every character different (2026-12-15, Wires): "all characters are unique", "every character in the
  // serial is different", "no character appears more than once", "no two characters are the same";
  // the other way round: "not all characters are unique", "a character repeats"
  const uq = uniqueCharsClause(t);
  if (uq) return uq;

  // One kind of serial character against another: "serial has at least as many letters as digits",
  // "serial has more vowels than consonants", "there are fewer digits than letters in the serial"
  const cmp = serialComparison(t);
  if (cmp) return cmp;

  // Vowels / consonants / letters / digits: "serial has at least 2 vowels", "serial contains a vowel", "serial has no vowels"
  if ((m = t.match(/^serial(?:\s+number)?\s+(?:has|contains|includes)\s+(.+?)\s+(vowels?|consonants?|letters?|digits?|numbers?)$/))) {
    const q = parseQuantity(m[1]), what = m[2];
    if (q) {
      const fn = /vowel/.test(what) ? serialVowels : /consonant/.test(what) ? serialConsonants : /letter/.test(what) ? serialLetters : (s) => serialDigits(s).length;
      return { kind: 'serial', desc: `serial ${what.replace(/s$/, '')}s ${q.desc}`, eval: c => (c.serial ? q.test(fn(c.serial)) : null) };
    }
  }
  if ((m = t.match(/^serial(?:\s+number)?\s+(?:does\s+not|doesnt|doesn't)\s+(?:have|contain)\s+(?:a|any)\s+vowels?$/))) {
    return { kind: 'serial', desc: 'serial vowels = 0', eval: c => (c.serial ? serialVowels(c.serial) === 0 : null) };
  }
  // "serial contains (the letter|character) X"
  if ((m = t.match(/^serial(?:\s+number)?\s+(?:contains|has|includes)\s+(?:the\s+)?(?:letter|character|digit|number)?\s*([a-z0-9])$/))) {
    const ch = m[1].toUpperCase();
    return { kind: 'serial', desc: `serial contains ${ch}`, eval: c => (c.serial ? c.serial.toUpperCase().includes(ch) : null) };
  }

  // Which button of the module this is (the dots in the screenshot: button 1 of 3 …):
  // "this is button 1 or 3", "this is button 2", "this is not button 1", "this is the first / last button",
  // "button number is odd", "this is an even-numbered button"
  if ((m = t.match(/^(?:this|it)\s+is\s+(not\s+)?(?:the\s+)?(?:button|stage)\s*(?:number\s+|no\.?\s*|#)?(\d+(?:(?:\s*,\s*(?:or\s+)?|\s+or\s+)\d+)*)$/))
    || (m = t.match(/^(?:current\s+)?(?:button|stage)\s*(?:number|#)\s*(?:is\s+)?(not\s+)?(\d+(?:(?:\s*,\s*(?:or\s+)?|\s+or\s+)\d+)*)$/))) {
    const neg = !!m[1], ns = m[2].split(/\s*,\s*(?:or\s+)?|\s+or\s+/).map(Number);
    return { kind: 'stage', desc: `button # ${neg ? '≠' : '='} ${ns.join(' / ')}`, eval: c => (Number.isFinite(c.buttonNum) ? ns.includes(c.buttonNum) !== neg : null) };
  }
  if ((m = t.match(/^(?:this|it)\s+is\s+(not\s+)?(?:the\s+)?(first|second|third|fourth|fifth|last|final)\s+(?:button|stage)$/))) {
    const neg = !!m[1], w = m[2], ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5 };
    return {
      kind: 'stage', desc: `button # ${neg ? '≠' : '='} ${w}`,
      eval: c => {
        if (!Number.isFinite(c.buttonNum)) return null;
        if (w in ORD) return (c.buttonNum === ORD[w]) !== neg;
        return Number.isFinite(c.buttonTotal) ? (c.buttonNum === c.buttonTotal) !== neg : null;
      }
    };
  }
  if ((m = t.match(/^(?:(?:this|it)\s+is\s+(?:an?\s+)?(odd|even)[-\s]numbered\s+(?:button|stage)|(?:the\s+)?(?:button|stage)\s+number\s+is\s+(odd|even))$/))) {
    const q = parseQuantity(m[1] || m[2]);
    return { kind: 'stage', desc: `button # ${q.desc}`, eval: c => (Number.isFinite(c.buttonNum) ? q.test(c.buttonNum) : null) };
  }

  // Module counts: "there is exactly 1 needy module", "there are at least 2 needy modules",
  // "total module count is even", "number of Button modules is 3", "no needy modules",
  // "the bomb has more than 5 modules", "there is an odd number of modules on the bomb"
  if (/\bmodules?\b/.test(t)) t = t.replace(/\b(?:an?\s+)?(odd|even)\s+(?:number|amount|count)\s+of\b/, '$1');
  if ((m = t.match(/^(?:the\s+)?bomb\s+(?:has|contains|holds)\s+(.+?)\s+((?:non[-\s]?needy|needy|button)?\s*modules?)(?:\s+(?:on\s+it|in\s+total|total))?$/))) {
    const q = parseQuantity(m[1]), subj = countSubject(m[2]);
    if (q && subj) return { kind: 'count', fact: subj, desc: `${FACT_LABELS[subj]} ${q.desc}`, eval: c => (Number.isFinite(c[subj]) ? q.test(c[subj]) : null) };
  }
  if ((m = t.match(/^there\s+(?:is|are)\s+(.+?)\s+((?:non[-\s]?needy|needy|button|total|batter\w*)?\s*(?:modules?|batteries|battery)(?:\s+(?:on the bomb|in total))?)$/))
    || (m = t.match(/^(no|zero|exactly\s+\S+|at least\s+\S+|at most\s+\S+|more than\s+\S+|fewer than\s+\S+|less than\s+\S+|\d+|\S+\s+or\s+(?:more|fewer|less))\s+((?:non[-\s]?needy|needy|button|total)\s*modules?)$/))) {
    const q = parseQuantity(m[1]), subj = countSubject(m[2]);
    if (q && subj) return { kind: 'count', fact: subj, desc: `${FACT_LABELS[subj]} ${q.desc}`, eval: c => (Number.isFinite(c[subj]) ? q.test(c[subj]) : null) };
  }
  if ((m = t.match(/^(?:(?:the\s+)?(?:number|count|amount)\s+of\s+)?(.+?)(?:\s+count|\s+total)?\s+is\s+(.+)$/))) {
    const subj = countSubject(m[1]), q = parseQuantity(m[2]);
    if (subj && q) return { kind: 'count', fact: subj, desc: `${FACT_LABELS[subj]} ${q.desc}`, eval: c => (Number.isFinite(c[subj]) ? q.test(c[subj]) : null) };
  }

  return { kind: 'unknown', desc: raw.trim(), eval: () => null, unknown: true };
}

// Split "A, B, and C" / "A and B" into clauses
function splitClauses(cond) {
  const parts = cond
    .split(/\s*,\s*(?:and\s+)?|\s+and\s+/i)
    .map(s => s.trim())
    .filter(Boolean);
  // a list split by its commas ("this is button 1, 2, or 3", "button is red, blue or green") belongs to the clause before
  const out = [];
  for (const p of parts) {
    // "the same number of letters and digits" is one clause, not two
    if (out.length && /(?:same|equal)\s+(?:number|count|amount)\s+of\s+(?:(?:odd|even)\s+)?\w+$/i.test(out[out.length - 1])
      && new RegExp(`^${SERIAL_KIND}(?:\\s+(?:in|on)\\s+(?:the\\s+)?serial(?:\\s+number)?)?$`, 'i').test(p)) {
      out[out.length - 1] += ` and ${p}`;
      continue;
    }
    if (out.length && /^(?:or\s+)?(?:\d+|[a-z]+)$/i.test(p) && /(?:\d|\b(?:is|says|reads)\s+(?:not\s+)?(?:a\s+)?\w+)$/i.test(out[out.length - 1])
      && (/^(?:or\s+)?\d+$/i.test(p) ? /\d$/.test(out[out.length - 1]) : BUTTON_COLORS.includes(p.replace(/^or\s+/i, '').toLowerCase()) || /^or\s+/i.test(p))) {
      out[out.length - 1] += `, ${p}`;
    } else out.push(p);
  }
  return out;
}

const RULE_RE = /^\s*(?:[-*•]\s*)?(?:\(?\d+[.)]\s*)?\**\s*(.+?)\s*\**\s*[:=–—-]+\s*\**\s*(\d+(?:\.\d+)?)\s*\**\s*(?:s|sec|secs|seconds?)\b\**\.?\s*$/i;

/**
 * Parse the pasted checklist.
 * @returns {{ rules: Array<{n, text, seconds, clauses}>, facts: object }}
 *   facts holds anything recognised in "Key: value" lines (serial, module counts).
 */
export function parseChecklist(text) {
  text = discordPlain(text); // a phone copies Discord's **markup** too
  const rules = [];
  const facts = {};
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.replace(/\*\*/g, '').replace(/ /g, ' ').trim();
    if (!line) continue;

    const fm = line.match(/^(serial(?:\s+number)?|total\s+modules?|modules?|non[-\s]?needy(?:\s+modules?)?|needy(?:\s+modules?)?|button\s+modules?|batter(?:y|ies))\s*[:=]\s*([A-Za-z0-9-]+)\s*$/i);
    if (fm) {
      const key = fm[1].toLowerCase();
      const val = fm[2];
      if (/serial/.test(key)) facts.serial = val.toUpperCase();
      else {
        const subj = /^modules?$/.test(key) ? 'total' : countSubject(key);
        if (subj && /^\d+$/.test(val)) facts[subj] = Number(val);
      }
      continue;
    }

    const rm = line.match(RULE_RE);
    if (!rm) continue;
    const cond = rm[1].replace(/^(?:if|when)\s+/i, '');
    const clauses = splitClauses(cond).map(compileClause).filter(Boolean);
    if (!clauses.length) continue;
    rules.push({ n: rules.length + 1, text: cond, seconds: Number(rm[2]), clauses });
  }
  return { rules, facts };
}

/**
 * Evaluate rules in order. A rule matches when every clause is true.
 * Returns per-rule status ('match' | 'no' | 'unknown') and the first match.
 * If an undecidable rule comes before the first match, `blocked` names it.
 */
export function evaluateRules(rules, ctx) {
  const rows = rules.map(r => {
    const vals = r.clauses.map(c => c.eval(ctx));
    let status;
    if (vals.some(v => v === false)) status = 'no';
    else if (vals.every(v => v === true)) status = 'match';
    else status = 'unknown';
    return { ...r, vals, status };
  });
  const firstMatch = rows.find(r => r.status === 'match') || null;
  const blocked = rows.find(r => r.status === 'unknown' && (!firstMatch || r.n < firstMatch.n)) || null;
  return { rows, match: blocked ? null : firstMatch, blocked, candidate: firstMatch };
}

/** Words the label could be: every "label says X" in the checklist + common defaults. */
export function labelVocab(rules) {
  const set = new Set(DEFAULT_LABELS);
  rules.forEach(r => r.clauses.forEach(c => { if (c.kind === 'label') (c.words || [c.word]).forEach(w => w && set.add(w)); }));
  return Array.from(set);
}
