const VOID_TAGS=new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"]);
const ENTITIES={"amp":"&","lt":"<","gt":">","quot":'"',"apos":"'","nbsp":"\u00a0"};
function decodeEntities(text){return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(_,code)=>{if(code[0]==="#"){const n=code[1].toLowerCase()==="x"?parseInt(code.slice(2),16):parseInt(code.slice(1),10);return Number.isFinite(n)?String.fromCodePoint(Math.min(n,0x10ffff)):_}return ENTITIES[code]??_})}
function parseAttributes(source){const attrs={};const re=/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;let m;while((m=re.exec(source)))attrs[m[1].toLowerCase()]=decodeEntities(m[2]??m[3]??m[4]??"");return attrs}
export function parseHTML(source){
 const root={tagName:"document",attributes:{},children:[],parent:null};const stack=[root];
 const tokens=String(source).match(/<!--[\s\S]*?-->|<![^>]*>|<\/?[a-zA-Z][^>]*>|[^<]+|</g)||[];
 for(const token of tokens){
  if(token.startsWith("<!--")||/^<!/i.test(token))continue;
  if(/^<\//.test(token)){const name=token.slice(2,-1).trim().toLowerCase();for(let i=stack.length-1;i>0;i--){if(stack[i].tagName===name){stack.length=i;break}}continue}
  if(token.startsWith("<")&&/^<[a-z]/i.test(token)){
   const match=token.match(/^<([a-zA-Z][\w:-]*)([\s\S]*?)\/?\s*>$/);if(!match)continue;
   const name=match[1].toLowerCase();const node={tagName:name,attributes:parseAttributes(match[2]),children:[],parent:stack.at(-1)};
   stack.at(-1).children.push(node);if(!VOID_TAGS.has(name)&&!token.endsWith("/>"))stack.push(node);
  }else if(token){stack.at(-1).children.push({tagName:"#text",text:decodeEntities(token),attributes:{},children:[],parent:stack.at(-1)})}
 }
 const titleNode=find(root,"title");root.title=titleNode?textContent(titleNode).trim():"";
 return root;
}
function find(node,name){if(node.tagName===name)return node;for(const child of node.children||[]){const found=find(child,name);if(found)return found}return null}
function textContent(node){return node.tagName==="#text"?node.text:(node.children||[]).map(textContent).join("")}
