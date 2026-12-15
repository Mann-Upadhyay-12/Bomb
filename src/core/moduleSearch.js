// Trie-based module finder for quick prefix/partial module lookup in ModeRouter

function normalize(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9#]+/g, ' ')
    .trim();
}

function tokenizeTab(tab) {
  const rawSources = [tab.name, tab.label, tab.id];
  const tokens = new Set();
  for (const src of rawSources) {
    const norm = normalize(src);
    if (!norm) continue;
    tokens.add(norm);
    tokens.add(norm.replace(/\s+/g, ''));
    const words = norm.split(' ');
    for (let i = 0; i < words.length; i++) {
      if (words[i]) {
        tokens.add(words[i]);
        // Suffix phrases starting at word i (e.g., "on first", "wire placement")
        if (i > 0) {
          tokens.add(words.slice(i).join(' '));
          tokens.add(words.slice(i).join(''));
        }
      }
    }
  }
  return Array.from(tokens);
}

export class ModuleTrie {
  constructor(tabs = []) {
    this.root = { children: new Map(), items: new Set() };
    this.tabs = [];
    for (const tab of tabs) {
      if (!tab || !tab.isImplemented) continue;
      this.insert(tab);
    }
  }

  insert(tab) {
    this.tabs.push(tab);
    for (const token of tokenizeTab(tab)) {
      let node = this.root;
      for (const ch of token) {
        let next = node.children.get(ch);
        if (!next) {
          next = { children: new Map(), items: new Set() };
          node.children.set(ch, next);
        }
        node = next;
        node.items.add(tab);
      }
    }
  }

  search(query) {
    const norm = normalize(query);
    if (!norm) return this.tabs;
    const collapsed = norm.replace(/\s+/g, '');

    // 0. Exact match on name, id, or label (e.g. "wires" shouldn't be blocked by "Complex Wires")
    const exact = this.tabs.filter(tab => {
      const nName = normalize(tab.name);
      const nId = normalize(tab.id);
      const nLabel = normalize(tab.label);
      return nName === norm || nName.replace(/\s+/g, '') === collapsed
        || nId === norm || nId === collapsed
        || nLabel === norm;
    });
    if (exact.length > 0) return exact;

    // 1. Try exact/prefix lookup on the normalized query (with spaces)
    const direct = this.#lookupPrefix(norm);
    if (direct.length > 0) return direct;

    // 2. Try collapsed query without spaces (e.g. "wire p" -> "wirep", "wireseq")
    if (collapsed !== norm) {
      const collapsedHits = this.#lookupPrefix(collapsed);
      if (collapsedHits.length > 0) return collapsedHits;
    }

    // 3. Multi-word intersection: every space-separated word must prefix-match
    const parts = norm.split(' ').filter(Boolean);
    if (parts.length > 1) {
      let common = null;
      for (const part of parts) {
        const hits = new Set(this.#lookupPrefix(part));
        common = common === null
          ? hits
          : new Set([...common].filter(t => hits.has(t)));
      }
      if (common && common.size > 0) return Array.from(common);
    }

    // 4. Fallback substring match across normalized name/label/id
    return this.tabs.filter(tab => {
      const hay = `${normalize(tab.name)} ${normalize(tab.label)} ${normalize(tab.id)}`;
      return hay.includes(norm) || hay.replace(/\s+/g, '').includes(collapsed);
    });
  }

  #lookupPrefix(prefix) {
    let node = this.root;
    for (const ch of prefix) {
      node = node.children.get(ch);
      if (!node) return [];
    }
    return Array.from(node.items);
  }
}
