import { createElementFromTree } from "./engine/renderer.js";
import { parseHTML } from "./engine/html-parser.js";
import { parseCSS, applyStyles } from "./engine/css-parser.js";
import { BrowserState } from "./core/state.js";
import { normalizeAddress } from "./core/url.js";
import { Storage } from "./core/storage.js";

const state = new BrowserState();
const storage = new Storage();
const $ = (id) => document.getElementById(id);
const tabsNode = $("tabs");
const address = $("address");
const welcome = $("welcome");
const page = $("rendered-page");
const status = $("status");
const panel = $("panel");

function setStatus(message){status.textContent=message}
function activeTab(){return state.active}
function renderTabs(){
  tabsNode.replaceChildren();
  state.tabs.forEach(tab=>{
    const button=document.createElement("button");
    button.className="tab"+(tab.id===state.activeId?" active":"");
    button.setAttribute("role","tab");
    const title=document.createElement("span");title.className="tab-title";title.textContent=tab.title;
    const close=document.createElement("span");close.className="tab-close";close.textContent="×";
    close.addEventListener("click",e=>{e.stopPropagation();state.close(tab.id);renderTabs();showActive()});
    button.append(title,close);button.addEventListener("click",()=>{state.activate(tab.id);renderTabs();showActive()});
    tabsNode.append(button);
  });
}
function showActive(){
  const tab=activeTab();if(!tab)return;
  address.value=tab.url||"";
  if(tab.document){welcome.hidden=true;page.hidden=false;page.replaceChildren(tab.document.cloneNode(true))}
  else{welcome.hidden=false;page.hidden=true}
}
async function navigate(raw,{record=true}={}){
  const url=normalizeAddress(raw);
  if(!url){setStatus("Введите адрес сайта или поисковый запрос");return}
  const tab=activeTab();tab.url=url;tab.push(url);tab.title="Загрузка…";tab.document=null;
  address.value=url;renderTabs();showActive();setStatus("Загрузка: "+url);
  try{
    const response=await fetch(url,{redirect:"follow",credentials:"omit"});
    if(!response.ok)throw new Error("HTTP "+response.status);
    const type=response.headers.get("content-type")||"";
    if(!type.includes("text/html")&&!type.includes("text/plain"))throw new Error("Этот тип содержимого пока не поддерживается");
    const source=await response.text();
    const tree=parseHTML(source);
    const styles=parseCSS(extractInlineCSS(tree));
    applyStyles(tree,styles);
    const fragment=createElementFromTree(tree);
    tab.document=fragment;tab.title=tree.title||new URL(url).hostname;
    if(record)storage.addHistory({url,title:tab.title,visitedAt:Date.now()});
    renderTabs();showActive();setStatus("Документ разобран экспериментальным движком Veltor");
    $("security-indicator").textContent=new URL(url).protocol==="https:"?"◆":"◇";
  }catch(error){
    tab.title="Не удалось открыть";
    const message=document.createElement("section");
    const heading=document.createElement("h2");heading.textContent="Страница недоступна";
    const detail=document.createElement("p");detail.textContent=error.message;
    const hint=document.createElement("p");hint.textContent="В этой ранней версии сетевые запросы ограничены правилами CORS сайта. Для полноценной навигации понадобится отдельный сетевой слой браузера.";
    message.append(heading,detail,hint);tab.document=message;renderTabs();showActive();setStatus("Ошибка загрузки");
  }
}
function extractInlineCSS(tree){
  const chunks=[];const walk=n=>{if(n.tagName==="style")chunks.push((n.children||[]).map(child=>child.text||"").join(""));(n.children||[]).forEach(walk)};
  walk(tree);return chunks.join("\n");
}
function submit(value){navigate(value)}
$("address-form").addEventListener("submit",e=>{e.preventDefault();submit(address.value)});
$("welcome-search").addEventListener("submit",e=>{e.preventDefault();submit($("welcome-input").value)});
$("new-tab").addEventListener("click",()=>{state.newTab();renderTabs();showActive();address.focus()});
$("back").addEventListener("click",()=>{const t=activeTab();const previous=t.go(-1);if(previous)navigate(previous,{record:false})});
$("forward").addEventListener("click",()=>{const t=activeTab();const next=t.go(1);if(next)navigate(next,{record:false})});
$("reload").addEventListener("click",()=>activeTab()?.url&&navigate(activeTab().url,{record:false}));
$("home").addEventListener("click",()=>{const t=activeTab();t.url="";t.document=null;t.title="Новая вкладка";showActive();renderTabs()});
$("bookmark").addEventListener("click",()=>{const t=activeTab();if(t.url){storage.addBookmark({url:t.url,title:t.title});setStatus("Добавлено в закладки")}});
$("history").addEventListener("click",()=>openPanel("history"));
$("settings").addEventListener("click",()=>openPanel("settings"));
document.querySelectorAll("[data-url]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.url)));
document.querySelectorAll("[data-panel]").forEach(b=>b.addEventListener("click",()=>openPanel(b.dataset.panel)));
function openPanel(kind){
  panel.hidden=false;panel.replaceChildren();
  const h=document.createElement("h2");h.textContent=kind==="settings"?"Настройки Veltor":kind==="bookmarks"?"Закладки":"История";panel.append(h);
  if(kind==="settings"){
    ["Версия: 0.1.0 Preview","Движок: Veltor Experimental","JavaScript engine: ещё не реализован","Сетевой слой: Fetch API (ограничен CORS)","Приватность: запросы без credentials"].forEach(x=>{const p=document.createElement("div");p.className="panel-item";p.textContent=x;panel.append(p)});
    return;
  }
  const items=kind==="bookmarks"?storage.getBookmarks():storage.getHistory();
  if(!items.length){const p=document.createElement("p");p.className="panel-item";p.textContent="Пока здесь пусто";panel.append(p)}
  items.slice().reverse().forEach(item=>{const row=document.createElement("div");row.className="panel-item";row.textContent=item.title+" · "+item.url;row.addEventListener("click",()=>{panel.hidden=true;navigate(item.url)});panel.append(row)});
}
document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="l"){e.preventDefault();address.focus();address.select()}if(e.key==="Escape")panel.hidden=true});
state.newTab();renderTabs();showActive();
