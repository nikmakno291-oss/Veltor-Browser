const SEARCH_ENDPOINT="https://www.google.com/search?q=";
export function normalizeAddress(input){
  const value=String(input||"").trim();if(!value)return null;
  if(/\s/.test(value)&&!value.includes("://"))return SEARCH_ENDPOINT+encodeURIComponent(value);
  if(/^[a-z][a-z0-9+.-]*:\/\//i.test(value))return value;
  if(value.startsWith("localhost")||value.startsWith("127.0.0.1"))return "http://"+value;
  if(value.includes(".")&&!value.includes(" "))return "https://"+value;
  return SEARCH_ENDPOINT+encodeURIComponent(value);
}