const MAX_TREE_DEPTH = 256;
const MAX_TREE_NODES = 20000;
const MAX_TOKEN_COUNT = 250000;
const MAX_ATTRIBUTES_PER_TAG = 128;
const MAX_ATTRIBUTE_NAME_LENGTH = 128;
const MAX_ATTRIBUTE_VALUE_LENGTH = 8192;

function findTagEnd(input, start) {
  let quote = "";
  for (let index = start; index < input.length; index += 1) {
    const character = input[index];
    if (quote) {
      if (character === quote) quote = "";
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === ">") {
      return index;
    }
  }
  return -1;
}

function* tokenizeHTML(input) {
  let cursor = 0;
  while (cursor < input.length) {
    if (input[cursor] !== "<") {
      const next = input.indexOf("<", cursor);
      const end = next < 0 ? input.length : next;
      yield input.slice(cursor, end);
      cursor = end;
      continue;
    }

    if (input.startsWith("<!--", cursor)) {
      const end = input.indexOf("-->", cursor + 4);
      const stop = end < 0 ? input.length : end + 3;
      yield input.slice(cursor, stop);
      cursor = stop;
      continue;
    }

    if (input.startsWith("<!", cursor) || input.startsWith("<?", cursor)) {
      const end = findTagEnd(input, cursor + 2);
      if (end < 0) {
        yield input.slice(cursor);
        return;
      }
      yield input.slice(cursor, end + 1);
      cursor = end + 1;
      continue;
    }

    const next = input[cursor + 1] || "";
    if (next !== "/" && !/[a-z]/i.test(next)) {
      yield "<";
      cursor += 1;
      continue;
    }

    const end = findTagEnd(input, cursor + 1);
    if (end < 0) {
      yield input.slice(cursor);
      return;
    }
    yield input.slice(cursor, end + 1);
    cursor = end + 1;
  }
}

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input",
  "link", "meta", "param", "source", "track", "wbr"
]);

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0"
};

const IMPLICIT_CLOSE = {
  li: new Set(["li"]),
  p: new Set(["address", "article", "aside", "blockquote", "div", "dl", "fieldset", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "menu", "nav", "ol", "p", "pre", "section", "table", "ul"]),
  dt: new Set(["dt", "dd"]),
  dd: new Set(["dt", "dd"]),
  tr: new Set(["tr"]),
  td: new Set(["td", "th"]),
  th: new Set(["td", "th"]),
  option: new Set(["option"])
};

function decodeEntities(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? match;

    const hex = code[1].toLowerCase() === "x";
    const number = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!Number.isFinite(number) || number <= 0 || number > 0x10ffff ||
        (number >= 0xd800 && number <= 0xdfff)) return "\ufffd";

    return String.fromCodePoint(number);
  });
}

function parseAttributes(source) {
  const attributes = Object.create(null);
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let match;

  let count = 0;
  while ((match = pattern.exec(source)) && count < MAX_ATTRIBUTES_PER_TAG) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    if (name.length > MAX_ATTRIBUTE_NAME_LENGTH ||
        value.length > MAX_ATTRIBUTE_VALUE_LENGTH ||
        Object.prototype.hasOwnProperty.call(attributes, name)) continue;
    attributes[name] = decodeEntities(value);
    count += 1;
  }

  return attributes;
}

function closeOpenElement(stack, name) {
  const closable = IMPLICIT_CLOSE[name];
  if (!closable) return;

  for (let index = stack.length - 1; index > 0; index--) {
    if (closable.has(stack[index].tagName)) {
      stack.length = index;
      return;
    }
    if (["html", "body", "table", "ul", "ol", "select"].includes(stack[index].tagName)) break;
  }
}

function appendText(parent, text) {
  if (!text) return;
  const previous = parent.children[parent.children.length - 1];
  if (previous?.tagName === "#text") {
    previous.text += decodeEntities(text);
    return;
  }

  parent.children.push({
    tagName: "#text",
    text: decodeEntities(text),
    attributes: Object.create(null),
    children: [],
    parent
  });
  return true;
}

export function parseHTML(source) {
  const root = {
    tagName: "document",
    attributes: Object.create(null),
    children: [],
    parent: null
  };
  const stack = [root];
  let nodeCount = 1;
  const input = String(source ?? "");
  let tokenCount = 0;

  for (const token of tokenizeHTML(input)) {
    if (++tokenCount > MAX_TOKEN_COUNT) {
      throw new Error("HTML document contains too many tokens to process safely.");
    }
    if (token.startsWith("<!--") || /^<!/i.test(token)) continue;

    if (/^<\//.test(token)) {
      const match = token.match(/^<\/\s*([a-zA-Z][\w:-]*)/);
      if (!match) continue;
      const name = match[1].toLowerCase();

      for (let index = stack.length - 1; index > 0; index--) {
        if (stack[index].tagName === name) {
          stack.length = index;
          break;
        }
      }
      continue;
    }

    if (/^<[a-z]/i.test(token)) {
      const match = token.match(/^<([a-zA-Z][\w:-]*)([\s\S]*?)\/?\s*>$/);
      if (!match) continue;

      const name = match[1].toLowerCase();
      closeOpenElement(stack, name);

      if (++nodeCount > MAX_TREE_NODES) {
        throw new Error("HTML document contains too many nodes to process safely.");
      }

      const parent = stack[stack.length - 1];
      const node = {
        tagName: name,
        attributes: parseAttributes(match[2]),
        children: [],
        parent
      };
      parent.children.push(node);

      if (!VOID_TAGS.has(name) && !/\/\s*>$/.test(token)) {
        if (stack.length >= MAX_TREE_DEPTH + 1) {
          throw new Error("HTML document nesting is too deep to process safely.");
        }
        stack.push(node);
      }
      continue;
    }

    if (appendText(stack[stack.length - 1], token) && ++nodeCount > MAX_TREE_NODES) {
      throw new Error("HTML document contains too many nodes to process safely.");
    }
  }

  const titleNode = find(root, "title");
  root.title = titleNode ? textContent(titleNode, 512).trim() : "";
  return root;
}

function find(node, name) {
  if (node.tagName === name) return node;
  for (const child of node.children) {
    const result = find(child, name);
    if (result) return result;
  }
  return null;
}

function textContent(node, maxChars = 512) {
  if (maxChars <= 0) return "";
  if (node.tagName === "#text") return node.text.slice(0, maxChars);
  let result = "";
  for (const child of node.children) {
    if (result.length >= maxChars) break;
    result += textContent(child, maxChars - result.length);
  }
  return result;
}
