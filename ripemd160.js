/*
 * RIPEMD-160 implementation based on the MIT-licensed implementation by
 * Christopher Scott / Pieter Wuille (cmdruid/ripemd160.js).
 * Used here as a bundled dependency; no network-loaded crypto code.
 */
function bytesToBigInt(bytes){let num=0n;for(let i=bytes.length-1;i>=0;i--)num=num*256n+BigInt(bytes[i]);return BigInt(num)}
function bigIntToBytes(num,size){let bytes=[];while(num>0){const byte=num&0xffn;bytes.push(byte);num=(num-byte)/256n}bytes=bytes.map(n=>Number(n));if(size){const uint8=new Uint8Array(size);uint8.set(bytes);bytes=[...uint8]}return bytes}
const ML=[0n,1n,2n,3n,4n,5n,6n,7n,8n,9n,10n,11n,12n,13n,14n,15n,7n,4n,13n,1n,10n,6n,15n,3n,12n,0n,9n,5n,2n,14n,11n,8n,3n,10n,14n,4n,9n,15n,8n,1n,2n,7n,0n,6n,13n,11n,5n,12n,1n,9n,11n,10n,0n,8n,12n,4n,13n,3n,7n,15n,14n,5n,6n,2n,4n,0n,5n,9n,7n,12n,2n,10n,14n,1n,3n,8n,11n,6n,15n,13n];
const MR=[5n,14n,7n,0n,9n,2n,11n,4n,13n,6n,15n,8n,1n,10n,3n,12n,6n,11n,3n,7n,0n,13n,5n,10n,14n,15n,8n,12n,4n,9n,1n,2n,15n,5n,1n,3n,7n,14n,6n,9n,11n,8n,12n,2n,10n,0n,4n,13n,8n,6n,4n,1n,3n,11n,15n,0n,5n,12n,2n,13n,9n,7n,10n,14n,12n,15n,10n,4n,1n,5n,8n,7n,6n,2n,13n,14n,0n,3n,9n,11n];
const RL=[11n,14n,15n,12n,5n,8n,7n,9n,11n,13n,14n,15n,6n,7n,9n,8n,7n,6n,8n,13n,11n,9n,7n,15n,7n,12n,15n,9n,11n,7n,13n,12n,11n,13n,6n,7n,14n,9n,13n,15n,14n,8n,13n,6n,5n,12n,7n,5n,11n,12n,14n,15n,14n,15n,9n,8n,9n,14n,5n,6n,8n,6n,5n,12n,9n,15n,5n,11n,6n,8n,13n,12n,5n,12n,13n,14n,11n,8n,5n,6n];
const RR=[8n,9n,9n,11n,13n,15n,15n,5n,7n,7n,8n,11n,14n,14n,12n,6n,9n,13n,15n,7n,12n,8n,9n,11n,7n,7n,12n,7n,6n,15n,13n,11n,9n,7n,15n,11n,8n,6n,6n,14n,12n,13n,5n,14n,13n,13n,7n,5n,15n,5n,8n,11n,14n,14n,6n,14n,6n,9n,12n,9n,12n,5n,15n,8n,8n,5n,12n,9n,12n,5n,14n,6n,8n,13n,6n,5n,15n,13n,11n,11n];
const KL=[0n,0x5a827999n,0x6ed9eba1n,0x8f1bbcdcn,0xa953fd4en],KR=[0x50a28be6n,0x5c4dd124n,0x6d703ef3n,0x7a6d76e9n,0n];
function fi(x,y,z,i){switch(true){case i===0n:return x^y^z;case i===1n:return (x&y)|(~x&z);case i===2n:return (x|~y)^z;case i===3n:return (x&z)|(y&~z);case i===4n:return x^(y|~z)}}
function rol(x,i){return ((x<<i)|((x&0xffffffffn)>>(32n-i)))&0xffffffffn}
function compress(h0,h1,h2,h3,h4,block){const x=[];let rnd,elt,ert;let al=h0,bl=h1,cl=h2,dl=h3,el=h4,ar=h0,br=h1,cr=h2,dr=h3,er=h4;for(let i=0;i<16;i++)x.push(bytesToBigInt(block.slice(4*i,4*(i+1))));for(let i=0;i<80;i++){rnd=BigInt(i)>>4n;al=rol(al+fi(bl,cl,dl,rnd)+x[Number(ML[i])]+KL[Number(rnd)],RL[i])+el;elt=el;el=dl;dl=rol(cl,10n);cl=bl;bl=al;al=elt;ar=rol(ar+fi(br,cr,dr,4n-rnd)+x[Number(MR[i])]+KR[Number(rnd)],RR[i])+er;ert=er;er=dr;dr=rol(cr,10n);cr=br;br=ar;ar=ert}return [h1+cl+dr,h2+dl+er,h3+el+ar,h4+al+br,h0+bl+cr]}
function ripemd160(data){let state=[0x67452301n,0xefcdab89n,0x98badcfen,0x10325476n,0xc3d2e1f0n];for(let b=0;b<(data.length>>6);b++)state=compress(...state,data.slice(64*b,64*(b+1)));const zfill=new Array((119-data.length)&63).fill(0);const pad=[0x80,...zfill];const fin=[...data.slice(data.length&~63),...pad,...bigIntToBytes(BigInt(8*data.length),8)];for(let i=0;i<(fin.length>>6);i++)state=compress(...state,fin.slice(64*i,64*(i+1)));const ret=[];for(const num0 of state)ret.push(...bigIntToBytes(num0&0xffffffffn,4));return Uint8Array.from(ret)}
