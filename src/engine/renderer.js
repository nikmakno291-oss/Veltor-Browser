const BLOCK_TAGS=new Set(["html","body","main","header","footer","nav","section","article","div","p","h1","h2","h3","h4","ul","ol","li","pre","blockquote","table","form"]);
const DROP_TAGS=new Set(["script","iframe","object","embed","applet","base","meta","link"]);
const ALLOWED_ATTRS=new Set(["id","class","title","alt","width","height","colspan","rowspan","type","value","placeholder","name"]);
function safeUrl(value){try{const url=new URL(value,location.href);return ["http:","https:","mailto:"].includes(url.protocol)?url.href:null}catch{return null}}
export function createElementFromTree(tree){
 const fragment=document.createDocumentFragment();
 for(const child of tree.children||[]){const node=build(child);if(node)fragment.append(node)}
 return fragment;
}
function build(node){
 if(node.tagName==="#text")return document.createTextNode(node.text||"");
 if(DROP_TAGS.has(node.tagName))return null;
 const allowed=new Set(["a","abbr","address","article","aside","b","blockquote","br","caption","code","dd","del","details","div","dl","dt","em","figcaption","figure","h1","h2","h3","h4","hr","i","img","kbd","li","main","mark","ol","p","pre","s","section","small","span","strong","sub","summary","sup","table","tbody","td","th","thead","tr","u","ul"]);
 if(!allowed.has(node.tagName))return document.createTextNode((node.children||[]).map(n=>n.text||"").join(""));
 const el=document.createElement(node.tagName);
 for(const [key,value] of Object.entries(node.attributes||{})){
  if(key.startsWith("on")||key==="style"||!ALLOWED_ATTRS.has(key)&&key!=="href"&&key!=="src")continue;
  if(key==="href"||key==="src"){const url=safeUrl(value);if(url)el.setAttribute(key,url);continue}
  el.setAttribute(key,value);
 }
 if(node.tagName==="a"){el.target="_blank";el.rel="noopener noreferrer"}
 if(node.tagName==="img"){el.loading="lazy";el.referrerPolicy="no-referrer"}
 for(const child of node.children||[]){const built=build(child);if(built)el.append(built)}
 for(const [key,value] of Object.entries(node.computedStyle||{}))el.style.setProperty(key,value);
 if(BLOCK_TAGS.has(node.tagName))el.style.display=node.computedStyle?.display||"block";
 return el;
}