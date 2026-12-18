import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {stampBuild} from './build-id.mjs';

const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',webmanifest:'application/manifest+json',woff:'font/woff',webp:'image/webp',txt:'text/plain; charset=utf-8'};
const assets={};
for(const name of readdirSync('web',{recursive:true}).sort()){
  const ext=name.split('.').at(-1);
  if(!Object.hasOwn(types,ext))continue;
  const binary=['woff','webp'].includes(ext);
  const source=readFileSync('web/'+name,binary?'base64':'utf8');
  const body=name==='index.html'?stampBuild(source):source;
  assets['/'+name]={type:types[ext],body,binary};
}
const backend=readFileSync('worker/backend.js','utf8')
  .replaceAll('export async function','async function').replaceAll('export function','function');
const bundle=backend+'\nconst ASSETS='+JSON.stringify(assets)+`;
export default {
  async fetch(request,env){
    if(new URL(request.url).pathname.startsWith('/api/'))return handleAPI(request,env);
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405});
    return serveAsset(request,ASSETS);
  }
};
`;
mkdirSync('dist/server',{recursive:true});
writeFileSync('worker/index.js',bundle);
writeFileSync('dist/server/index.js',bundle);
console.log('Built Strada: '+Object.keys(assets).length+' embedded assets, '+Math.round(bundle.length/1024)+' kB');
