/* 内部計測: 表示数・滞在時間・UU（1訪問1回だけ送る。画面には出さない・失敗しても動作に影響しない） */
(function(t){
  try{
    var u='https://aikatsu-shopguide.pages.dev/api/ping';
    /* 匿名の来訪者ID。個人情報は含まず、この端末の中だけに保存する。
       localStorage → cookie → この画面の中だけのID、の順で使う。 */
    var CK='ndb_uid', uid='';
    function makeId(){
      try{
        var c=self.crypto||self.msCrypto;
        if(c&&c.getRandomValues){
          var a=new Uint8Array(12);c.getRandomValues(a);
          var s='';for(var i=0;i<a.length;i++)s+=('0'+a[i].toString(16)).slice(-2);
          return s;
        }
      }catch(_){}
      return 'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,12);
    }
    try{var v=localStorage.getItem(CK);if(v&&/^[A-Za-z0-9_-]{8,64}$/.test(v))uid=v;}catch(_){}
    if(!uid){try{var m=document.cookie.match(/(?:^|;\s*)ndb_uid=([A-Za-z0-9_-]{8,64})/);if(m)uid=m[1];}catch(_){}}
    if(!uid)uid=makeId();
    try{localStorage.setItem(CK,uid);}catch(_){
      try{document.cookie=CK+'='+uid+'; max-age=34560000; path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');}catch(__){}
    }
    /* 送信は1ページ表示につき1回が基本。表示回数・滞在秒・UU をまとめて送る。
       アプリ切替で隠れたときにも送り、戻って再度隠れたときは増えた滞在秒だけを送る（最大3回）。 */
    var viewsLeft=1, acc=0, sends=0, st=document.visibilityState==='visible'?Date.now():0;
    function flush(){
      if(sends>=3)return;
      if(st){acc+=Date.now()-st;st=0;}
      var sec=Math.round(acc/1000);
      if(!viewsLeft&&sec<1)return;
      var p={tool:t,uid:uid,v:viewsLeft,d:sec};
      viewsLeft=0;acc=0;sends++;
      var b=JSON.stringify(p);
      try{
        if(navigator.sendBeacon){navigator.sendBeacon(u,new Blob([b],{type:'text/plain'}));}
        else{fetch(u,{method:'POST',body:b,keepalive:true,mode:'cors'}).catch(function(){});}
      }catch(_){}
    }
    document.addEventListener('visibilitychange',function(){
      if(document.visibilityState==='hidden'){flush();}
      else if(!st){st=Date.now();}
    });
    window.addEventListener('pagehide',flush);
  }catch(_){}
})('oshikatsu-cards');

