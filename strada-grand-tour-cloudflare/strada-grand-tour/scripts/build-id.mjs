import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';

// Identical source bytes produce the same ID in CI, Cloudflare and local builds.
export function getBuildId(){
  const hash=createHash('sha256');
  const files=readdirSync('web',{recursive:true,withFileTypes:true})
    .filter(file=>file.isFile())
    .map(file=>file.parentPath+'/'+file.name)
    .concat(['worker/backend.js','scripts/build.mjs','scripts/build-id.mjs','scripts/offline.mjs'])
    .sort();
  for(const file of files){
    const bytes=readFileSync(file);
    hash.update(file+'\0'+bytes.length+'\0').update(bytes);
  }
  return hash.digest('hex').slice(0,12);
}

export function stampBuild(html){
  const marker='id="buildVersion">Build local<';
  if(!html.includes(marker))throw new Error('Missing build label in web/index.html');
  return html.replace(marker,'id="buildVersion">Build '+getBuildId()+'<');
}
