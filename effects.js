/* دو حرکت ظریف v2.68: سُرخوردن قرص انتخاب و اسکلت عکس؛ حذف همچنان با تأیید */
(function(){
  var calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ۱) قرص انتخاب از گزینهٔ قبلی به جدید سُر می‌خورد
  var ON='button.active,button.on';
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('button');if(!b||calm)return;
    var row=b.parentElement;if(!row)return;var old=row.querySelector(ON);
    if(!old||old===b)return;
    var a=old.getBoundingClientRect(),index=Array.prototype.indexOf.call(row.children,b);
    setTimeout(function(){
      var now=row.isConnected&&row.children[index];if(!now||!now.matches(ON))return;
      var z=now.getBoundingClientRect(),p=document.createElement('i');p.className='fx-pill';document.body.appendChild(p);
      var box=function(r){return {left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'};};
      p.animate([box(a),box(z)],{duration:320,easing:'cubic-bezier(.3,1.3,.5,1)'}).onfinish=function(){p.remove();};
    },0);
  },true);
  // ۲) تا عکس برسد، قاب متحرک دیده می‌شود
  function done(e){var t=e.target;if(t&&t.tagName==='IMG')t.classList.add('fx-loaded');}
  document.addEventListener('load',done,true);document.addEventListener('error',done,true);
  document.querySelectorAll('img[loading=lazy]').forEach(function(i){if(i.complete)i.classList.add('fx-loaded');});
})();
