// Test stand-in for the Playgama bridge (link testing only). Ads are skipped instantly; saves stay on this phone.
(function(){const ls=(()=>{try{return window.localStorage}catch(e){return null}})();const mem={};
const H={};window.bridge={initialize:async()=>{},setGameLoadingProgress:()=>{},
platform:{language:(navigator.language||'en').slice(0,2),isAudioEnabled:true,sendMessage:()=>{},on:()=>{}},
device:{type:/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)?'mobile':'desktop'},
storage:{get:async k=>k.map(x=>{try{return ls?ls.getItem('dbtest_'+x):mem[x]||null}catch(e){return mem[x]||null}}),
 set:async(k,v)=>{k.forEach((x,i)=>{mem[x]=v[i];try{ls&&ls.setItem('dbtest_'+x,v[i])}catch(e){}})}},
advertisement:{isRewardedSupported:true,on:(e,f)=>{H[e]=f},showInterstitial:()=>{},
 showRewarded:()=>{setTimeout(()=>{H.R&&(H.R('opened'),H.R('rewarded'),H.R('closed'))},10)}},
EVENT_NAME:{AUDIO_STATE_CHANGED:'A',PAUSE_STATE_CHANGED:'P',INTERSTITIAL_STATE_CHANGED:'I',REWARDED_STATE_CHANGED:'R'}};})();
