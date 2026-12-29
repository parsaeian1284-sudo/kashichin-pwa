import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('v2.63 beautiful Persian typography: real Vazirmatn everywhere',()=>{
 const styles=read('styles.css'),studio=read('studio.css'),idx=read('index.html');
 assert.match(styles,/font-family: 'Vazirmatn'/);
 assert.match(styles,/font-family: 'Vazir'/); // legacy canvas alias
 assert.match(idx,/rel="preload" href="fonts\/Vazirmatn-Bold\.woff2"/);
 assert.match(studio,/body\.kc-studio\{font-family:'Vazirmatn'/);
 assert.match(studio,/\.kc-home h2\{[^}]*font-weight:800;letter-spacing:0/);
 assert.match(studio,/\.kc-sub\{[^}]*font-weight:500/);
 assert.equal(JSON.parse(read('package.json')).version,'2.64.0');
 assert.match(read('sw.js'),/empars-v2\.64-r1/);
});
