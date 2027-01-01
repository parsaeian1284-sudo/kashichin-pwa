/* مقایسهٔ کشویی دو طرح + کارت پیشنهاد برای مشتری */
(function(){
  var tab=document.getElementById('tab-env'),cv=document.getElementById('envCanvas');
  if(!tab||!cv)return;
  var el=function(html){var t=document.createElement('template');t.innerHTML=html.trim();return t.content.firstChild;};
  var bar=el('<div id="salesBar"><button type="button">مقایسه</button><button type="button">کارت مشتری</button></div>');
  var cmp=el('<dialog id="cmpBox" class="sales"><div class="cmp"><img alt="طرح دوم"><img alt="طرح اول"><i></i></div><input type="range" min="0" max="100" value="50" aria-label="خط مقایسه"><button type="button" data-x="again">طرح اول را عوض کن</button><button type="button" data-x="close">برگشت</button></dialog>');
  var card=el('<dialog id="cardBox" class="sales"><form method="dialog"><label>نام کاشی<input name="tile" required></label><label>سایز<input name="size" placeholder="۶۰×۶۰"></label><label>متراژ (متر مربع)<input name="area" type="number" min="0.1" step="any" required></label><label>هر کارتن چند متر؟<input name="per" type="number" min="0.1" step="any" required></label><button value="ok">ساخت کارت</button><button value="no" formnovalidate>برگشت</button></form></dialog>');
  tab.appendChild(bar);document.body.append(cmp,card);
  var first=null,imgs=cmp.querySelectorAll('img'),range=cmp.querySelector('input');
  function split(){imgs[1].style.clipPath='inset(0 '+(100-range.value)+'% 0 0)';cmp.querySelector('i').style.left=range.value+'%';}
  range.oninput=split;
  function say(b,t){var old=b.dataset.t||(b.dataset.t=b.textContent);b.textContent=t;setTimeout(function(){b.textContent=old;},3500);}
  var cmpBtn=bar.children[0];
  cmpBtn.onclick=function(){
    var now=cv.toDataURL('image/jpeg',.9);
    if(!first){first=now;cmpBtn.dataset.t='نمایش مقایسه';cmpBtn.textContent='طرح دوم را انتخاب کن';
      setTimeout(function(){cmpBtn.textContent=cmpBtn.dataset.t;},3500);return;}
    imgs[0].src=now;imgs[1].src=first;range.value=50;split();cmp.showModal();
  };
  cmp.onclick=function(e){var x=e.target.dataset.x;if(!x)return;if(x==='again'){first=null;cmpBtn.textContent=cmpBtn.dataset.t='مقایسه';}cmp.close();};
  bar.children[1].onclick=function(){card.returnValue='';card.showModal();};
  card.addEventListener('close',function(){
    if(card.returnValue!=='ok')return;
    var f=card.querySelector('form').elements,area=+f.area.value,per=+f.per.value;
    var boxes=Math.ceil(area*1.1/per-1e-9);
    var W=1080,H=Math.round(W*cv.height/cv.width),out=document.createElement('canvas');out.width=W;out.height=H+420;
    var x=out.getContext('2d');x.drawImage(cv,0,0,W,H);
    x.fillStyle='#5a1722';x.fillRect(0,H,W,420);x.fillStyle='#f2a52e';x.fillRect(0,H,W,10);
    x.direction='rtl';x.textAlign='right';var font=getComputedStyle(document.body).fontFamily;
    var line=function(t,y,s,c){x.fillStyle=c||'#f0e6d9';x.font='bold '+s+'px '+font;x.fillText(t,W-56,H+y,W-112);};
    var h=document.querySelector('.brand-txt h1');
    line(h?h.textContent.trim():'',90,48,'#f2a52e');
    line(f.tile.value+(f.size.value?' · '+f.size.value:''),180,56);
    line('متراژ: '+area.toLocaleString('fa-IR')+' متر مربع',265,40);
    line('تعداد: '+boxes.toLocaleString('fa-IR')+' کارتن (با ۱۰٪ پرت)',335,40);
    out.toBlob(function(blob){
      var file=new File([blob],'pishnahad.jpg',{type:'image/jpeg'});
      if(navigator.canShare&&navigator.canShare({files:[file]}))navigator.share({files:[file]}).catch(function(){});
      else{var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},5000);}
      say(bar.children[1],'کارت ساخته شد');
    },'image/jpeg',.92);
  });
})();
