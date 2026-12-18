// Build a double-clickable local edition from the same sources. Use a single
// inline script, so file:// users need no HTTP server, imports or remote fonts.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {Script} from 'node:vm';
import {stampBuild} from './build-id.mjs';
const source=name=>readFileSync('web/'+name,'utf8');
const data=(name,mime)=>'data:'+mime+';base64,'+readFileSync('web/'+name,'base64');
const imageUrls=Object.fromEntries(['tour','crew','italia'].map(k=>[k,data('media/'+k+'.webp','image/webp')]));
const css=source('style.css')
  .replace('/media/grid.woff',data('media/grid.woff','font/woff'))
  .replace(/url\('\/media\/(crew|italia)\.webp'\)/g,(_,key)=>'var(--'+key+'-art)');

// Only the named imports used in this small game are supported. Fail loudly
// if a future module adds unsupported import or export syntax.
const modules=new Map();
function bundle(file){
  if(modules.has(file))return;
  const exports=[];
  const code=source(file)
    .replace(/^import \{([^}]+)\} from '\.\/([a-z]+\.js)';$/gm,(_,items,id)=>{
      bundle(id);
      return 'const {'+items+'}=modules['+JSON.stringify(id)+'];';
    })
    .replace(/^export (function|class|const) (\w+)/gm,(_,kind,id)=>{
      exports.push(id);
      return kind+' '+id;
    })
    .replace("img.src='/media/'+name+'.webp';","img.src=pictures[name];");
  new Script('(()=>{'+code+'})()',{filename:file});
  modules.set(file,'modules['+JSON.stringify(file)+']=(()=>{\n'+code+'\nreturn {'+exports.join(',')+'};\n})();');
}
bundle('game.js');
const script='"use strict";\nconst modules={},pictures='+JSON.stringify(imageUrls)+';\n'+[...modules.values()].join('\n');
const artwork=`for (const name of ['crew','italia']) {
  document.documentElement.style.setProperty('--'+name+'-art','url("'+pictures[name]+'")');
}`;
const html=stampBuild(source('index.html')).replace('<html lang="en">','<html lang="en" data-offline>')
  .replace('href="/icon.svg"','href="'+data('icon.svg','image/svg+xml')+'"')
  .replace('<link rel="manifest" href="/manifest.webmanifest">','')
  .replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="/game.js"></script>',()=>'<script>'+script+'\n'+artwork+'</script>')
  .replace('</body>',()=>'<!-- '+source('media/OFL.txt').replaceAll('--','==')+' -->\n</body>');
mkdirSync('dist',{recursive:true});
writeFileSync('dist/Strada-Grand-Tour.html',html);
console.log('Built dist/Strada-Grand-Tour.html');
