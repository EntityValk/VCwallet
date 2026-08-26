
(() => {
  'use strict';
  const DB_NAME='vcwallet-pwa', DB_VERSION=1, STORE='kv';

  function openDb(){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB_NAME,DB_VERSION);
      req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE)};
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error||new Error('IndexedDB unavailable'));
    });
  }

  async function localGet(keys){
    const db=await openDb();
    const tx=db.transaction(STORE,'readonly'),store=tx.objectStore(STORE);
    const allKeys=await new Promise((resolve,reject)=>{
      const r=store.getAllKeys();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);
    });
    const wanted=keys==null?allKeys:typeof keys==='string'?[keys]:Array.isArray(keys)?keys:Object.keys(keys||{});
    const out={};
    for(const key of wanted){
      const value=await new Promise((resolve,reject)=>{
        const r=store.get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
      });
      if(value!==undefined)out[key]=value;
      else if(keys&&typeof keys==='object'&&!Array.isArray(keys)&&key in keys)out[key]=keys[key];
    }
    return out;
  }

  async function localSet(obj){
    const db=await openDb();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);
      Object.entries(obj||{}).forEach(([k,v])=>store.put(v,k));
      tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
    });
  }
  async function localRemove(keys){
    const db=await openDb(),list=Array.isArray(keys)?keys:[keys];
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);
      list.forEach(k=>store.delete(k));
      tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
    });
  }
  async function localClear(){
    const db=await openDb();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite'),r=tx.objectStore(STORE).clear();
      r.onsuccess=resolve;r.onerror=()=>reject(r.error);
    });
  }

  const SESSION_KEY='vcwallet-session-kv';
  const readSession=()=>{try{return JSON.parse(sessionStorage.getItem(SESSION_KEY)||'{}')||{}}catch{return {}}};
  const writeSession=o=>sessionStorage.setItem(SESSION_KEY,JSON.stringify(o||{}));
  const sessionArea={
    async get(keys){
      const all=readSession();
      if(keys==null)return {...all};
      const wanted=typeof keys==='string'?[keys]:Array.isArray(keys)?keys:Object.keys(keys||{});
      const out={};
      for(const key of wanted){
        if(key in all)out[key]=all[key];
        else if(keys&&typeof keys==='object'&&!Array.isArray(keys)&&key in keys)out[key]=keys[key];
      }
      return out;
    },
    async set(obj){writeSession({...readSession(),...(obj||{})})},
    async remove(keys){
      const all=readSession();for(const k of (Array.isArray(keys)?keys:[keys]))delete all[k];writeSession(all);
    },
    async clear(){writeSession({})}
  };

  if(!window.chrome)window.chrome={};
  if(!chrome.storage)chrome.storage={};
  chrome.storage.local=chrome.storage.local||{get:localGet,set:localSet,remove:localRemove,clear:localClear};
  chrome.storage.session=chrome.storage.session||sessionArea;
  chrome.runtime=chrome.runtime||{id:'vcwallet-pwa'};
})();
