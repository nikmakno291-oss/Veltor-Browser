const SAFE_PROPERTIES=new Set(["color","background","background-color","font-size","font-weight","font-family","font-style","text-align","text-decoration","margin","margin-top","margin-bottom","padding","padding-left","padding-right","display","width","max-width","border","border-radius","line-height"]);
export function parseCSS(source){
 const rules=[];const re=/([^{}]+)\{([^{}]*)\}/g;let match;
 while((match=re.exec(String(source)))){const selectors=match[1].split(",").map(x=>x.trim()).filter(Boolean);const declarations={};
  match[2].split(";").forEach(part=>{const i=part.indexOf(":");if(i<1)return;const key=part.slice(0,i).trim().toLowerCase();const value=part.slice(i+1).trim();if(SAFE_PROPERTIES.has(key)&&!/[<>]|url\s*\(|expression\s*\(/i.test(value))declarations[key]=value});
  if(Object.keys(declarations).length)selectors.forEach(selector=>rules.push({selector,declarations}));
 }
 return rules;
}
function matches(node,selector){
 if(node.tagName==="#text")return false;
 const simple=selector.split(/\s+|>/).filter(Boolean).at(-1);if(!simple)return false;
 const id=simple.match(/#([\w-]+)/);if(id&&node.attributes.id!==id[1])return false;
 const classes=[...simple.matchAll(/\.([\w-]+)/g)].map(x=>x[1]);const own=(node.attributes.class||"").split(/\s+/);if(classes.some(x=>!own.includes(x)))return false;
 const tag=simple.match(/^[a-zA-Z][\w-]*/);return !tag||node.tagName===tag[0].toLowerCase();
}
export function applyStyles(root,rules){
 const walk=node=>{node.computedStyle={};for(const rule of rules)if(matches(node,rule.selector))Object.assign(node.computedStyle,rule.declarations);(node.children||[]).forEach(walk)};walk(root);return root;
}