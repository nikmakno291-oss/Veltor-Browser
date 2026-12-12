const BLOCK_TAGS = new Set(["html","body","main","header","footer","nav","section","article","div","p","h1","h2","h3","h4","ul","ol","li","pre","blockquote","table","form"]);
const DROP_TAGS = new Set(["head","title","style","script","iframe","object","embed","applet","base","meta","link"]);
const ALLOWED_TAGS = new Set(["html","body","header","footer","nav","main","a","abbr","address","article","aside","b","blockquote","br","caption","code","dd","del","details","div","dl","dt","em","figcaption","figure","h1","h2","h3","h4","h5","h6","hr","i","img","kbd","li","mark","ol","p","pre","s","section","small","span","strong","sub","summary","sup","table","tbody","td","th","thead","tr","u","ul"]);
const ALLOWED_ATTRS = new Set(["id","class","title","alt","width","height","colspan","rowspan","type","value","placeholder","name"]);

function safeUrl(value, baseUrl, attributeName) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value, baseUrl);
    if (url.username || url.password || url.href.length > 2048) return null;
    if (attributeName === "href" &&
        ["http:", "https:", "mailto:"].includes(url.protocol)) return url.href;
    if (attributeName === "src" &&
        ["http:", "https:"].includes(url.protocol)) return url.href;
  } catch {
    // Invalid and unsupported URLs are omitted.
  }
  return null;
}

function getTextContent(node) {
  if (node.tagName === "#text") return node.text || "";
  return (node.children || []).map(getTextContent).join("");
}

export function createElementFromTree(tree, baseUrl = location.href) {
  const fragment = document.createDocumentFragment();
  for (const child of tree.children || []) {
    const node = build(child, baseUrl);
    if (node) fragment.append(node);
  }
  return fragment;
}

function build(node, baseUrl) {
  if (node.tagName === "#text") return document.createTextNode(node.text || "");
  if (DROP_TAGS.has(node.tagName)) return null;
  if (!ALLOWED_TAGS.has(node.tagName)) return document.createTextNode(getTextContent(node));

  const el = document.createElement(node.tagName);
  for (const [key, value] of Object.entries(node.attributes || {})) {
    if (key.startsWith("on") || key === "style" ||
        (!ALLOWED_ATTRS.has(key) && key !== "href" && key !== "src")) continue;

    if (key === "href" || key === "src") {
      const url = safeUrl(value, baseUrl, key);
      if (url) el.setAttribute(key, url);
      continue;
    }
    el.setAttribute(key, value);
  }

  if (node.tagName === "a") {
    el.target = "_blank";
    el.rel = "noopener noreferrer";
  }
  if (node.tagName === "img") {
    el.loading = "lazy";
    el.referrerPolicy = "no-referrer";
  }

  for (const child of node.children || []) {
    const built = build(child, baseUrl);
    if (built) el.append(built);
  }
  for (const [key, value] of Object.entries(node.computedStyle || {})) {
    el.style.setProperty(key, value);
  }
  if (BLOCK_TAGS.has(node.tagName)) {
    el.style.display = node.computedStyle?.display || "block";
  }
  return el;
}
