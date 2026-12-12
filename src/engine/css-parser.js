const SAFE_PROPERTIES = new Set([
  "color", "background-color", "font-size", "font-weight",
  "font-family", "font-style", "text-align", "text-decoration",
  "margin", "margin-top", "margin-bottom", "padding", "padding-left",
  "padding-right", "display", "width", "max-width", "border",
  "border-radius", "line-height"
]);

const MAX_CSS_CHARS = 256 * 1024;
const MAX_CSS_RULES = 128;
const MAX_SELECTORS_PER_RULE = 16;
const MAX_DECLARATIONS_PER_RULE = 20;
const MAX_SELECTOR_LENGTH = 128;
const MAX_VALUE_LENGTH = 256;
const MAX_DIMENSION_BY_PROPERTY = Object.freeze({
  "font-size": 96,
  margin: 512,
  "margin-top": 512,
  "margin-bottom": 512,
  padding: 256,
  "padding-left": 256,
  "padding-right": 256,
  width: 4096,
  "max-width": 4096,
  border: 64,
  "border-radius": 128,
  "line-height": 256
});

function hasOversizedDimension(property, value) {
  const maximum = MAX_DIMENSION_BY_PROPERTY[property];
  if (maximum === undefined) return false;

  const dimensions = value.matchAll(/(?:^|[\s,])(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(?:px|em|rem|%|vh|vw)?(?=$|[\s,])/gi);
  for (const dimension of dimensions) {
    const number = Number(dimension[1]);
    if (!Number.isFinite(number) || Math.abs(number) > maximum) return true;
  }
  return false;
}

function compileSelector(selector) {
  if (typeof selector !== "string" || selector.length > MAX_SELECTOR_LENGTH) return null;
  const simple = selector.split(/\s+|>/).filter(Boolean).at(-1);
  if (!simple) return null;

  const tagMatch = simple.match(/^[a-zA-Z][\w-]*/);
  const idMatch = simple.match(/#([\w-]+)/);
  const classes = [...simple.matchAll(/\.([\w-]+)/g)].map((match) => match[1]);

  if (!tagMatch && !idMatch && classes.length === 0) return null;
  return {
    tag: tagMatch ? tagMatch[0].toLowerCase() : null,
    id: idMatch ? idMatch[1] : null,
    classes
  };
}

function matches(node, selector) {
  if (!selector || node.tagName === "#text") return false;
  if (selector.tag && node.tagName !== selector.tag) return false;
  if (selector.id && node.attributes.id !== selector.id) return false;
  if (selector.classes.length) {
    const own = (node.attributes.class || "").split(/\s+/);
    if (selector.classes.some((name) => !own.includes(name))) return false;
  }
  return true;
}

export function parseCSS(source) {
  const css = String(source ?? "").slice(0, MAX_CSS_CHARS);
  const rules = [];
  const rulePattern = /([^{}]+)\{([^{}]*)\}/g;
  let match;

  while (rules.length < MAX_CSS_RULES && (match = rulePattern.exec(css))) {
    const selectors = match[1]
      .split(",")
      .slice(0, MAX_SELECTORS_PER_RULE)
      .map((selector) => selector.trim())
      .map((selector) => ({ source: selector, compiled: compileSelector(selector) }))
      .filter((selector) => selector.compiled);

    if (!selectors.length) continue;

    const declarations = Object.create(null);
    for (const part of match[2].split(";").slice(0, MAX_DECLARATIONS_PER_RULE)) {
      const separator = part.indexOf(":");
      if (separator < 1) continue;

      const property = part.slice(0, separator).trim().toLowerCase();
      const value = part.slice(separator + 1).trim();
      if (!SAFE_PROPERTIES.has(property) || !value ||
          value.length > MAX_VALUE_LENGTH ||
          /[<>\\]|url\s*\(|expression\s*\(|var\s*\(|calc\s*\(|min\s*\(|max\s*\(|clamp\s*\(|attr\s*\(|@import|behavior\s*:|-moz-binding|image-set\s*\(|paint\s*\(/i.test(value) ||
          hasOversizedDimension(property, value)) {
        continue;
      }
      declarations[property] = value;
    }

    if (Object.keys(declarations).length) {
      for (const selector of selectors) {
        rules.push({ selector: selector.compiled, declarations });
        if (rules.length >= MAX_CSS_RULES) break;
      }
    }
  }

  return rules;
}

export function applyStyles(root, rules) {
  const safeRules = Array.isArray(rules) ? rules.slice(0, MAX_CSS_RULES) : [];
  const walk = (node) => {
    node.computedStyle = Object.create(null);
    for (const rule of safeRules) {
      if (matches(node, rule.selector)) {
        Object.assign(node.computedStyle, rule.declarations);
      }
    }
    (node.children || []).forEach(walk);
  };
  walk(root);
  return root;
}
