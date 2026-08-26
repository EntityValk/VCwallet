function formatCoinAmount(n){const v=Number(n)||0;return v.toLocaleString(undefined,{maximumFractionDigits:8})}
const $=id=>document.getElementById(id);
const API='https://api.coingecko.com/api/v3';
const LEDGER='https://acpqhhcxnskdomnyxgmg.supabase.co/functions/v1/larp-wallet-ledger';
const OWNER_API='https://acpqhhcxnskdomnyxgmg.supabase.co/functions/v1/larp-wallet-owner';
const AUTH_API='https://acpqhhcxnskdomnyxgmg.supabase.co/functions/v1/larp-wallet-auth';
const PREMIUM_API='https://acpqhhcxnskdomnyxgmg.supabase.co/functions/v1/larp-wallet-premium';
const USERNAME_API='https://acpqhhcxnskdomnyxgmg.supabase.co/functions/v1/larp-wallet-username';
let deviceId='';
let sharedReady=false;
let seenTransferIds=new Set();
const pendingBalancePushes=new Set();
const CORE={
  solana:{id:'solana',symbol:'SOL',name:'Solana',logo:'assets/sol.png',fallback:0},
  bitcoin:{id:'bitcoin',symbol:'BTC',name:'Bitcoin',logo:'assets/btc.png',fallback:0},
  ethereum:{id:'ethereum',symbol:'ETH',name:'Ethereum',logo:'assets/eth.png',fallback:0},
  'usd-coin':{id:'usd-coin',symbol:'USDC',name:'USDC',logo:'assets/usdc.png',fallback:1},
  litecoin:{id:'litecoin',symbol:'LTC',name:'Litecoin',logo:'assets/ltc.png',fallback:0}
};
let coins={...CORE};
let market={};
let balances={};
let adminSession=false;
let premiumAccess=false;
let ownerSession=false;
let ownerToken='';
let ownerHeartbeatTimer=null;
let ownerViewUser='';
let ownerViewSnapshot=null;
const DEFAULT_ADMIN_PASSWORD_HASH='22b864edf9e2bf16591fad2085d5c8b8838d9f410b13a60bb28a4e9479afac14';
const OWNER_KEY_HASH='50e96bd9e370cd2d8fd8648dd84e5984f418340c3f77cc28c77feacf80c0d0c7';
let activity=[];
let prefs={hideBalances:false,accountName:'Account 1',ltcNetwork:'mainnet'};
let activeProfile='admin';
let activeUsername='';
let sessionUnlocked=false;
let walletUnlockPassword='';
let walletKeyId='';
let recoveryAddress='';
let profileSwitching=false;
let userAccounts={};
let initReady=Promise.resolve();
let marketPage=1;
let marketHasMore=true;
let marketLoading=false;
const fmtUSD=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:Math.abs(Number(n)||0)<1?6:2}).format(Number(n)||0);
const fmtAmt=(n,max=8)=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:max});
const esc=s=>String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const coin=id=>coins[id]||CORE[id]||{id,symbol:String(id).toUpperCase(),name:String(id),logo:'assets/sol.png'};
const price=id=>Number(market[id]?.price)||Number(coin(id).fallback)||0;
const change=id=>Number(market[id]?.change24)||0;
function imageFor(c){return esc(c.logo||c.image||'assets/sol.png')}
function normalizeMarket(x){return {id:x.id,symbol:String(x.symbol||'').toUpperCase(),name:x.name||x.id,logo:x.image||CORE[x.id]?.logo||'',rank:x.market_cap_rank??999999,price:Number(x.current_price)||0,change24:Number(x.price_change_percentage_24h)||0,high:Number(x.high_24h)||0,low:Number(x.low_24h)||0,marketCap:Number(x.market_cap)||0,volume:Number(x.total_volume)||0,sparkline:Array.isArray(x.sparkline_in_7d?.price)?x.sparkline_in_7d.price.map(Number).filter(Number.isFinite):[]}}
function remember(x){const c=normalizeMarket(x);coins[c.id]={...(coins[c.id]||{}),...c};market[c.id]={price:c.price,change24:c.change24,high:c.high,low:c.low,marketCap:c.marketCap,volume:c.volume,sparkline:c.sparkline||market[c.id]?.sparkline||[],updated:Date.now()};return coins[c.id]}
function toast(msg){let e=document.querySelector('.toast');if(!e){e=document.createElement('div');e.className='toast';document.body.appendChild(e)}e.textContent=msg;e.classList.add('show');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('show'),1500)}
function transferToast(kind,c,amount,detail=''){let e=document.querySelector('.receive-toast');if(!e){e=document.createElement('div');e.className='receive-toast';document.body.appendChild(e)}const incoming=kind==='Received'||kind==='Receiving',sign=incoming?'+':'−',usd=price(c.id)>0?fmtUSD(Math.abs(Number(amount)||0)*price(c.id)):'';const safeDetail=detail?esc(detail):'Completed';e.classList.remove('show','incoming','outgoing');void e.offsetWidth;e.classList.add(incoming?'incoming':'outgoing');e.innerHTML=`<div class="tx-glow"></div><div class="tx-rail"><span></span></div><div class="receive-toast-icon"><img src="${imageFor(c)}" alt=""></div><div class="receive-toast-copy"><div class="receive-toast-top"><strong>${esc(kind)}</strong><span>now</span></div><div class="receive-toast-amount">${sign}${fmtAmt(amount)} ${esc(c.symbol)}</div><div class="receive-toast-meta"><span>${usd?esc(usd):esc(c.name)}</span><span>${safeDetail}</span></div></div><div class="tx-status"><span></span></div>`;requestAnimationFrame(()=>e.classList.add('show'));clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('show'),3300)}
function showReceiveToast(c,amount,detail=''){transferToast('Received',c,amount,detail)}
function showSendToast(c,amount,detail=''){transferToast('Sent',c,amount,detail)}
function showReceiveStatusToast(c,status,amount,detail=''){
  let e=document.querySelector('.receive-toast');
  if(!e){e=document.createElement('div');e.className='receive-toast';document.body.appendChild(e)}
  const usd=price(c.id)>0?fmtUSD(Math.abs(Number(amount)||0)*price(c.id)):'';
  const safeDetail=detail?esc(detail):status;
  const statusClass=String(status||'').toLowerCase()==='confirmed'?'confirmed':'pending';
  e.classList.remove('show','incoming','outgoing','pending','confirmed');
  void e.offsetWidth;
  e.classList.add('incoming',statusClass);
  e.innerHTML=`<div class="tx-glow"></div><div class="tx-rail"><span></span></div><div class="receive-toast-icon"><img src="${imageFor(c)}" alt=""></div><div class="receive-toast-copy"><div class="receive-toast-top"><strong>${esc(c.name)} ${esc(status)}</strong><span>now</span></div><div class="receive-toast-amount">+${fmtAmt(amount)} ${esc(c.symbol)}</div><div class="receive-toast-meta"><span>${usd?esc(usd):esc(c.name)}</span><span>${safeDetail}</span></div></div><div class="tx-status"><span></span></div>`;
  requestAnimationFrame(()=>e.classList.add('show'));
  clearTimeout(e._t);
  e._t=setTimeout(()=>e.classList.remove('show'),3800);
}
async function ledger(action,payload={}){const r=await fetch(LEDGER,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,deviceId,...payload})});let d={};try{d=await r.json()}catch{}if(!r.ok||!d.ok)throw new Error(d.error||`Transfer service ${r.status}`);return d}
async function premiumApi(action,payload={}){
  const r=await fetch(PREMIUM_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,deviceId,username:activeUsername,...payload})});
  let d={};try{d=await r.json()}catch{}
  if(!r.ok||!d.ok)throw new Error(d.error||`Premium service ${r.status}`);
  return d;
}
async function refreshPremiumAccess(){
  if(activeProfile!=='user'||!activeUsername||!deviceId){premiumAccess=false;applyAccountAccess();return false}
  try{
    const d=await premiumApi('status');
    premiumAccess=!!d.premium;
  }catch(e){
    console.warn('premium status',e);
    premiumAccess=false;
  }
  applyAccountAccess();
  return premiumAccess;
}
function hasBuyAccess(){return false}
function hasResetAccess(){return adminSession||ownerSession||premiumAccess}
async function ownerApi(action,payload={}){
  const r=await fetch(OWNER_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,token:ownerToken,deviceId,username:activeUsername,...payload})});
  let d={};try{d=await r.json()}catch{}
  if(!r.ok||!d.ok)throw new Error(d.error||`Owner service ${r.status}`);
  return d;
}
async function authApi(action,payload={}){
  const r=await fetch(AUTH_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,...payload})});
  let d={};try{d=await r.json()}catch{}
  if(!r.ok||!d.ok)throw new Error(d.error||`Account service ${r.status}`);
  return d;
}

async function ownerHeartbeat(){
  if(!sessionUnlocked||!deviceId)return;
  const username=ownerSession?'owner':(activeProfile==='admin'?'admin':activeUsername);
  try{await fetch(OWNER_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'heartbeat',deviceId,username})})}catch{}
}
function startOwnerHeartbeat(){
  clearInterval(ownerHeartbeatTimer);
  ownerHeartbeat();
  ownerHeartbeatTimer=setInterval(ownerHeartbeat,30000);
}
function ensureOwnerBar(){
  let bar=$('ownerBar');
  if(!ownerSession){
    if(bar)bar.remove();
    return;
  }
  if(!bar){
    bar=document.createElement('button');
    bar.id='ownerBar';
    bar.type='button';
    bar.style.cssText='margin:0 10px 8px;width:calc(100% - 20px);height:42px;border:1px solid rgba(160,130,255,.35);border-radius:12px;background:#1b1823;color:#c9b8ff;display:flex;align-items:center;justify-content:space-between;padding:0 12px;font:600 12px Inter,system-ui;cursor:pointer';
    bar.innerHTML='<span>OWNER CONSOLE</span><span style="opacity:.65;font-weight:500">Users ›</span>';
    const banner=$('marketBanner');
    banner?.insertAdjacentElement('afterend',bar);
    bar.onclick=openOwnerUsers;
  }
}

function ensureOwnerViewBar(){
  let bar=$('ownerViewBar');
  if(!ownerSession||!ownerViewUser){
    if(bar)bar.remove();
    return;
  }
  if(!bar){
    bar=document.createElement('button');
    bar.id='ownerViewBar';
    bar.type='button';
    bar.style.cssText='margin:0 10px 8px;width:calc(100% - 20px);height:40px;border:1px solid rgba(160,130,255,.35);border-radius:10px;background:#17151d;color:#d5c8ff;display:flex;align-items:center;justify-content:space-between;padding:0 11px;font:600 11px Inter,system-ui;cursor:pointer';
    const banner=$('marketBanner');
    banner?.insertAdjacentElement('afterend',bar);
    bar.onclick=exitOwnerView;
  }
  bar.innerHTML=`<span>OWNER VIEW · ${esc(ownerViewUser)}</span><span style="opacity:.65;font-weight:500">Return ›</span>`;
}
async function enterOwnerView(username){
  if(!ownerSession)return;
  const key=String(username||'').trim().toLowerCase();
  let d=null,backendError=null;
  try{
    d=await ownerApi('wallet',{username:key});
  }catch(e){
    backendError=e;
  }

  // If the shared record is missing/incomplete, use the locally stored account
  // instead of making Owner View fail completely.
  if(!d){
    const stored=await chrome.storage.local.get('userAccounts');
    const accounts={...(stored.userAccounts||{}),...userAccounts};
    const local=accounts[key];
    if(!local)throw backendError||new Error('Account data not found');
    const lp=local.profile||{};
    d={
      user:{username:key,display_username:key,device_id:lp.deviceId||''},
      balances:Object.entries(lp.balances||{}).map(([coin_id,amount])=>({coin_id,symbol:coin(coin_id).symbol,amount:Number(amount)||0})),
      addresses:[],
      transfers:[]
    };
  }

  ownerViewUser=key;
  ownerViewSnapshot={
    activeUsername,
    deviceId,
    balances:{...balances},
    activity:[...activity],
    prefs:{...prefs}
  };

  activeUsername=key;
  deviceId=d.user?.device_id||deviceId;
  balances={};
  for(const b of (d.balances||[])) balances[b.coin_id]=Number(b.amount)||0;

  // Prefer locally saved activity when available; otherwise show server transfers.
  const stored=await chrome.storage.local.get('userAccounts');
  const local=(stored.userAccounts||{})[key];
  if(local?.profile?.activity?.length){
    activity=[...local.profile.activity];
  }else{
    activity=(d.transfers||[]).map(t=>({
      id:`owner-${t.id}`,
      type:t.sender_device_id===deviceId?'Sent':'Received',
      coinId:t.coin_id,
      symbol:t.symbol,
      amount:Number(t.amount)||0,
      timestamp:t.created_at
    }));
  }

  prefs={...(prefs||{}),accountName:d.user?.display_username||d.user?.username||key};
  document.querySelector('.account-name').textContent=prefs.accountName;

  closeSheet();
  renderHome();
  ensureOwnerViewBar();
  toast(backendError?`Viewing ${key} · local data`:`Viewing ${key}`);
}
function exitOwnerView(){
  if(!ownerSession||!ownerViewSnapshot)return;
  activeUsername=ownerViewSnapshot.activeUsername;
  deviceId=ownerViewSnapshot.deviceId;
  balances={...ownerViewSnapshot.balances};
  activity=[...ownerViewSnapshot.activity];
  prefs={...ownerViewSnapshot.prefs};
  ownerViewUser='';
  ownerViewSnapshot=null;
  document.querySelector('.account-name').textContent='Owner';
  renderHome();
  ensureOwnerViewBar();
  ensureOwnerBar();
  toast('Returned to Owner');
}
async function openOwnerUsers(){
  if(!ownerSession)return;
  openSheet('Owner console',`<div id="ownerUsers" class="asset-picker"><div class="account-card"><strong>Loading users…</strong><span>Checking active accounts</span></div></div>`);
  try{
    const d=await ownerApi('users');
    const users=d.users||[];
    $('ownerUsers').innerHTML=users.length?users.map(u=>{
      const seen=u.online?'Online':(u.last_seen?`Last seen ${new Date(u.last_seen).toLocaleString()}`:'Offline');
      return `<div class="menu-row" style="cursor:default"><span class="left"><strong>${esc(u.display_username||u.username)}</strong><small>${esc(seen)}</small></span><span style="display:flex;gap:6px"><button class="mini" data-owner-view="${esc(u.username)}" type="button">Open</button><button class="mini" data-owner-user="${esc(u.username)}" type="button">Manage</button></span></div>`;
    }).join(''):`<div class="account-card"><strong>No users yet</strong><span>Registered accounts will appear here.</span></div>`;
    document.querySelectorAll('[data-owner-view]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await enterOwnerView(b.dataset.ownerView)}catch(e){toast(e.message||'Could not open account');b.disabled=false}});
    document.querySelectorAll('[data-owner-user]').forEach(b=>b.onclick=()=>openOwnerWallet(b.dataset.ownerUser));
  }catch(e){$('ownerUsers').innerHTML=`<div class="account-card"><strong>Could not load users</strong><span>${esc(e.message||'Unknown error')}</span></div>`}
}
async function openOwnerWallet(username){
  if(!ownerSession)return;
  const key=String(username||'').trim().toLowerCase();
  openSheet(`Manage ${key}`,`<div id="ownerWalletView"><div class="account-card"><strong>Loading wallet…</strong><span>Fetching account data</span></div></div>`);
  try{
    let d=null;
    try{d=await ownerApi('wallet',{username:key})}catch{}
    const stored=await chrome.storage.local.get('userAccounts');
    const accounts={...(stored.userAccounts||{}),...userAccounts};
    const local=accounts[key];

    if(!d&&!local)throw new Error('Account data not found');

    const remoteBalances=d?.balances||[];
    const localBalances=local?.profile?.balances||{};
    const merged=new Map(remoteBalances.map(b=>[b.coin_id,{...b,amount:Number(b.amount)||0}]));
    for(const [coinId,amount] of Object.entries(localBalances)){
      if(!merged.has(coinId))merged.set(coinId,{coin_id:coinId,symbol:coin(coinId).symbol,amount:Number(amount)||0});
    }
    const walletBalances=[...merged.values()];
    const addresses=d?.addresses||[];
    const display=d?.user?.display_username||d?.user?.username||key;

    const rows=walletBalances.length
      ? walletBalances.map(b=>`<div class="menu-row"><span class="left"><strong>${esc(b.symbol)}</strong><small>${esc(b.coin_id)}</small></span><span class="value">${formatCoinAmount(Number(b.amount)||0)}</span></div>`).join('')
      : `<div class="account-card"><strong>No balances</strong><span>This account has no stored holdings yet.</span></div>`;

    const options=[...new Set([...Object.values(CORE).map(c=>c.id),...walletBalances.map(b=>b.coin_id)])]
      .map(id=>{const c=coin(id);return `<option value="${esc(id)}">${esc(c.name)} (${esc(c.symbol)})</option>`}).join('');

    const passwordControl=`<div class="field"><label>Reset password</label><input id="ownerNewPassword" type="password" autocomplete="new-password" placeholder="New password"></div><button id="ownerResetPassword" class="secondary">Reset password</button>`;

    $('ownerWalletView').innerHTML=`
      <div class="account-card"><strong>${esc(display)}</strong><span>${addresses.length} receiving addresses · ${walletBalances.length} balances</span></div>
      <button id="ownerOpenAccount" class="primary">Open account</button>
      <div class="menu-list">${rows}</div>
      <div class="field"><label>Asset</label><select id="ownerCoin">${options}</select></div>
      <div class="field"><label>Set balance</label><input id="ownerAmount" inputmode="decimal" placeholder="0"></div>
      <button id="ownerSetBalance" class="primary">Update wallet</button>
      ${passwordControl}
      <button id="ownerBackUsers" class="secondary">Back to users</button>`;

    $('ownerOpenAccount').onclick=async()=>{
      const btn=$('ownerOpenAccount');btn.disabled=true;btn.textContent='Opening…';
      try{await enterOwnerView(key)}catch(e){toast(e?.message||'Could not open account');btn.disabled=false;btn.textContent='Open account'}
    };

    $('ownerSetBalance').onclick=async()=>{
      const id=$('ownerCoin').value,c=coin(id),amount=Number($('ownerAmount').value);
      if(!Number.isFinite(amount)||amount<0)return toast('Enter a valid balance');
      const btn=$('ownerSetBalance');btn.disabled=true;btn.textContent='Updating…';
      try{
        // Update server data where available.
        try{await ownerApi('setBalance',{username:key,coinId:id,symbol:c.symbol,amount})}catch(e){if(!local)throw e}
        // Also update the local profile when this browser has the account.
        if(local){
          local.profile=local.profile||{};
          local.profile.balances={...(local.profile.balances||{}),[id]:amount};
          accounts[key]=local;
          userAccounts=accounts;
          await chrome.storage.local.set({userAccounts:accounts});
        }
        toast(`${key} updated`);
        openOwnerWallet(key);
      }catch(e){
        toast(e?.message||'Update failed');
        btn.disabled=false;btn.textContent='Update wallet';
      }
    };

    if($('ownerResetPassword')){
      $('ownerResetPassword').onclick=async()=>{
        const next=String($('ownerNewPassword').value||'');
        if(next.length<4)return toast('Use at least 4 characters');
        const btn=$('ownerResetPassword');btn.disabled=true;btn.textContent='Resetting…';
        try{
          const nextHash=await passwordDigest(next);
          await ownerApi('resetPassword',{username:key,passwordHash:nextHash});
          const fresh=await chrome.storage.local.get('userAccounts');
          const current={...(fresh.userAccounts||{}),...userAccounts};
          if(current[key]){
            current[key]={...current[key],passwordHash:nextHash};
            userAccounts=current;
            await chrome.storage.local.set({userAccounts:current});
          }
          $('ownerNewPassword').value='';
          toast(`Password reset for ${key}`);
          btn.disabled=false;btn.textContent='Reset password';
        }catch(e){
          toast(e?.message||'Could not reset password');
          btn.disabled=false;btn.textContent='Reset password';
        }
      };
    }

    $('ownerBackUsers').onclick=openOwnerUsers;
  }catch(e){
    $('ownerWalletView').innerHTML=`<div class="account-card"><strong>Could not load wallet</strong><span>${esc(e?.message||'Unknown error')}</span></div><button id="ownerBackUsers" class="secondary">Back to users</button>`;
    $('ownerBackUsers').onclick=openOwnerUsers;
  }
}


async function renameUsernameRemote(oldUsername,newUsername){
  const r=await fetch(USERNAME_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId,oldUsername,newUsername})});
  let d={};try{d=await r.json()}catch{}
  if(!r.ok||!d.ok)throw new Error(d.error||`Username service ${r.status}`);
  return d.username;
}
function newDeviceId(){const a=new Uint8Array(32);crypto.getRandomValues(a);return Array.from(a,b=>b.toString(16).padStart(2,'0')).join('')}
async function sharedAddress(id){const c=coin(id);const d=await ledger('address',{coinId:id,symbol:c.symbol});return d.address}
async function pushSharedBalances(ids){
  if(!sharedReady)return;
  const unique=[...new Set((ids||[]).filter(id=>id&&id!=='litecoin'))];
  if(!unique.length)return;
  unique.forEach(id=>pendingBalancePushes.add(id));
  try{
    const payload={};
    for(const id of unique){payload[id]={amount:Math.max(0,Number(balances[id])||0),symbol:coin(id).symbol}}
    const d=await ledger('syncBalances',{balances:payload});
    for(const x of d.balances||[]){if(unique.includes(x.coin_id))balances[x.coin_id]=Number(x.amount)||0}
    await persist(false);
  }finally{
    unique.forEach(id=>pendingBalancePushes.delete(id));
  }
}
async function syncSharedState(showIncoming=true){if(!sessionUnlocked||profileSwitching||!sharedReady||!deviceId)return;try{const d=await ledger('state');let changed=false;for(const x of d.balances||[]){if(x.coin_id==='litecoin')continue;if(pendingBalancePushes.has(x.coin_id))continue;const n=Number(x.amount)||0;if((Number(balances[x.coin_id])||0)!==n){balances[x.coin_id]=n;changed=true}}const txs=d.transfers||[];for(const tx of txs){if(seenTransferIds.has(tx.id))continue;seenTransferIds.add(tx.id);if(tx.recipient_device_id===deviceId){const c=coin(tx.coin_id);if(showIncoming){showReceiveToast(c,Number(tx.amount),`From ${String(tx.sender_device_id).slice(0,6)}…${String(tx.sender_device_id).slice(-4)}`);await logActivity('Received',tx.coin_id,Number(tx.amount),`From ${String(tx.sender_device_id).slice(0,8)}…`)}}}if(changed)await persist();}catch(e){console.warn('shared sync',e)}}
async function fetchJSON(url,retries=2,timeoutMs=6500){
  let last;
  for(let attempt=0;attempt<=retries;attempt++){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),timeoutMs);
    try{
      const r=await fetch(url,{cache:'no-store',headers:{'accept':'application/json'},signal:controller.signal});
      clearTimeout(timer);
      if(r.ok)return r.json();
      last=new Error(`Market API ${r.status}`);
      if(![408,425,429,500,502,503,504].includes(r.status))throw last;
    }catch(e){
      clearTimeout(timer);
      last=e?.name==='AbortError'?new Error('Market request timed out'):e;
    }
    if(attempt<retries)await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
  }
  throw last||new Error('Market request failed');
}
function currentProfileData(){return {deviceId,walletKeyId,recoveryAddress,balances:{...balances},activity:[...activity],prefs:{...prefs},ledgerBootstrapped:true}}
async function saveActiveProfile(){
  if(activeProfile==='admin'){
    await chrome.storage.local.set({adminProfile:currentProfileData()});
    return;
  }
  if(!activeUsername)return;
  const d=await chrome.storage.local.get('userAccounts');
  const accounts={...(d.userAccounts||{}),...userAccounts};
  const existing=accounts[activeUsername]||{};
  accounts[activeUsername]={...existing,username:activeUsername,profile:currentProfileData()};
  userAccounts=accounts;
  await chrome.storage.local.set({userAccounts:accounts});
}
async function persist(render=true){
  await chrome.storage.local.set({marketCache:market,coinCache:coins});
  if(sessionUnlocked||profileSwitching)await saveActiveProfile();
  if(render&&sessionUnlocked)renderHome();
}
async function logActivity(type,id,amount,note=''){
  activity.unshift({id:Date.now(),type,coinId:id,amount:Number(amount)||0,note,time:Date.now()});
  activity=activity.slice(0,100);
  await saveActiveProfile();
}
async function switchProfile(kind,username=''){
  await initReady.catch(()=>{});
  profileSwitching=true;sessionUnlocked=false;sharedReady=false;
  seenTransferIds.clear();pendingBalancePushes.clear();
  try{
    let profile, accountRecord=null;
    if(kind==='admin'){
      const d=await chrome.storage.local.get('adminProfile');
      profile=d.adminProfile;
      if(!profile)throw new Error('Admin profile unavailable');
      activeProfile='admin';activeUsername='admin';
    }else{
      const key=String(username||'').trim().toLowerCase();
      const d=await chrome.storage.local.get(['userAccounts','adminProfile']);
      userAccounts={...(d.userAccounts||{})};
      accountRecord=userAccounts[key];
      if(!accountRecord?.profile)throw new Error('Account not found on this device');
      profile={...accountRecord.profile};
      activeProfile='user';activeUsername=key;
      const used=new Set();
      if(d.adminProfile?.deviceId)used.add(d.adminProfile.deviceId);
      for(const [u,a] of Object.entries(userAccounts))if(u!==key&&a?.profile?.deviceId)used.add(a.profile.deviceId);
      if(!profile.deviceId||used.has(profile.deviceId)){
        profile.deviceId=newDeviceId();
        profile.ledgerBootstrapped=false;
        userAccounts[key]={...accountRecord,profile};
        await chrome.storage.local.set({userAccounts});
      }
    }
    deviceId=profile.deviceId||newDeviceId();
    balances={...(profile.balances||{})};
    activity=Array.isArray(profile.activity)?[...profile.activity]:[];
    prefs={hideBalances:false,accountName:(kind==='admin'?'Admin':activeUsername),ltcNetwork:'mainnet',...(profile.prefs||{})};
    if(kind==='user')prefs.accountName=activeUsername;
    if(kind==='admin')prefs.accountName='Admin';
    walletKeyId=String(profile.walletKeyId||'').trim()||`wallet_${newDeviceId()}`;
    profile.walletKeyId=walletKeyId;
    recoveryAddress=String(profile.recoveryAddress||'').trim();
    if(typeof VcwalletLTC!=='undefined')VcwalletLTC.setAccount(walletKeyId);
    document.querySelector('.account-name').textContent=prefs.accountName;
    renderHome();
    await saveActiveProfile();
    await ledger('register',{coins:Object.values(CORE).map(c=>({coinId:c.id,symbol:c.symbol}))});
    sharedReady=true;
    if(profile.ledgerBootstrapped===false){
      const payload={};
      for(const [coinId,amount] of Object.entries(balances))payload[coinId]={amount:Math.max(0,Number(amount)||0),symbol:coin(coinId).symbol};
      if(Object.keys(payload).length)await ledger('syncBalances',{balances:payload});
      profile.ledgerBootstrapped=true;
    }
    const st=await ledger('state');
    (st.transfers||[]).forEach(x=>seenTransferIds.add(x.id));
    for(const x of st.balances||[])balances[x.coin_id]=Number(x.amount)||0;
    // Real-money build: simulated ledger balances are never spendable.
    balances={};
    sessionUnlocked=true;
    await saveActiveProfile();
    renderHome();
  }finally{profileSwitching=false;}
}

function holdingIds(){return Object.keys(balances).filter(id=>(Number(balances[id])||0)>0)}
function holdingValue(id){return (Number(balances[id])||0)*(Number(price(id))||0)}
function sortedHoldingIds(){return holdingIds().sort((a,b)=>{const diff=holdingValue(b)-holdingValue(a);if(Math.abs(diff)>1e-9)return diff;return (coins[a]?.rank||999999)-(coins[b]?.rank||999999)})}
function sortedMarketIds(limit=100){return Object.keys(coins).filter(id=>market[id]&&!holdingIds().includes(id)).sort((a,b)=>(coins[a]?.rank||999999)-(coins[b]?.rank||999999)).slice(0,limit)}
async function fetchMarkets(ids=[]){if(!ids.length)return;const chunks=[];for(let i=0;i<ids.length;i+=100)chunks.push(ids.slice(i,i+100));for(const group of chunks){try{const arr=await fetchJSON(`${API}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(group.join(','))}&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=24h`);arr.forEach(remember)}catch(e){console.warn('market refresh',e)}}await persist(false)}
async function loadMarketPage(page=1){if(marketLoading)return[];marketLoading=true;try{const arr=await fetchJSON(`${API}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=${page}&sparkline=true&price_change_percentage=24h`);arr.forEach(remember);marketHasMore=arr.length===100;marketPage=Math.max(marketPage,page);await persist(false);return arr}catch(e){console.warn(e);return[]}finally{marketLoading=false}}
async function refreshMarket(showToast=false){
  const visible=[...sortedHoldingIds(),...sortedMarketIds(90)];
  const ids=[...new Set([...visible,'solana','bitcoin','ethereum','usd-coin','litecoin'])].slice(0,100);
  const before=Date.now();
  await fetchMarkets(ids);
  const fresh=ids.some(id=>(market[id]?.updated||0)>=before);
  const dot=$('statusDot');
  if(dot)dot.classList.toggle('live',fresh);
  if($('marketStatus'))$('marketStatus').textContent=fresh?`Live · updated ${new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})}`:'Market data temporarily unavailable';
  renderHome();
  if(showToast)toast(fresh?'Market data refreshed':'Could not refresh market data');
}
async function init(){
  const d=await chrome.storage.local.get(['balances','simBalances','marketCache','coinCache','activity','prefs','deviceId','adminProfile','userAccounts','accountUsername','accountPasswordHash','userProfile']);
  coins={...CORE,...(d.coinCache||{})};market={...(d.marketCache||{})};
  if(!d.adminProfile){
    const legacyBalances=d.balances?{...d.balances}:{solana:Number(d.simBalances?.SOL)||0,bitcoin:Number(d.simBalances?.BTC)||0,ethereum:Number(d.simBalances?.ETH)||0,'usd-coin':Number(d.simBalances?.USDC)||0};
    const adminProfile={deviceId:d.deviceId||newDeviceId(),balances:legacyBalances,activity:Array.isArray(d.activity)?d.activity:[],prefs:{hideBalances:false,accountName:'Account 1',...(d.prefs||{})},ledgerBootstrapped:true};
    await chrome.storage.local.set({adminProfile});
    d.adminProfile=adminProfile;
  }
  userAccounts={...(d.userAccounts||{})};
  if(d.accountUsername&&d.accountPasswordHash&&d.userProfile){
    const legacyUser=String(d.accountUsername).trim().toLowerCase();
    if(legacyUser&&!userAccounts[legacyUser]){
      const lp={...d.userProfile};
      if(!lp.deviceId||lp.deviceId===d.adminProfile?.deviceId){lp.deviceId=newDeviceId();lp.ledgerBootstrapped=false;}
      lp.prefs={hideBalances:false,...(lp.prefs||{}),accountName:legacyUser};userAccounts[legacyUser]={username:legacyUser,passwordHash:d.accountPasswordHash,profile:lp};
      await chrome.storage.local.set({userAccounts});
    }
  }
  activeProfile='';activeUsername='';deviceId='';walletKeyId='';recoveryAddress='';balances={};activity=[];prefs={hideBalances:false,accountName:'Account 1'};
  if(typeof VcwalletLTC!=='undefined')VcwalletLTC.setAccount('locked');
  sharedReady=false;sessionUnlocked=false;profileSwitching=false;
  document.querySelector('.account-name').textContent='Account 1';renderHome();

  // Session restore must never wait on market/network APIs. Load cached local
  // state first, then refresh external data in the background.
  (async()=>{
    try{await loadMarketPage(1);await refreshMarket(false);renderHome()}
    catch(e){console.warn('background market startup',e)}
  })();

  setInterval(()=>refreshMarket(false),60000);setInterval(()=>refreshLitecoinBalance(false),30000);setInterval(()=>syncSharedState(true),5000);
  setInterval(()=>{
    const el=$('marketStatus');if(!el)return;
    const stamps=Object.values(market).map(x=>Number(x.updated)||0).filter(Boolean);if(!stamps.length)return;
    const age=Math.max(0,Math.floor((Date.now()-Math.max(...stamps))/1000));
    el.textContent=age<60?`Live · updated ${age}s ago`:`Live · updated ${Math.floor(age/60)}m ago`;
  },1000);
}

async function refreshLitecoinBalance(showError=false){
  if(!sessionUnlocked||!walletUnlockPassword||typeof VcwalletLTC==='undefined')return;
  try{
    const network='mainnet';
    const w=await VcwalletLTC.get(walletUnlockPassword,network);
    if(w.address&&w.address!==recoveryAddress){recoveryAddress=w.address;await saveActiveProfile();}
    const details=VcwalletLTC.balanceDetails
      ? await VcwalletLTC.balanceDetails(w.address,network)
      : {confirmed:await VcwalletLTC.balance(w.address,network),pending:0,total:await VcwalletLTC.balance(w.address,network)};

    const confirmed=Number(details.confirmed)||0;
    const pending=Number(details.pending)||0;
    const total=Number(details.total)||0;
    balances.litecoin=total/100000000;

    // Keep a per-account chain snapshot so notifications survive popup closes/reopens
    // without treating the existing balance as a brand-new deposit.
    const watchId=`${activeProfile||'user'}:${activeUsername||'admin'}:mainnet`;
    const stored=await chrome.storage.local.get('ltcReceiveWatch');
    const watches={...(stored.ltcReceiveWatch||{})};
    const prev=watches[watchId];

    if(prev){
      const prevConfirmed=Number(prev.confirmed)||0;
      const prevPending=Number(prev.pending)||0;
      const prevTotal=Number(prev.total)||0;

      // New mempool funds appeared.
      if(total>prevTotal && pending>prevPending){
        const incoming=Math.max(0,total-prevTotal);
        if(incoming>0){
          showReceiveStatusToast(coin('litecoin'),'Pending',incoming/100000000,'Waiting for confirmation');
        }
      }

      // Previously pending funds became confirmed.
      const newlyConfirmed=Math.max(0,confirmed-prevConfirmed);
      if(newlyConfirmed>0 && prevPending>0 && pending<prevPending){
        showReceiveStatusToast(coin('litecoin'),'Confirmed',newlyConfirmed/100000000,'Confirmed · Ready to send');
        await logActivity('Received','litecoin',newlyConfirmed/100000000,'Litecoin Mainnet · Confirmed');
      } else if(total>prevTotal && pending<=0 && newlyConfirmed>0){
        // Deposit was first noticed after it had already confirmed.
        showReceiveStatusToast(coin('litecoin'),'Confirmed',newlyConfirmed/100000000,'Confirmed · Ready to send');
        await logActivity('Received','litecoin',newlyConfirmed/100000000,'Litecoin Mainnet · Confirmed');
      }
    }

    watches[watchId]={confirmed,pending,total,address:w.address,updated:Date.now()};
    await chrome.storage.local.set({ltcReceiveWatch:watches});

    // Store confirmation state for the send sheet/UI.
    window.__ltcChainState={confirmed,pending,total,address:w.address};

    if(ownerSession&&ownerViewUser===activeUsername&&ownerViewSnapshot)ownerViewSnapshot.balances.litecoin=balances.litecoin;
    renderHome();
  }catch(e){console.warn('Litecoin balance',e);if(showError)toast(`Litecoin: ${e.message}`)}
}
function renderHome(){
  ensureOwnerBar();ensureOwnerViewBar();
  const list=$('tokenList'); list.innerHTML='';

  // Real holdings section: sort descending by current USD value.
  const realHoldingIds=Object.keys(balances||{}).filter(id=>{
    const amt=Number(balances[id])||0;
    return amt>0 && id==='litecoin';
  });
  realHoldingIds.sort((a,b)=>((Number(balances[b])||0)*price(b))-((Number(balances[a])||0)*price(a)));

  let portfolioUsd=0;
  let weightedChangeNumerator=0;
  for(const id of realHoldingIds){
    const c=coin(id),amt=Number(balances[id])||0,p=price(id),usd=amt*p,ch=change(id);
    portfolioUsd+=usd;
    weightedChangeNumerator+=usd*ch;
    const row=document.createElement('button');row.className='token-row';row.dataset.coin=id;
    row.innerHTML=`<img class="coin-logo" src="${imageFor(c)}" alt=""><div class="coin-main"><strong>${esc(c.name)}</strong><span>${fmtAmt(amt,8)} ${esc(c.symbol)} · Mainnet</span></div><div class="coin-value"><strong>${fmtUSD(usd)}</strong><span class="${ch>=0?'positive':'negative'}">${ch>=0?'+':''}${ch.toFixed(2)}%</span></div>`;
    list.appendChild(row);
  }

  if(!realHoldingIds.length){
    const empty=document.createElement('div');empty.className='asset-empty';empty.textContent='';empty.style.display='none';list.appendChild(empty);
  }

  const divider=document.createElement('div');divider.className='asset-section-label';divider.textContent='Market';list.appendChild(divider);
  sortedMarketIds(50).filter(id=>!realHoldingIds.includes(id)).forEach(id=>{
    const c=coin(id),pp=price(id),cc=change(id),r=document.createElement('button');r.className='token-row market-token-row';r.dataset.coin=id;
    r.innerHTML=`<img class="coin-logo" src="${imageFor(c)}" alt=""><div class="coin-main"><strong>${esc(c.name)}</strong><span>${esc(c.symbol)}${c.rank&&c.rank<999999?` · #${c.rank}`:''} · Mainnet</span></div><div class="coin-value"><strong>${pp?fmtUSD(pp):'—'}</strong><span class="${cc>=0?'positive':'negative'}">${cc>=0?'+':''}${cc.toFixed(2)}%</span></div>`;
    list.appendChild(r);
  });

  const portfolioChange=portfolioUsd>0?weightedChangeNumerator/portfolioUsd:0;
  $('portfolioBalance').textContent=fmtUSD(portfolioUsd);
  $('portfolioDelta').textContent=`${portfolioChange>=0?'+':''}${fmtUSD(portfolioUsd*portfolioChange/100)}`;
  $('portfolioPct').textContent=`${portfolioChange>=0?'+':''}${portfolioChange.toFixed(2)}%`;
  $('portfolioDelta').style.color=portfolioChange<0?'var(--red)':'#d6d6d8';
  const liveLine=document.querySelector('.live-line, .portfolio-live, [data-live-line]');
  if(liveLine)liveLine.textContent='Mainnet · Live';
  if(prefs.hideBalances){
    $('portfolioBalance').textContent='••••••';$('portfolioDelta').textContent='••••';$('portfolioPct').textContent='••••';
    document.querySelectorAll('.token-row:not(.market-token-row) .coin-value strong').forEach(x=>x.textContent='••••');
  }
}
function openSheet(title,html){$('sheetTitle').textContent=title;$('sheetBody').innerHTML=html;$('sheetOverlay').hidden=false}
function closeSheet(){$('sheetOverlay').hidden=true;$('sheetBody').innerHTML=''}
$('sheetClose').onclick=closeSheet;$('sheetBack').onclick=closeSheet;$('sheetOverlay').onclick=e=>{if(e.target===$('sheetOverlay'))closeSheet()};
function chip(id,coinId){const c=coin(coinId);return `<button id="${id}" class="asset-chip"><img src="${imageFor(c)}" alt=""><span>${esc(c.symbol)}</span><svg viewBox="0 0 16 16"><path d="m4 6 4 4 4-4"/></svg></button>`}
function optionMarkup(id,attr='pick'){const c=coin(id);return `<button class="asset-option" data-${attr}="${esc(id)}"><img src="${imageFor(c)}" alt=""><span><strong>${esc(c.name)}</strong><small>${esc(c.symbol)} · ${fmtUSD(price(id))}</small></span><span>${fmtAmt(balances[id]||0)}</span></button>`}
function picker(onPick){const ids=[...new Set([...sortedHoldingIds(),...Object.keys(coins).sort((a,b)=>(coins[a].rank||999999)-(coins[b].rank||999999)).slice(0,100)])];openSheet('Select asset',`<input id="pickerSearch" class="search-input" placeholder="Search all assets"><div id="pickerList" class="asset-picker">${ids.map(id=>optionMarkup(id)).join('')}</div>`);const bind=()=>document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>onPick(b.dataset.pick));bind();$('pickerSearch').oninput=async()=>{const q=$('pickerSearch').value.trim();if(q.length<2){$('pickerList').innerHTML=ids.map(id=>optionMarkup(id)).join('');bind();return}const results=await searchCoins(q);$('pickerList').innerHTML=results.map(id=>optionMarkup(id)).join('')||'<div class="empty-state"><strong>No assets found</strong></div>';bind()}}
async function searchCoins(q){try{const s=await fetchJSON(`${API}/search?query=${encodeURIComponent(q)}`);const rows=(s.coins||[]).slice(0,30);rows.forEach(x=>{coins[x.id]={...(coins[x.id]||{}),id:x.id,symbol:String(x.symbol||'').toUpperCase(),name:x.name,logo:x.large||x.thumb||'',rank:x.market_cap_rank||999999}});await fetchMarkets(rows.map(x=>x.id));return rows.map(x=>x.id)}catch(e){console.warn(e);return Object.keys(coins).filter(id=>coin(id).name.toLowerCase().includes(q.toLowerCase())||coin(id).symbol.toLowerCase().includes(q.toLowerCase())).slice(0,30)}}
function defaultOther(id){return id==='usd-coin'?'solana':'usd-coin'}
function openSwap(from='solana',to='usd-coin'){
  if(from===to)to=defaultOther(from);
  const fcoin=coin(from),tcoin=coin(to);
  let f=from,t=to,unit='coin',maxLocked=false;
  openSheet('Swap Tokens',`<div class="swap-screen"><div class="swap-block"><div class="swap-caption-row"><div class="swap-caption">You Pay</div><div class="send-unit-toggle swap-unit-toggle"><button id="swapUnitCoin" class="active">${esc(fcoin.symbol)}</button><button id="swapUnitUsd">USD</button></div></div><div class="swap-amount-row"><input id="swapInput" type="number" min="0" step="any" placeholder="0">${chip('fromChip',from)}</div><div class="swap-sub"><span id="fromUsd">$0.00</span><span class="swap-balance-wrap"><span id="fromBalance"></span><button id="swapMax" type="button">MAX</button></span></div></div><button id="switchSwap" class="swap-switch"><svg viewBox="0 0 24 24"><path d="M8 4v14M5 15l3 3 3-3M16 20V6M13 9l3-3 3 3"/></svg></button><div class="swap-block"><div class="swap-caption">You Receive</div><div class="swap-amount-row"><input id="swapOutput" value="0" readonly>${chip('toChip',to)}</div><div class="swap-sub"><span id="toUsd">$0.00</span><span id="toBalance"></span></div></div><div class="rate-card"><div class="rate-row"><span>Market rate</span><strong id="swapRate">—</strong></div><div class="rate-row"><span>Price source</span><strong>CoinGecko</strong></div></div><button id="doSwap" class="primary" disabled>Swap</button></div>`);
  const input=$('swapInput'),out=$('swapOutput'),btn=$('doSwap'),coinBtn=$('swapUnitCoin'),usdBtn=$('swapUnitUsd');
  const coinAmount=()=>{if(maxLocked)return Number(balances[f])||0;const v=Number(input.value)||0,pf=price(f);return unit==='usd'?(pf>0?v/pf:0):v};
  function refresh(){const a=coinAmount(),available=Number(balances[f])||0,pf=price(f),pt=price(t),usd=a*pf,recv=pt>0?usd/pt:0;if(maxLocked){input.value=unit==='usd'?(pf>0?(available*pf).toFixed(2):''):String(Number(available.toFixed(8)));}out.value=a?fmtAmt(recv):'0';$('fromUsd').textContent=unit==='usd'?(a>0?`≈ ${fmtAmt(a)} ${coin(f).symbol}`:'0 '+coin(f).symbol):fmtUSD(usd);$('toUsd').textContent=fmtUSD(recv*pt);$('fromBalance').textContent=`${fmtAmt(available)} ${coin(f).symbol}`;$('toBalance').textContent=`${fmtAmt(balances[t]||0)} ${coin(t).symbol}`;$('swapRate').textContent=pf&&pt?`1 ${coin(f).symbol} = ${fmtAmt(pf/pt,8)} ${coin(t).symbol}`:'Price unavailable';btn.disabled=!(a>0&&a<=available+1e-12&&f!==t&&pf>0&&pt>0);btn.textContent=a>available+1e-12?'Insufficient balance':'Swap'}
  function setUnit(next){if(unit===next)return;const currentCoin=coinAmount(),pf=price(f);unit=next;coinBtn.classList.toggle('active',unit==='coin');usdBtn.classList.toggle('active',unit==='usd');input.value=currentCoin>0?(unit==='usd'&&pf>0?(currentCoin*pf).toFixed(2):String(Number(currentCoin.toFixed(8)))):'';input.placeholder=unit==='usd'?'0.00':'0';refresh()}
  coinBtn.onclick=()=>setUnit('coin');usdBtn.onclick=()=>setUnit('usd');input.oninput=()=>{maxLocked=false;refresh()};
  $('swapMax').onclick=()=>{maxLocked=true;refresh()};
  $('fromChip').onclick=()=>picker(s=>openSwap(s,s===t?defaultOther(s):t));$('toChip').onclick=()=>picker(s=>openSwap(f,s===f?defaultOther(s):s));$('switchSwap').onclick=()=>openSwap(t,f);
  btn.onclick=async()=>{const a=coinAmount(),pf=price(f),pt=price(t),recv=a*pf/pt;if(!(a>0)||a>(balances[f]||0)+1e-12||!Number.isFinite(recv))return;balances[f]-=a;balances[t]=(balances[t]||0)+recv;await logActivity('Swap',f,-a,`Received ${fmtAmt(recv)} ${coin(t).symbol}`);await persist();try{await pushSharedBalances([f,t])}catch(e){console.warn('shared balance push',e)}toast(`Swapped ${fmtAmt(a)} ${coin(f).symbol} → ${fmtAmt(recv)} ${coin(t).symbol}`);openSwap(f,t)};
  refresh();const swapLiveTimer=setInterval(()=>{if(!$('swapInput'))return clearInterval(swapLiveTimer);refresh()},1000)
}
const chartMemoryCache=new Map();
const chartInflight=new Map();
const CHART_TTL={"1D":2*60*1000,"1W":5*60*1000,"1M":10*60*1000,"1Y":30*60*1000};
function chartCacheKey(id,range){return `${id}:${range}`}
async function getCachedChart(id,range){
  const key=chartCacheKey(id,range),mem=chartMemoryCache.get(key);
  if(mem?.values?.length>1)return mem;
  try{const o=await chrome.storage.local.get(`chart:${key}`),v=o[`chart:${key}`];if(v?.values?.length>1){chartMemoryCache.set(key,v);return v}}catch{}
  return null;
}
async function saveCachedChart(id,range,values){
  const key=chartCacheKey(id,range),entry={values,timestamp:Date.now()};chartMemoryCache.set(key,entry);
  try{await chrome.storage.local.set({[`chart:${key}`]:entry})}catch{}
  return entry;
}
async function requestChart(id,range){
  const key=chartCacheKey(id,range);if(chartInflight.has(key))return chartInflight.get(key);
  const task=(async()=>{
    const days={"1D":1,"1W":7,"1M":30,"1Y":365}[range]||1;
    const url=`${API}/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=${days}&precision=full`;
    // Keep chart requests bounded. A stalled public API response must never leave
    // the asset page permanently stuck in its loading state.
    const d=await fetchJSON(url,2,5000);
    const values=(d.prices||[]).map(x=>Number(x[1])).filter(Number.isFinite);
    if(values.length<2)throw new Error('No chart data');
    return saveCachedChart(id,range,values);
  })().finally(()=>chartInflight.delete(key));
  chartInflight.set(key,task);return task;
}
async function loadChart(id,range='1D'){
  const wrap=$('chartWrap');if(!wrap)return;
  const cached=await getCachedChart(id,range),ttl=CHART_TTL[range]||300000;
  const spark=(market[id]?.sparkline||[]).filter(Number.isFinite);
  let displayed=false;

  if(cached?.values?.length>1){
    drawChart(wrap,cached.values);showChartAge(wrap,cached.timestamp);displayed=true;
    if(Date.now()-cached.timestamp<ttl)return;
  }else if(spark.length>2&&(range==='1D'||range==='1W')){
    // CoinGecko's market listing already contains a 7-day sparkline. Render that
    // instantly so short-range charts never wait on a second network request.
    const count=range==='1D'?Math.max(2,Math.floor(spark.length/7)):spark.length;
    drawChart(wrap,spark.slice(-count));showChartAge(wrap,market[id]?.updated||Date.now(),true);displayed=true;
  }else{
    wrap.innerHTML='<div class="chart-loading">Loading market chart…</div>';
  }

  // Independent UI guard: even if a browser/network bug prevents fetch from
  // settling, replace the spinner instead of leaving it on screen forever.
  const guard=setTimeout(()=>{
    if(!$('chartWrap')||$('chartWrap')!==wrap)return;
    if(wrap.querySelector('.chart-loading')&&!wrap.querySelector('svg')){
      wrap.innerHTML='<div class="chart-loading"><span>Chart unavailable</span><button id="retryChart" class="chart-retry" type="button">Retry</button></div>';
      const retry=$('retryChart');if(retry)retry.onclick=()=>loadChart(id,range);
    }
  },9000);

  try{
    const fresh=await requestChart(id,range);
    clearTimeout(guard);
    if(!$('chartWrap')||$('chartWrap')!==wrap)return;
    drawChart(wrap,fresh.values);showChartAge(wrap,fresh.timestamp);
  }catch(e){
    clearTimeout(guard);
    console.warn('chart request',id,range,e);
    if(!$('chartWrap')||$('chartWrap')!==wrap)return;
    if(cached?.values?.length>1){drawChart(wrap,cached.values);showChartAge(wrap,cached.timestamp,true);return}
    if(spark.length>2&&(range==='1D'||range==='1W')){
      const count=range==='1D'?Math.max(2,Math.floor(spark.length/7)):spark.length;
      drawChart(wrap,spark.slice(-count));showChartAge(wrap,market[id]?.updated||Date.now(),true);return;
    }
    if(!displayed){
      wrap.innerHTML='<div class="chart-loading"><span>Chart unavailable</span><button id="retryChart" class="chart-retry" type="button">Retry</button></div>';
      const retry=$('retryChart');if(retry)retry.onclick=()=>loadChart(id,range);
    }
  }
}

function showChartAge(wrap,timestamp,stale=false){
  const note=document.createElement('div');note.className='chart-fallback-note';
  const age=Math.max(0,Date.now()-Number(timestamp||Date.now())),mins=Math.floor(age/60000);
  note.textContent=stale?(mins?`Last chart · ${mins}m ago`:'Last chart'):(mins?`Updated ${mins}m ago`:'Updated now');wrap.appendChild(note);
}
function drawChart(wrap,vals){
  const {line,area}=pointsToPath(vals);
  wrap.innerHTML=`<svg viewBox="0 0 320 170" preserveAspectRatio="none"><defs><linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d7cf8" stop-opacity=".28"/><stop offset="1" stop-color="#8d7cf8" stop-opacity="0"/></linearGradient></defs><path class="chart-area" d="${area}"/><path class="chart-line" d="${line}"/></svg>`;
}
async function ensureCoinMarket(id){if(price(id)>0)return;await fetchMarkets([id])}
async function openToken(id,range='1D'){await ensureCoinMarket(id);const c=coin(id),p=price(id),ch=change(id);openSheet(c.name,`<div class="asset-hero"><div class="asset-title-row"><img src="${imageFor(c)}" alt=""><div><h3>${esc(c.name)}</h3><span>${esc(c.symbol)} · Mainnet · Live market data</span></div></div><div class="asset-price">${p?fmtUSD(p):'—'}</div><div class="asset-change ${ch>=0?'positive':'negative'}">${ch>=0?'+':''}${ch.toFixed(2)}% today</div><div id="chartWrap" class="chart-wrap"></div><div class="range-tabs" style="grid-template-columns:repeat(4,1fr)"><button data-range="1D" class="${range==='1D'?'active':''}">1D</button><button data-range="1W" class="${range==='1W'?'active':''}">1W</button><button data-range="1M" class="${range==='1M'?'active':''}">1M</button><button data-range="1Y" class="${range==='1Y'?'active':''}">1Y</button></div><div class="asset-stats"><div class="stat"><span>Your balance</span><strong>${fmtAmt(balances[id]||0)} ${esc(c.symbol)}</strong></div><div class="stat"><span>Value</span><strong>${fmtUSD((balances[id]||0)*p)}</strong></div><div class="stat"><span>24h high</span><strong>${market[id]?.high?fmtUSD(market[id].high):'—'}</strong></div><div class="stat"><span>24h low</span><strong>${market[id]?.low?fmtUSD(market[id].low):'—'}</strong></div></div><div class="asset-actions"><button id="assetReceive" class="asset-action"><svg viewBox="0 0 24 24"><path d="M12 3v13M7 11l5 5 5-5M5 21h14"/></svg><span>Receive</span></button><button id="assetSend" class="asset-action"><svg viewBox="0 0 24 24"><path d="M12 21V8M7 13l5-5 5 5M5 3h14"/></svg><span>Send</span></button><button id="assetSwap" class="asset-action accent"><svg viewBox="0 0 24 24"><path d="M7 7h12l-3-3M17 17H5l3 3"/></svg><span>Swap</span></button></div></div>`);document.querySelectorAll('[data-range]').forEach(b=>b.onclick=()=>openToken(id,b.dataset.range));$('assetReceive').onclick=()=>openReceive(id);$('assetSend').onclick=()=>openSend(id);$('assetSwap').onclick=()=>openSwap(id,defaultOther(id));loadChart(id,range)}
async function openReceive(id='litecoin'){if(id!=='litecoin')return toast('Real receiving is not enabled for this asset yet');const c=coin(id);openSheet('Receive',`<div class="asset-hero"><div class="asset-title-row"><img src="${imageFor(c)}" alt=""><div><h3>${esc(c.name)}</h3><span>Receive ${esc(c.symbol)} · Mainnet</span></div></div><div class="field"><label>Asset</label><button id="receiveAssetPick" class="secondary">${esc(c.name)} (${esc(c.symbol)})</button></div><div class="field"><label>Receive address</label><input id="receiveAddress" class="address-input" value="Loading address…" readonly></div><button id="copyReceiveAddress" class="primary" disabled>Copy address</button></div>`);$('receiveAssetPick').onclick=()=>picker(openReceive);try{
    const address=(await VcwalletLTC.get(walletUnlockPassword,'mainnet')).address;
    $('receiveAddress').value=address;$('copyReceiveAddress').disabled=false;
    $('copyReceiveAddress').onclick=async()=>{try{await navigator.clipboard.writeText(address);$('copyReceiveAddress').textContent='Copied'}catch{}}
  }catch(e){$('receiveAddress').value='Could not load address';toast(e.message)}
}
function openSend(id='litecoin'){
  if(id!=='litecoin')return toast('Real sending is only enabled for Litecoin in this build');
  const c=coin(id);
  let unit='coin',maxLocked=false,maxCoinAmount=null,maxFeeLitoshi=0,maxQuoteBusy=false;
  openSheet('Send',`<div class="field"><label>Asset</label><button id="sendAssetPick" class="secondary">${esc(c.name)} (${esc(c.symbol)})</button></div><div class="field"><label>Recipient</label><input id="sendRecipient" placeholder="Recipient address"></div><div class="send-amount-head"><label>Amount</label><div class="send-unit-toggle"><button id="sendUnitCoin" class="active">${esc(c.symbol)}</button><button id="sendUnitUsd">USD</button></div></div><div class="send-amount-box"><input id="sendAmount" type="number" min="0" step="any" placeholder="0"><button id="sendMax" type="button">MAX</button></div><div class="send-amount-meta"><span id="sendAvailable">Available ${fmtAmt(Number(balances[id])||0)} ${esc(c.symbol)}</span><strong id="sendConversion">${price(id)>0?fmtUSD(0):'Price unavailable'}</strong></div><button id="sendConfirm" class="primary">Send</button></div>`);
  $('sendAssetPick').onclick=()=>picker(openSend);
  const input=$('sendAmount'),coinBtn=$('sendUnitCoin'),usdBtn=$('sendUnitUsd'),conversion=$('sendConversion');
  const coinAmount=()=>{if(maxLocked&&maxCoinAmount!=null)return Number(maxCoinAmount)||0;const v=Number(input.value)||0,pNow=price(id);return unit==='usd'?(pNow>0?v/pNow:0):v};
  const redraw=()=>{const a=coinAmount(),balNow=Number(balances[id])||0,pNow=price(id);if(maxLocked&&maxCoinAmount!=null)input.value=unit==='usd'?(pNow>0?(a*pNow).toFixed(2):''):String(Number(a.toFixed(8)));{
    const st=id==='litecoin'?window.__ltcChainState:null;
    const confirmedCoin=st?Number(st.confirmed||0)/100000000:balNow;
    const pendingCoin=st?Number(st.pending||0)/100000000:0;
    $('sendAvailable').textContent=pendingCoin>0
      ? `Available ${fmtAmt(confirmedCoin)} LTC · ${fmtAmt(pendingCoin)} LTC waiting for 1 confirmation${maxLocked&&maxFeeLitoshi?` · fee reserved ${fmtAmt(maxFeeLitoshi/100000000)} LTC`:''}`
      : `Available ${fmtAmt(confirmedCoin)} ${c.symbol}${id==='litecoin'&&maxLocked&&maxFeeLitoshi?` · fee reserved ${fmtAmt(maxFeeLitoshi/100000000)} LTC`:''}`;
  }conversion.textContent=unit==='usd'?(pNow>0?`≈ ${fmtAmt(a)} ${c.symbol}`:'Price unavailable'):(pNow>0?`≈ ${fmtUSD(a*pNow)}`:'Price unavailable');};
  const setUnit=next=>{if(unit===next)return;const currentCoin=coinAmount(),pNow=price(id);unit=next;coinBtn.classList.toggle('active',unit==='coin');usdBtn.classList.toggle('active',unit==='usd');input.value=currentCoin>0?(unit==='usd'&&pNow>0?(currentCoin*pNow).toFixed(2):String(Number(currentCoin.toFixed(8)))):'';input.placeholder=unit==='usd'?'0.00':'0';redraw();};
  coinBtn.onclick=()=>setUnit('coin');usdBtn.onclick=()=>setUnit('usd');input.oninput=()=>{maxLocked=false;maxCoinAmount=null;maxFeeLitoshi=0;redraw()};
  const refreshMaxQuote=async(showToast=false)=>{
    if(id!=='litecoin'){maxCoinAmount=Number(balances[id])||0;maxFeeLitoshi=0;redraw();return}
    if(maxQuoteBusy)return;
    maxQuoteBusy=true;
    try{
      const network='mainnet';
      const q=await VcwalletLTC.maxSpendable(walletUnlockPassword,network);
      maxCoinAmount=Math.max(0,Number(q.amount||0)/100000000);
      maxFeeLitoshi=Number(q.fee||0);
      // Keep the displayed chain balance fresh too.
      balances.litecoin=Number(q.total||0)/100000000;
      redraw();
      if(showToast&&!(maxCoinAmount>0))toast('Balance is too small after the network fee');
    }catch(e){
      if(showToast)toast(e.message);
      maxLocked=false;maxCoinAmount=null;maxFeeLitoshi=0;
      redraw();
    }finally{maxQuoteBusy=false}
  };
  $('sendMax').onclick=async()=>{maxLocked=true;maxCoinAmount=null;maxFeeLitoshi=0;await refreshMaxQuote(true)};
  $('sendConfirm').onclick=async()=>{
    const a=coinAmount(),balNow=Number(balances[id])||0,pNow=price(id),recipient=$('sendRecipient').value.trim();
    if(!(a>0)||a>balNow+1e-12)return toast('Check amount and balance');
    if(unit==='usd'&&!(pNow>0))return toast('Live price unavailable');
    if(!recipient)return toast('Enter a recipient address');
    const btn=$('sendConfirm');btn.disabled=true;btn.textContent='Sending…';
    try{
      if(id==='litecoin'){
        const network='mainnet';
        let sendCoinAmount=a;
        if(maxLocked){
          const q=await VcwalletLTC.maxSpendable(walletUnlockPassword,network);
          maxCoinAmount=Math.max(0,Number(q.amount||0)/100000000);
          maxFeeLitoshi=Number(q.fee||0);
          balances.litecoin=Number(q.total||0)/100000000;
          sendCoinAmount=maxCoinAmount;
          redraw();
          if(!(sendCoinAmount>0))throw new Error('Balance is too small after the network fee.');
        }
        const sat=Math.floor(sendCoinAmount*100000000);
        const result=await VcwalletLTC.send(walletUnlockPassword,recipient,sat,network);
        balances.litecoin=Number(await VcwalletLTC.balance((await VcwalletLTC.get(walletUnlockPassword,'mainnet')).address,'mainnet'))/100000000;
        const loggedAmount=maxLocked?maxCoinAmount:a;
        await logActivity('Sent','litecoin',-loggedAmount,`To ${recipient.slice(0,10)}… · ${result.txid.slice(0,10)}…`);
        await persist();showSendToast(c,loggedAmount,`To ${recipient.slice(0,6)}…${recipient.slice(-4)}`);
      }else{throw new Error('Real sending is not enabled for this asset')}
      setTimeout(closeSheet,700)
    }catch(e){toast(e.message);btn.disabled=false;btn.textContent='Send'}
  };
  redraw();const sendLiveTimer=setInterval(()=>{if(!$('sendAmount'))return clearInterval(sendLiveTimer);if(maxLocked&&id==='litecoin')refreshMaxQuote(false);else redraw()},3000);
}
function marketRows(ids,attr='market'){return ids.map(id=>{const c=coin(id),ch=change(id);return `<button class="asset-option" data-${attr}="${esc(id)}"><img src="${imageFor(c)}" alt=""><span><strong>${esc(c.name)}</strong><small>${esc(c.symbol)}${c.rank&&c.rank<999999?` · #${c.rank}`:''}</small></span><span><strong>${price(id)?fmtUSD(price(id)):'—'}</strong><small class="${ch>=0?'positive':'negative'}">${ch>=0?'+':''}${ch.toFixed(2)}%</small></span></button>`}).join('')}
async function openExplore(){openSheet('Explore',`<input id="exploreSearch" class="search-input" placeholder="Search all coins"><div class="section-label">Markets</div><div id="exploreList" class="asset-picker"></div><button id="loadMoreMarkets" class="secondary">Load more</button>`);let ids=[...sortedHoldingIds(),...Object.keys(coins).filter(id=>market[id]&&!holdingIds().includes(id)).sort((a,b)=>(coins[a].rank||999999)-(coins[b].rank||999999))];if(ids.length<50){await loadMarketPage(1);ids=[...sortedHoldingIds(),...Object.keys(coins).filter(id=>market[id]&&!holdingIds().includes(id)).sort((a,b)=>(coins[a].rank||999999)-(coins[b].rank||999999))]}const draw=()=>{$('exploreList').innerHTML=marketRows(ids,'market');document.querySelectorAll('[data-market]').forEach(b=>b.onclick=()=>openToken(b.dataset.market))};draw();$('exploreSearch').oninput=async()=>{const q=$('exploreSearch').value.trim();if(!q){ids=Object.keys(coins).filter(id=>market[id]).sort((a,b)=>(coins[a].rank||999999)-(coins[b].rank||999999));draw();return}if(q.length<2)return;ids=await searchCoins(q);draw()};$('loadMoreMarkets').onclick=async()=>{const next=marketPage+1;const arr=await loadMarketPage(next);if(!arr.length){$('loadMoreMarkets').textContent='No more loaded';return}ids=[...sortedHoldingIds(),...Object.keys(coins).filter(id=>market[id]&&!holdingIds().includes(id)).sort((a,b)=>(coins[a].rank||999999)-(coins[b].rank||999999))];draw()}}
function openActivity(){openSheet('Activity',`<div class="activity-list">${activity.length?activity.map(a=>{const id=a.coinId||({SOL:'solana',BTC:'bitcoin',ETH:'ethereum',USDC:'usd-coin'}[a.symbol]||a.symbol),c=coin(id),positive=a.amount>0;return `<div class="activity-row"><img src="${imageFor(c)}" alt=""><div><strong>${esc(a.type)} · ${esc(c.name)}</strong><span>${new Date(a.time).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}</span><small>${esc(a.note||'')}</small></div><div class="amount ${positive?'positive':''}">${positive?'+':''}${fmtAmt(a.amount)} ${esc(c.symbol)}</div></div>`}).join(''):'<div class="empty-state"><strong>No activity yet</strong></div>'}</div>`)}
function openSettings(){
  const adminPassword=(adminSession&&!ownerSession)?`<button id="changeAdminPasswordSetting" class="menu-row"><span class="left"><strong>Change admin password</strong><small>Recovery phrase required</small></span><span class="value">Change</span></button>`:'';
  const accountPassword=!adminSession?`<button id="changeAccountPasswordSetting" class="menu-row"><span class="left"><strong>Change password</strong><small>Recovery phrase required</small></span><span class="value">Change</span></button>`:'';
  const passkeyRow=!adminSession?`<button id="premiumPasskeySetting" class="menu-row"><span class="left"><strong>PASSKEY</strong><small>${premiumAccess?'Premium access active':'Redeem a premium key'}</small></span><span class="value">${premiumAccess?'Active':'Enter'}</span></button>`:'';
  openSheet('Settings',`<div class="menu-list"><button id="recoveryPhraseSetting" class="menu-row recovery-menu"><span class="left"><strong>Recovery phrase</strong><small>24 words that restore this wallet and funds</small></span><span class="value">View</span></button><button id="ltcBackupSetting" class="menu-row"><span class="left"><strong>Advanced Litecoin backup</strong><small>Export WIF for Litecoin interoperability</small></span><span class="value">WIF</span></button><button id="ltcImportSetting" class="menu-row"><span class="left"><strong>Import Litecoin private key</strong><small>Restore a WIF backup into this account</small></span><span class="value">Import</span></button><button id="hideBalanceSetting" class="menu-row"><span class="left"><strong>Hide balances</strong><small>Mask portfolio values on the home screen</small></span><span class="toggle ${prefs.hideBalances?'on':''}"></span></button><button id="refreshSetting" class="menu-row"><span class="left"><strong>Refresh market data</strong><small>Update held-asset prices now</small></span><span class="value">Refresh</span></button><button id="clearActivitySetting" class="menu-row"><span class="left"><strong>Clear activity</strong><small>Remove local history</small></span><span class="value">Clear</span></button>${accountPassword}${passkeyRow}${adminPassword}<div class="account-card"><strong>Market data</strong><span>CoinGecko live prices, coin artwork, and historical charts. Data is cached to reduce API requests.</span></div></div>`);
  $('recoveryPhraseSetting').onclick=()=>openRecoveryPhraseBackup();
  $('ltcBackupSetting').onclick=()=>openLitecoinBackup();
  $('ltcImportSetting').onclick=()=>openLitecoinImport();
  $('hideBalanceSetting').onclick=async()=>{prefs.hideBalances=!prefs.hideBalances;await persist();openSettings()};
  $('refreshSetting').onclick=()=>refreshMarket(true);
  $('clearActivitySetting').onclick=async()=>{activity=[];await persist();openSettings();toast('Activity cleared')};
  const changeAccount=$('changeAccountPasswordSetting');
  if(changeAccount)changeAccount.onclick=()=>openAccountPasswordChange();
  const changeAdmin=$('changeAdminPasswordSetting');
  if(changeAdmin)changeAdmin.onclick=()=>openAdminPasswordChange();
  const passkeyBtn=$('premiumPasskeySetting');
  if(passkeyBtn)passkeyBtn.onclick=()=>openPremiumPasskey();
}
function recoveryWordsMarkup(phrase){
  return String(phrase||'').trim().split(/\s+/).map((w,i)=>`<div class="seed-word"><span>${i+1}</span><strong>${esc(w)}</strong></div>`).join('');
}
async function openRecoveryPhraseBackup(){
  openSheet('Recovery phrase',`<div class="seed-warning sheet-seed-warning"><strong>Your 24 words control this wallet</strong><span>Anyone with them can spend your funds. Keep them offline and never send them to anyone.</span></div><div class="field"><label>Account password</label><input id="recoveryBackupPassword" type="password" autocomplete="current-password" placeholder="Password"></div><div id="recoveryBackupError" class="form-inline-error"></div><button id="revealRecoveryPhrase" class="primary">Reveal recovery phrase</button>`);
  $('revealRecoveryPhrase').onclick=async()=>{
    const password=$('recoveryBackupPassword').value,error=$('recoveryBackupError');error.textContent='';
    try{
      const phrase=await VcwalletLTC.exportRecoveryPhrase(password,'mainnet');
      const address=await VcwalletLTC.addressFromRecoveryPhrase(phrase,'mainnet');
      recoveryAddress=address;await saveActiveProfile();
      openSheet('Recovery phrase',`<div class="seed-warning sheet-seed-warning danger"><strong>Write these words down in order</strong><span>Do not screenshot, upload, message, or share this phrase.</span></div><div class="seed-grid sheet-seed-grid">${recoveryWordsMarkup(phrase)}</div><div class="account-card"><strong>Restores address</strong><span>${esc(address)}</span></div><button id="copyRecoveryPhrase" class="primary">Copy phrase</button><button id="recoveryPhraseDone" class="secondary">Done</button>`);
      $('copyRecoveryPhrase').onclick=async()=>{await navigator.clipboard.writeText(phrase);toast('Recovery phrase copied — clear your clipboard after saving it')};
      $('recoveryPhraseDone').onclick=openSettings;
    }catch(e){error.textContent=e?.message||'Could not reveal recovery phrase'}
  };
}

function openLitecoinBackup(){
  const network='mainnet';
  openSheet('Back up Litecoin wallet',`<div class="account-card"><strong>Litecoin Mainnet</strong><span>This backup controls funds on this account. Never share it with anyone.</span></div><div class="field"><label>Account password</label><input id="ltcBackupPassword" type="password" autocomplete="current-password" placeholder="Password"></div><div id="ltcBackupError" class="form-inline-error"></div><button id="revealLtcBackup" class="primary">Reveal backup</button>`);
  $('revealLtcBackup').onclick=async()=>{
    const password=$('ltcBackupPassword').value,error=$('ltcBackupError');error.textContent='';
    try{
      const wif=await VcwalletLTC.exportWIF(password,network);
      openSheet('Litecoin backup',`<div class="account-card"><strong>Private-key backup (WIF)</strong><span>Anyone with this value can spend this wallet's Litecoin. Store it offline and never send it in chat.</span></div><div class="address-box" id="ltcWifValue">${esc(wif)}</div><button id="copyLtcWif" class="primary">Copy backup</button><button id="backupDone" class="secondary">Done</button>`);
      $('copyLtcWif').onclick=async()=>{await navigator.clipboard.writeText(wif);toast('Backup copied')};
      $('backupDone').onclick=openSettings;
    }catch(e){error.textContent='Incorrect password or wallet unavailable'}
  };
}
function openLitecoinImport(){
  const network='mainnet';
  openSheet('Import Litecoin wallet',`<div class="account-card"><strong>Litecoin Mainnet</strong><span>Importing replaces this account's current Litecoin key on the selected network. Back up the current wallet first if it has funds.</span></div><div class="field"><label>Account password</label><input id="ltcImportPassword" type="password" autocomplete="current-password" placeholder="Password"></div><div class="field"><label>WIF backup</label><input id="ltcImportWif" type="password" autocomplete="off" placeholder="Litecoin private-key backup"></div><div id="ltcImportError" class="form-inline-error"></div><button id="importLtcWif" class="primary">Import wallet</button>`);
  $('importLtcWif').onclick=async()=>{
    const password=$('ltcImportPassword').value,wif=String($('ltcImportWif').value||'').trim(),error=$('ltcImportError');error.textContent='';
    try{
      await VcwalletLTC.get(password,network);
      const r=await VcwalletLTC.importWIF(password,wif,network);
      walletUnlockPassword=password;
      await refreshLitecoinBalance(true);toast(`Litecoin wallet restored: ${r.address.slice(0,8)}…`);openSettings();
    }catch(e){error.textContent=e?.message||'Could not import wallet'}
  };
}
function openPremiumPasskey(){
  if(adminSession)return;
  if(premiumAccess){
    openSheet('PASSKEY',`<div class="account-card"><strong>Premium active</strong><span>This account has access to Buy.</span></div><button id="premiumDone" class="primary">Done</button>`);
    $('premiumDone').onclick=closeSheet;
    return;
  }
  openSheet('PASSKEY',`<div class="field"><label>Premium key</label><input id="premiumKeyInput" type="password" autocomplete="off" placeholder="Enter premium key"></div><div id="premiumKeyError" class="form-inline-error"></div><button id="redeemPremiumKey" class="primary">Redeem key</button>`);
  $('redeemPremiumKey').onclick=async()=>{
    const key=String($('premiumKeyInput').value||'').trim(),error=$('premiumKeyError'),btn=$('redeemPremiumKey');
    if(!key){error.textContent='Enter a premium key';return}
    btn.disabled=true;btn.textContent='Checking…';error.textContent='';
    try{
      const d=await premiumApi('redeem',{key});
      premiumAccess=!!d.premium;
      applyAccountAccess();
      toast('Premium access unlocked');
      openSettings();
    }catch(e){
      error.textContent=e?.message||'Could not redeem key';
      btn.disabled=false;btn.textContent='Redeem key';
    }
  };
}
function openAccountPasswordChange(){
  if(adminSession)return;
  openSheet('Change password',`<div class="seed-warning sheet-seed-warning"><strong>Recovery phrase required</strong><span>The phrase confirms you control this wallet before its local encryption password can change.</span></div><div class="field"><label>Current password</label><input id="currentAccountPassword" type="password" autocomplete="current-password" placeholder="Current password"></div><div class="field"><label>24-word recovery phrase</label><textarea id="accountPasswordSeed" class="seed-textarea" autocomplete="off" spellcheck="false" placeholder="Enter 24 words — spaces or commas both work"></textarea></div><div class="field"><label>New password</label><input id="newAccountPasswordSetting" type="password" autocomplete="new-password" placeholder="New password"></div><div class="field"><label>Confirm password</label><input id="confirmAccountPasswordSetting" type="password" autocomplete="new-password" placeholder="Confirm password"></div><div id="accountPasswordError" class="form-inline-error"></div><button id="saveAccountPassword" class="primary">Change password</button>`);
  $('saveAccountPassword').onclick=async()=>{
    const current=$('currentAccountPassword').value,phrase=$('accountPasswordSeed').value,newPassword=$('newAccountPasswordSetting').value,confirm=$('confirmAccountPasswordSetting').value,error=$('accountPasswordError');
    error.textContent='';
    const stored=await chrome.storage.local.get(['userAccounts','adminPasswordHash']);
    const accounts={...(stored.userAccounts||{})};
    const currentAccount=accounts[activeUsername];
    if(!currentAccount?.passwordHash||await passwordDigest(current)!==currentAccount.passwordHash){error.textContent='Current password is incorrect';return;}
    if(!(await VcwalletLTC.verifyRecoveryPhrase(current,phrase,'mainnet'))){error.textContent='Recovery phrase does not match this wallet';return;}
    if(newPassword.length<8){error.textContent='Use at least 8 characters';return;}
    if(newPassword!==confirm){error.textContent='Passwords do not match';return;}
    const nextHash=await passwordDigest(newPassword);
    if(nextHash===(stored.adminPasswordHash||DEFAULT_ADMIN_PASSWORD_HASH)){error.textContent='Choose a different password';return;}
    try{await VcwalletLTC.rekeyAll(current,newPassword)}catch(e){error.textContent='Could not re-encrypt wallet';return;}
    walletUnlockPassword=newPassword;
    accounts[activeUsername]={...currentAccount,passwordHash:nextHash,recoveryVersion:2,profile:{...(currentAccount.profile||{}),recoveryAddress}};
    userAccounts=accounts;
    await chrome.storage.local.set({userAccounts:accounts});
    await authApi('set',{username:activeUsername,deviceId,passwordHash:nextHash});
    toast('Password changed');openSettings();
  };
}

function openAdminPasswordChange(){
  if(!adminSession||ownerSession)return;
  openSheet('Change admin password',`<div class="seed-warning sheet-seed-warning"><strong>Recovery phrase required</strong><span>Vcwallet will verify the phrase against the current Litecoin wallet before changing the password.</span></div><div class="field"><label>Current admin password</label><input id="currentAdminPassword" type="password" autocomplete="current-password" placeholder="Current password"></div><div class="field"><label>24-word recovery phrase</label><textarea id="adminPasswordSeed" class="seed-textarea" autocomplete="off" spellcheck="false" placeholder="Enter 24 words — spaces or commas both work"></textarea></div><div class="field"><label>New admin password</label><input id="newAdminPassword" type="password" autocomplete="new-password" placeholder="New password"></div><div class="field"><label>Confirm password</label><input id="confirmAdminPassword" type="password" autocomplete="new-password" placeholder="Confirm password"></div><div id="adminPasswordError" class="form-inline-error"></div><button id="saveAdminPassword" class="primary">Change password</button>`);
  $('saveAdminPassword').onclick=async()=>{
    const current=$('currentAdminPassword').value,phrase=$('adminPasswordSeed').value,newPassword=$('newAdminPassword').value,confirm=$('confirmAdminPassword').value,error=$('adminPasswordError');
    error.textContent='';
    const stored=await chrome.storage.local.get(['adminPasswordHash','userAccounts']);
    if(await passwordDigest(current)!==(stored.adminPasswordHash||DEFAULT_ADMIN_PASSWORD_HASH)){error.textContent='Current admin password is incorrect';return;}
    if(!(await VcwalletLTC.verifyRecoveryPhrase(current,phrase,'mainnet'))){error.textContent='Recovery phrase does not match this wallet';return;}
    if(newPassword.length<8){error.textContent='Use at least 8 characters';return;}
    if(newPassword!==confirm){error.textContent='Passwords do not match';return;}
    const nextHash=await passwordDigest(newPassword);
    const clashes=Object.values(stored.userAccounts||{}).some(a=>a&&a.passwordHash===nextHash);
    if(clashes){error.textContent='Admin and account passwords must be different';return;}
    try{await VcwalletLTC.rekeyAll(current,newPassword)}catch(e){error.textContent='Could not re-encrypt wallet';return;}
    walletUnlockPassword=newPassword;
    await chrome.storage.local.set({adminPasswordHash:nextHash});
    await touchTemporaryUnlock();
    toast('Admin password changed');openSettings();
  };
}

async function logoutWallet(){
  if(sessionUnlocked)await saveActiveProfile();
  await clearTemporaryUnlock();
  adminSession=false;premiumAccess=false;ownerSession=false;ownerToken='';ownerViewUser='';ownerViewSnapshot=null;clearInterval(ownerHeartbeatTimer);sessionUnlocked=false;walletUnlockPassword='';sharedReady=false;profileSwitching=false;
  activeProfile='';activeUsername='';deviceId='';walletKeyId='';recoveryAddress='';balances={};activity=[];prefs={hideBalances:false,accountName:'Account 1'};
  seenTransferIds.clear();pendingBalancePushes.clear();
  applyAccountAccess();closeSheet();
  document.querySelector('.account-name').textContent='Account 1';renderHome();
  const screen=$('lockScreen'),input=$('unlockPassword'),username=$('unlockUsername'),error=$('unlockError');
  if(screen)screen.hidden=false;if(input)input.value='';if(username){username.value='';setTimeout(()=>username.focus(),30)}if(error)error.textContent='';
}
async function createFreshWalletAccount(password,username,preparedDeviceId,recoveryPhrase){
  await initReady.catch(()=>{});
  if(sessionUnlocked&&(activeProfile==='admin'||activeProfile==='user'))await saveActiveProfile();
  const key=String(username).trim().toLowerCase();
  const freshId=preparedDeviceId||newDeviceId();
  const profile={deviceId:freshId,walletKeyId:`wallet_${newDeviceId()}`,recoveryAddress:'',balances:{},activity:[],prefs:{hideBalances:false,accountName:key},ledgerBootstrapped:false};
  // Claim the globally unique username before saving the account locally.
  const previousId=deviceId;
  deviceId=freshId;
  try{
    await ledger('claimUsername',{username:key});
    await ledger('register',{coins:Object.values(CORE).map(c=>({coinId:c.id,symbol:c.symbol}))});
  }catch(e){deviceId=previousId;throw e}
  if(!recoveryPhrase)throw new Error('Recovery phrase confirmation is required');
  if(typeof VcwalletLTC==='undefined')throw new Error('Wallet engine is unavailable');
  VcwalletLTC.setAccount(profile.walletKeyId);
  const recovered=await VcwalletLTC.restoreRecoveryPhrase(password,recoveryPhrase,'mainnet');
  profile.recoveryAddress=recovered.address;
  const d=await chrome.storage.local.get('userAccounts');
  const accounts={...(d.userAccounts||{}),...userAccounts};
  if(accounts[key]){deviceId=previousId;throw new Error('Username already exists on this device')}
  const accountHash=await passwordDigest(password);
  accounts[key]={username:key,passwordHash:accountHash,recoveryVersion:2,profile};
  userAccounts=accounts;
  await chrome.storage.local.set({userAccounts:accounts});
  try{await authApi('set',{username:key,deviceId:freshId,passwordHash:accountHash})}catch(e){console.warn('account auth registration',e)}
  activeProfile='user';activeUsername=key;deviceId=freshId;walletKeyId=profile.walletKeyId;recoveryAddress=profile.recoveryAddress;balances={};activity=[];prefs={hideBalances:false,accountName:key};
  if(typeof VcwalletLTC!=='undefined')VcwalletLTC.setAccount(walletKeyId);
  adminSession=false;premiumAccess=false;sharedReady=false;seenTransferIds.clear();pendingBalancePushes.clear();
  document.querySelector('.account-name').textContent='Account 1';renderHome();
  await persist();
  startOwnerHeartbeat();
}

function openAccount(){
  if(ownerSession){openSheet('Account',`<div class="account-card"><strong>Owner</strong><span>Owner account</span></div><button id="logoutAccount" class="secondary">Log out</button>`);$('logoutAccount').onclick=logoutWallet;return;}
  if(activeProfile==='admin'){
    openSheet('Account',`<div class="account-card"><strong>Admin</strong><span>Administrator account</span></div><button id="logoutAccount" class="secondary">Log out</button>`);
    $('logoutAccount').onclick=logoutWallet;
    return;
  }
  const current=activeUsername||prefs.accountName||'';
  openSheet('Account',`<div class="account-card"><strong>${esc(current)}</strong><span>Login username</span></div><div class="field"><label>Username</label><input id="accountNameInput" maxlength="20" value="${esc(current)}" autocomplete="off"></div><button id="saveAccountName" class="primary">Change username</button><button id="logoutAccount" class="secondary">Log out</button>`);
  $('saveAccountName').onclick=async()=>{
    const next=String($('accountNameInput').value||'').trim().toLowerCase();
    const old=activeUsername;
    if(!/^[a-z0-9_]{3,20}$/.test(next)){toast('Use 3–20 letters, numbers, or underscores');return}
    if(next==='admin'||next==='owner'){toast('Username is reserved');return}
    if(next===old){closeSheet();return}
    const btn=$('saveAccountName');btn.disabled=true;btn.textContent='Changing…';
    try{
      await renameUsernameRemote(old,next);
      const d=await chrome.storage.local.get('userAccounts');
      const accounts={...(d.userAccounts||{}),...userAccounts};
      if(accounts[next]&&next!==old)throw new Error('Username already exists on this device');
      const record=accounts[old];
      if(!record)throw new Error('Account record not found');
      delete accounts[old];
      activeUsername=next;
      prefs.accountName=next;
      accounts[next]={...record,username:next,profile:{...(record.profile||{}),prefs:{...((record.profile||{}).prefs||{}),accountName:next}}};
      userAccounts=accounts;
      await chrome.storage.local.set({userAccounts:accounts});
      document.querySelector('.account-name').textContent=next;
      await saveActiveProfile();
      await touchTemporaryUnlock();
      toast('Username updated');
      closeSheet();
    }catch(e){
      toast(e?.message||'Could not change username');
      btn.disabled=false;btn.textContent='Change username';
    }
  };
  $('logoutAccount').onclick=logoutWallet;
}
async function openSearch(){openSheet('Search',`<input id="assetSearch" class="search-input" placeholder="Search any coin" autofocus><div id="assetSearchResults" class="asset-picker"></div>`);const input=$('assetSearch');let timer;input.oninput=()=>{clearTimeout(timer);timer=setTimeout(async()=>{const q=input.value.trim();const ids=q.length>=2?await searchCoins(q):Object.keys(coins).filter(id=>market[id]).sort((a,b)=>(coins[a].rank||999999)-(coins[b].rank||999999)).slice(0,30);$('assetSearchResults').innerHTML=marketRows(ids,'searchcoin');document.querySelectorAll('[data-searchcoin]').forEach(b=>b.onclick=()=>openToken(b.dataset.searchcoin))},250)};input.dispatchEvent(new Event('input'));input.focus()}
document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>({deposit:openReceive,send:openSend,swap:()=>toast('Swaps are not enabled in this mainnet build')}[b.dataset.action])());
$('tokenList').onclick=e=>{const row=e.target.closest('.token-row');if(row)openToken(row.dataset.coin)};$('marketBanner').onclick=openExplore;$('accountBtn').onclick=openAccount;$('scanBtn').onclick=()=>openSheet('Scan',`<div class="account-card"><strong>QR scanner</strong><span>Camera access is not enabled in this extension.</span></div><div class="field"><label>Paste an address</label><input placeholder="Paste text or an address"></div>`);$('searchBtn').onclick=openSearch;
$('tokensTab').onclick=()=>{$('tokensTab').classList.add('active');$('nftsTab').classList.remove('active');$('tokenList').hidden=false;$('nftEmpty').hidden=true};$('nftsTab').onclick=()=>{$('nftsTab').classList.add('active');$('tokensTab').classList.remove('active');$('tokenList').hidden=true;$('nftEmpty').hidden=false};document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-nav]').forEach(x=>x.classList.remove('active'));b.classList.add('active');const n=b.dataset.nav;if(n==='home')closeSheet();if(n==='explore')openExplore();if(n==='swap')openSwap();if(n==='activity')openActivity();if(n==='settings')openSettings()});

async function passwordDigest(value){
  const data=new TextEncoder().encode(value);
  const hash=await crypto.subtle.digest('SHA-256',data);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
function applyAccountAccess(){
  ensureOwnerBar();
}

const VCWALLET_UNLOCK_TTL_MS=5*60*1000;
const VCWALLET_SESSION_KEY='vcwalletTemporaryUnlock';

async function clearTemporaryUnlock(){
  try{
    if(chrome.storage?.session)await chrome.storage.session.remove(VCWALLET_SESSION_KEY);
  }catch(e){console.warn('temporary unlock clear',e)}
}

async function saveTemporaryUnlock(password,profile=activeProfile,username=activeUsername){
  // Owner sessions intentionally require a fresh owner login each time.
  if(ownerSession||!password||!chrome.storage?.session)return;
  const record={
    password:String(password),
    profile:profile==='admin'?'admin':'user',
    username:profile==='admin'?'admin':String(username||'').trim().toLowerCase(),
    expiresAt:Date.now()+VCWALLET_UNLOCK_TTL_MS
  };
  try{await chrome.storage.session.set({[VCWALLET_SESSION_KEY]:record})}
  catch(e){console.warn('temporary unlock save',e)}
}

async function touchTemporaryUnlock(){
  if(!sessionUnlocked||ownerSession||!walletUnlockPassword)return;
  await saveTemporaryUnlock(walletUnlockPassword,activeProfile,activeUsername);
}

async function readTemporaryUnlock(){
  try{
    if(!chrome.storage?.session)return null;
    const d=await chrome.storage.session.get(VCWALLET_SESSION_KEY);
    const rec=d?.[VCWALLET_SESSION_KEY];
    if(!rec||!rec.password||Number(rec.expiresAt||0)<=Date.now()){
      if(rec)await clearTemporaryUnlock();
      return null;
    }
    return rec;
  }catch(e){
    console.warn('temporary unlock read',e);
    return null;
  }
}

function setupLocalLock(){
  const screen=$('lockScreen'),form=$('unlockForm'),input=$('unlockPassword'),usernameInput=$('unlockUsername'),error=$('unlockError');
  const createPanel=$('createAccountPanel'),createForm=$('createAccountForm'),newUser=$('newAccountUsername'),newPw=$('newAccountPassword'),confirmPw=$('confirmAccountPassword'),createError=$('createAccountError');
  const seedStep=$('createSeedStep'),seedWords=$('createSeedWords'),seedSaved=$('createSeedSaved'),seedFields=$('createSeedConfirmFields'),seedError=$('createSeedError');
  const recoveryPanel=$('recoveryPanel'),recoveryForm=$('recoveryForm'),recoveryError=$('recoveryError');
  let pendingCreate=null;
  if(!screen||!form||!input)return;
  adminSession=false;premiumAccess=false;ownerSession=false;ownerToken='';applyAccountAccess();
  const fail=(message='Incorrect username or password')=>{error.textContent=message;input.classList.remove('bad');void input.offsetWidth;input.classList.add('bad');input.select()};
  const unlock=async(admin=false,username='',owner=false,password='')=>{ walletUnlockPassword=password;
    await switchProfile(admin?'admin':'user',username);
    adminSession=admin||owner;
    ownerSession=owner;
    premiumAccess=false;

    if(owner){
      activeUsername='owner';prefs.accountName='Owner';
      document.querySelector('.account-name').textContent='Owner';
      applyAccountAccess();
    }else if(admin){
      applyAccountAccess();
    }

    // Local authentication is complete here. Reveal the wallet immediately;
    // balance/market/premium network refreshes happen after the UI is visible.
    sessionUnlocked=true;
    startOwnerHeartbeat();
    if(!owner)await saveTemporaryUnlock(password,admin?'admin':'user',admin?'admin':username);
    else await clearTemporaryUnlock();

    screen.hidden=true;
    input.value='';
    error.textContent='';
    setTimeout(()=>input.classList.remove('bad'),250);
    renderHome();

    if(!admin&&!owner)refreshPremiumAccess().catch(e=>console.warn('premium refresh',e));
    refreshLitecoinBalance(false).catch(e=>console.warn('Litecoin background refresh',e));
  };
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const value=input.value,username=String(usernameInput?.value||'').trim().toLowerCase();
    if(!username){fail('Enter your username');return;}
    const stored=await chrome.storage.local.get(['adminPasswordHash']);
    const digest=await passwordDigest(value);
    const adminHash=stored.adminPasswordHash||DEFAULT_ADMIN_PASSWORD_HASH;
    if(username==='owner'){
      try{
        const d=await fetch(OWNER_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'login',key:value})}).then(async r=>{const x=await r.json();if(!r.ok||!x.ok)throw new Error(x.error||'Owner login failed');return x});
        ownerToken=d.token;
        await unlock(true,'admin',true,value);
      }catch(e){fail(e.message||'Invalid owner key')}
      return;
    }
    if(username==='admin'&&digest===adminHash){try{await unlock(true,'admin',false,value)}catch(e){fail(e.message)}return;}
    const accountsData=await chrome.storage.local.get('userAccounts');
    const accounts={...(accountsData.userAccounts||{})};
    let account=accounts[username];

    // Existing wallets authenticate locally first. A remote auth service being
    // slow, rate-limited, or temporarily unavailable must never impose a
    // cooldown on access to a locally encrypted self-custody wallet.
    if(account){
      if(digest!==account.passwordHash){fail();return;}
      try{await unlock(false,username,false,value)}catch(e){fail(e.message)}
      return;
    }

    // Remote lookup is only a legacy/account-discovery fallback when this
    // device has no local account record. Seed recovery remains the canonical
    // way to restore wallet funds on a fresh installation.
    let remote=null;
    try{remote=await authApi('verify',{username,passwordHash:digest})}catch(e){console.warn('account auth lookup',e)}
    if(remote?.exists){
      if(!remote.valid){fail();return;}
      const profile={deviceId:remote.deviceId||newDeviceId(),balances:{},activity:[],prefs:{hideBalances:false,accountName:remote.displayUsername||username},ledgerBootstrapped:true};
      account={username,passwordHash:digest,profile};
      accounts[username]=account;userAccounts=accounts;
      await chrome.storage.local.set({userAccounts:accounts});
      try{await unlock(false,username,false,value)}catch(e){fail(e.message)}
      return;
    }
    fail('Account not found — use your recovery phrase on a new device');
  });
  const resetCreateFlow=()=>{pendingCreate=null;createError.textContent='';seedError.textContent='';newUser.value='';newPw.value='';confirmPw.value='';createForm.removeAttribute('hidden');seedStep.setAttribute('hidden','');seedWords.innerHTML='';seedFields.innerHTML='';seedSaved.checked=false};
  $('createAccountBtn')?.addEventListener('click',()=>{resetCreateFlow();createPanel.hidden=false;setTimeout(()=>newUser.focus(),30)});
  $('closeCreateAccount')?.addEventListener('click',()=>{createPanel.hidden=true;resetCreateFlow();input.focus()});
  createPanel?.addEventListener('click',e=>{if(e.target===createPanel){createPanel.hidden=true;resetCreateFlow();input.focus()}});
  createForm?.addEventListener('submit',async e=>{
    e.preventDefault();
    const username=String(newUser.value||'').trim().toLowerCase(),a=newPw.value,b=confirmPw.value;
    if(username==='admin'||username==='owner'){createError.textContent='Username is reserved';return;}
    if(!/^[a-z0-9_]{3,20}$/.test(username)){createError.textContent='Use 3–20 letters, numbers, or underscores';return;}
    if(a.length<8){createError.textContent='Use at least 8 characters';return;}
    if(a!==b){createError.textContent='Passwords do not match';return;}
    const adminStored=await chrome.storage.local.get('adminPasswordHash');
    if(await passwordDigest(a)===(adminStored.adminPasswordHash||DEFAULT_ADMIN_PASSWORD_HASH)){createError.textContent='Choose a different password';return;}
    createError.textContent='Preparing recovery phrase…';
    try{
      const candidateDeviceId=newDeviceId();
      const availability=await ledger('checkUsername',{username,deviceId:candidateDeviceId});
      if(!availability.available){createError.textContent='Username is already taken';return;}
      const generated=await VcwalletLTC.generateRecoveryPhrase('mainnet');
      const words=generated.phrase.split(/\s+/);
      const checks=[3,11,19];
      pendingCreate={username,password:a,candidateDeviceId,phrase:generated.phrase,address:generated.address,checks};
      seedWords.innerHTML=words.map((w,i)=>`<div class="seed-word"><span>${i+1}</span><strong>${esc(w)}</strong></div>`).join('');
      seedFields.innerHTML=checks.map(i=>`<label>Word #${i+1}<input data-seed-check="${i}" autocomplete="off" spellcheck="false" placeholder="Type word #${i+1}"></label>`).join('');

      // Treat this as a real screen transition instead of revealing content
      // below the form at whatever scroll position the user was already on.
      createError.textContent='';
      createForm.setAttribute('hidden','');
      seedStep.removeAttribute('hidden');

      const card=createPanel?.querySelector('.create-account-card');
      if(card)card.scrollTop=0;
      seedStep.scrollTop=0;

      // Run once more after layout so Chrome cannot restore the old scroll
      // offset from the form that was just hidden.
      requestAnimationFrame(()=>{
        if(card)card.scrollTop=0;
        seedStep.scrollTop=0;
        seedStep.focus?.({preventScroll:true});
      });
    }catch(err){console.error(err);createError.textContent=err?.message||'Could not create recovery phrase';}
  });
  $('backCreateSeed')?.addEventListener('click',()=>{
    pendingCreate=null;
    seedStep.setAttribute('hidden','');
    createForm.removeAttribute('hidden');
    seedError.textContent='';seedSaved.checked=false;
    const card=createPanel?.querySelector('.create-account-card');
    if(card)card.scrollTop=0;
    setTimeout(()=>{if(card)card.scrollTop=0;newUser.focus()},20);
  });
  $('confirmCreateSeed')?.addEventListener('click',async()=>{
    if(!pendingCreate){seedError.textContent='Start account creation again';return;}
    if(!seedSaved.checked){seedError.textContent='Confirm that you saved all 24 words';return;}
    const words=pendingCreate.phrase.split(/\s+/);
    for(const inputEl of seedFields.querySelectorAll('[data-seed-check]')){
      const index=Number(inputEl.dataset.seedCheck),value=String(inputEl.value||'').trim().toLowerCase();
      if(value!==words[index]){seedError.textContent=`Word #${index+1} does not match`;inputEl.focus();return;}
    }
    const btn=$('confirmCreateSeed');btn.disabled=true;btn.textContent='Creating wallet…';seedError.textContent='';
    try{
      await createFreshWalletAccount(pendingCreate.password,pendingCreate.username,pendingCreate.candidateDeviceId,pendingCreate.phrase);
      const u=pendingCreate.username,pw=pendingCreate.password;
      pendingCreate=null;createPanel.hidden=true;resetCreateFlow();
      await unlock(false,u,false,pw);toast('Wallet created — recovery phrase confirmed');
    }catch(err){console.error(err);seedError.textContent=err?.message||'Could not create wallet';btn.disabled=false;btn.textContent='Finish account';}
  });

  const openRecoveryPanel=async(mode='restore')=>{
    recoveryError.textContent='';$('recoveryUsername').value=mode==='forgot'?String(usernameInput?.value||'').trim().toLowerCase():'';$('recoveryPhraseInput').value='';$('recoveryNewPassword').value='';$('recoveryConfirmPassword').value='';recoveryPanel.hidden=false;setTimeout(()=>$('recoveryPhraseInput').focus(),30);
  };
  $('forgotPassword')?.addEventListener('click',()=>openRecoveryPanel('forgot'));
  $('restoreWalletBtn')?.addEventListener('click',()=>openRecoveryPanel('restore'));
  $('closeRecoveryPanel')?.addEventListener('click',()=>{recoveryPanel.hidden=true;input.focus()});
  recoveryPanel?.addEventListener('click',e=>{if(e.target===recoveryPanel){recoveryPanel.hidden=true;input.focus()}});
  recoveryForm?.addEventListener('submit',async e=>{
    e.preventDefault();
    const username=String($('recoveryUsername').value||'').trim().toLowerCase(),phrase=String($('recoveryPhraseInput').value||'').trim(),a=$('recoveryNewPassword').value,b=$('recoveryConfirmPassword').value;
    recoveryError.textContent='';
    if(username==='owner'){recoveryError.textContent='Owner recovery is not handled by a wallet seed phrase';return;}
    if(username!=='admin'&&!/^[a-z0-9_]{3,20}$/.test(username)){recoveryError.textContent='Use 3–20 letters, numbers, or underscores';return;}
    if(a.length<8){recoveryError.textContent='Use at least 8 characters';return;}
    if(a!==b){recoveryError.textContent='Passwords do not match';return;}
    let candidateAddress='';
    try{candidateAddress=await VcwalletLTC.addressFromRecoveryPhrase(phrase,'mainnet')}catch(err){recoveryError.textContent=err?.message||'Invalid recovery phrase';return;}
    const stored=await chrome.storage.local.get(['userAccounts','adminPasswordHash','adminProfile']);
    const accounts={...(stored.userAccounts||{})};
    if(username==='admin'){
      const profile={...(stored.adminProfile||{})};
      const expected=String(profile.recoveryAddress||'').trim();
      if(expected&&expected!==candidateAddress){recoveryError.textContent='Recovery phrase does not match the admin wallet';return;}
      const hash=await passwordDigest(a);
      const clash=Object.values(accounts).some(x=>x&&x.passwordHash===hash);
      if(clash){recoveryError.textContent='Admin and account passwords must be different';return;}
      profile.deviceId=profile.deviceId||newDeviceId();
      profile.walletKeyId=String(profile.walletKeyId||'').trim()||`wallet_${newDeviceId()}`;
      profile.recoveryAddress=candidateAddress;
      profile.balances=profile.balances||{};profile.activity=Array.isArray(profile.activity)?profile.activity:[];profile.prefs={hideBalances:false,accountName:'Admin',...(profile.prefs||{})};
      VcwalletLTC.setAccount(profile.walletKeyId);
      await VcwalletLTC.restoreRecoveryPhrase(a,phrase,'mainnet');
      await chrome.storage.local.set({adminPasswordHash:hash,adminProfile:profile});
      recoveryPanel.hidden=true;await unlock(true,'admin',false,a);toast('Admin wallet recovered and password reset');return;
    }
    const existing=accounts[username];
    if(existing){
      const expected=String(existing.profile?.recoveryAddress||'').trim();
      if(expected&&expected!==candidateAddress){recoveryError.textContent='Recovery phrase does not match this account wallet';return;}
      const profile={...(existing.profile||{})};
      profile.walletKeyId=String(profile.walletKeyId||'').trim()||`wallet_${newDeviceId()}`;profile.recoveryAddress=candidateAddress;
      VcwalletLTC.setAccount(profile.walletKeyId);
      await VcwalletLTC.restoreRecoveryPhrase(a,phrase,'mainnet');
      const hash=await passwordDigest(a);
      accounts[username]={...existing,passwordHash:hash,recoveryVersion:2,profile};userAccounts=accounts;
      await chrome.storage.local.set({userAccounts:accounts});
      try{await authApi('set',{username,deviceId:profile.deviceId||'',passwordHash:hash})}catch(e){console.warn('recovery auth update',e)}
      recoveryPanel.hidden=true;await unlock(false,username,false,a);toast('Wallet recovered and password reset');return;
    }
    // On a clean reinstall the old social username may already be claimed. A
    // recovery phrase controls funds, not someone else's app username, so only
    // restore into a username the backend reports as available.
    try{
      const candidateDeviceId=newDeviceId(),availability=await ledger('checkUsername',{username,deviceId:candidateDeviceId});
      if(!availability.available){recoveryError.textContent='That username is already in use. Choose a new Vcwallet username to restore these funds on this device.';return;}
      await createFreshWalletAccount(a,username,candidateDeviceId,phrase);
      recoveryPanel.hidden=true;await unlock(false,username,false,a);toast('Wallet restored from recovery phrase');
    }catch(err){recoveryError.textContent=err?.message||'Could not restore wallet'}
  });
  $('lockHelp')?.addEventListener('click',()=>{error.textContent='Enter your username and password';usernameInput?.focus()});

  // Do not flash the login screen while checking the five-minute temporary
  // unlock. Chrome destroys extension popup DOM when it closes, so the state
  // is reconstructed from session storage on reopen; this keeps that rebuild
  // invisible to the user.
  screen.hidden=true;

  (async()=>{
    await initReady.catch(()=>{});
    const rec=await readTemporaryUnlock();
    if(!rec){
      screen.hidden=false;
      setTimeout(()=>usernameInput?.focus(),30);
      return;
    }
    try{
      const digest=await passwordDigest(rec.password);
      if(rec.profile==='admin'){
        const d=await chrome.storage.local.get('adminPasswordHash');
        if(digest!==(d.adminPasswordHash||DEFAULT_ADMIN_PASSWORD_HASH))throw new Error('Session credentials changed');
        await unlock(true,'admin',false,rec.password);
      }else{
        const d=await chrome.storage.local.get('userAccounts');
        const account=(d.userAccounts||{})[String(rec.username||'').trim().toLowerCase()];
        if(!account?.passwordHash||digest!==account.passwordHash)throw new Error('Session credentials changed');
        await unlock(false,rec.username,false,rec.password);
      }
    }catch(e){
      console.warn('temporary unlock restore',e);
      await clearTemporaryUnlock();
      screen.hidden=false;
      setTimeout(()=>usernameInput?.focus(),30);
    }
  })();

  // Any real interaction refreshes the five-minute inactivity window.
  let lastSessionTouch=0;
  const noteActivity=()=>{
    if(!sessionUnlocked||ownerSession)return;
    const now=Date.now();
    if(now-lastSessionTouch<5000)return;
    lastSessionTouch=now;
    touchTemporaryUnlock();
  };
  ['pointerdown','keydown','input','wheel'].forEach(type=>document.addEventListener(type,noteActivity,{passive:true}));

  // If the popup stays open and idle, lock it when the same five-minute
  // inactivity window expires.
  setInterval(async()=>{
    if(!sessionUnlocked||ownerSession)return;
    const rec=await readTemporaryUnlock();
    if(!rec)await logoutWallet();
  },5000);
}
initReady=init();
setupLocalLock();



function vcwalletQrUrlForLitecoin(address){
  const data = `litecoin:${String(address||'').trim()}`;
  return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=0&format=png&data=${encodeURIComponent(data)}`;
}
async function vcwalletCopyText(txt){
  try{
    await navigator.clipboard.writeText(txt);
    return true;
  }catch(e){
    try{
      const el=document.createElement('textarea');
      el.value=txt;
      el.style.position='fixed';
      el.style.opacity='0';
      document.body.appendChild(el);
      el.focus();el.select();
      const ok=document.execCommand('copy');
      el.remove();
      return !!ok;
    }catch(_){return false}
  }
}
async function openReceive(id='litecoin'){
  if(id!=='litecoin')return toast('Real receiving is only enabled for Litecoin in this build');
  const c=coin(id);
  openSheet('Receive',`<div class="receive-v2">
    <div class="receive-asset-hero">
      <div class="receive-asset-icon"><img src="${imageFor(c)}" alt=""></div>
      <div class="receive-asset-copy"><h3>${esc(c.name)}</h3><p>Receive ${esc(c.symbol)} · Mainnet</p></div>
    </div>
    <button id="receiveAssetPick" class="secondary">${esc(c.name)} (${esc(c.symbol)})</button>
    <div class="qr-shell">
      <div class="qr-stage"><img id="receiveQr" alt="Litecoin receiving QR code"></div>
      <p class="qr-caption">Scan in another wallet app to fill this address automatically</p>
      <div class="address-panel">
        <label for="receiveAddress">Receive address</label>
        <div class="address-row">
          <input id="receiveAddress" class="address-input" readonly value="Loading address…">
          <button id="copyReceiveIcon" class="secondary icon-copy-btn" type="button" aria-label="Copy address">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="10" height="10" rx="2"></rect><path d="M5 15V7a2 2 0 0 1 2-2h8"></path></svg>
          </button>
        </div>
      </div>
    </div>
    <div class="sheet-actions-grid">
      <button id="copyReceiveAddress" class="primary" type="button">Copy address</button>
      <button id="shareReceiveAddress" class="secondary ghost-btn" type="button">Share address link</button>
    </div>
    <div class="neon-note">Only send Litecoin (LTC) to this address. Sending other assets may result in permanent loss.</div>
  </div>`);
  $('receiveAssetPick').onclick=()=>picker(openReceive);
  try{
    const address=(await VcwalletLTC.get(walletUnlockPassword,'mainnet')).address;
    const qr=vcwalletQrUrlForLitecoin(address);
    const setCopied=(btn,label='Copied')=>{
      const prev=btn.textContent;
      btn.textContent=label;
      setTimeout(()=>{btn.textContent=prev},1200);
    };
    $('receiveAddress').value=address;
    $('receiveQr').src=qr;
    $('copyReceiveAddress').disabled=false;
    $('copyReceiveIcon').disabled=false;

    const doCopy=async()=>{
      const ok=await vcwalletCopyText(address);
      if(ok){
        setCopied($('copyReceiveAddress'));
        toast('Address copied');
      }else{
        toast('Could not copy address');
      }
    };
    $('copyReceiveAddress').onclick=doCopy;
    $('copyReceiveIcon').onclick=doCopy;

    $('shareReceiveAddress').onclick=async()=>{
      const uri=`litecoin:${address}`;
      try{
        if(navigator.share){
          await navigator.share({title:'Vcwallet Litecoin address',text:address,url:uri});
        }else{
          const ok=await vcwalletCopyText(uri);
          if(ok) toast('Litecoin address link copied'); else toast('Could not share address');
        }
      }catch(e){}
    };
  }catch(e){
    $('receiveAddress').value='Could not load address';
    toast(e.message);
  }
}

