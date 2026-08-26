
const CACHE='vcwallet-shell-v1';
const SHELL=[
  './','./index.html','./styles.css','./browser-compat.js','./ripemd160.js',
  './ltc-wallet.js','./popup.js','./assets/ltc.png','./assets/btc.png',
  './assets/eth.png','./assets/sol.png','./assets/usdc.png','./assets/vcwallet-logo.png',
  './icons/icon192.png','./icons/icon512.png'
];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)));
  self.skipWaiting();
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.hostname.includes('coingecko.com')||url.hostname.includes('litecoinspace.org')||url.hostname.includes('supabase.co')){
    event.respondWith(fetch(event.request));return;
  }
  if(event.request.method!=='GET')return;
  event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request)));
});
