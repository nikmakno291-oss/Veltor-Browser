const HISTORY_KEY="veltor.history.v1";const BOOKMARK_KEY="veltor.bookmarks.v1";
function read(key){try{const value=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(value)?value:[]}catch{return []}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch(error){console.warn("Veltor storage:",error)}}
export class Storage{
  getHistory(){return read(HISTORY_KEY)}
  addHistory(item){const list=this.getHistory().filter(x=>x.url!==item.url);list.push(item);write(HISTORY_KEY,list.slice(-500))}
  getBookmarks(){return read(BOOKMARK_KEY)}
  addBookmark(item){const list=this.getBookmarks();if(!list.some(x=>x.url===item.url)){list.push(item);write(BOOKMARK_KEY,list)}}
  removeBookmark(url){write(BOOKMARK_KEY,this.getBookmarks().filter(x=>x.url!==url))}
  clearHistory(){write(HISTORY_KEY,[])}
}