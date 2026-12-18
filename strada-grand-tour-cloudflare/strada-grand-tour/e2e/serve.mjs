import {createServer} from 'node:http';
import worker from '../worker/index.js';

const origin='http://127.0.0.1:4173';
createServer(async(req,res)=>{
  try{
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    const url=new URL(req.url,origin);
    if(url.origin!==origin){res.writeHead(400);res.end();return;}
    const response=await worker.fetch(new Request(url,{method:req.method}),{});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch(error){
    console.error(error);
    res.writeHead(500);res.end('Test server error');
  }
}).listen(4173,'127.0.0.1');
