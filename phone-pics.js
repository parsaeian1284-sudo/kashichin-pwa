/* عکس از گوشی: فقط تا وقتی برنامه باز است نگه داشته می‌شود؛ تا کاشی انتخاب نشود چیزی ذخیره نمی‌شود */
(function(){
  var tab=document.getElementById('tab-tiles'),target=document.getElementById('envTileFile');
  if(!tab||!target)return;
  var box=document.createElement('div');box.id='phonePics';
  box.innerHTML='<label>عکس کاشی برای طراحی<input type="file" accept="image/*" multiple hidden></label><div></div>';
  tab.prepend(box);
  var input=box.querySelector('input'),list=box.lastChild;
  input.onchange=function(){
    Array.from(list.children).forEach(function(c){URL.revokeObjectURL(c.firstChild.src);});
    list.textContent='';
    Array.from(input.files).forEach(function(file){
      var b=document.createElement('button'),img=new Image();b.type='button';
      img.src=URL.createObjectURL(file);img.alt=file.name;img.loading='lazy';b.appendChild(img);
      b.onclick=function(){var d=new DataTransfer();d.items.add(file);target.files=d.files;
        switchTab('env');target.dispatchEvent(new Event('change',{bubbles:true}));};
      list.appendChild(b);
    });
  };
})();
