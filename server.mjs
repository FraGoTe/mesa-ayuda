import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createApi,memoryStore,HttpError} from './core.mjs';
const demo=process.env.DEMO_MODE==='true';const aws=demo?null:await import('./aws.mjs');const api=demo?createApi(memoryStore()):aws.api;
const assets={'/':'index.html','/callback.html':'index.html','/app.js':'app.js','/config.js':'config.js'};
http.createServer(async(req,res)=>{
 const send=(s,d)=>{res.writeHead(s,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(d));};
 try{const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/health')return send(200,{ok:true});
 const origin=process.env.FRONTEND_ORIGIN;if(origin&&req.headers.origin===origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','authorization,content-type');res.setHeader('Access-Control-Allow-Methods','GET,POST,PATCH,OPTIONS');}
 if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
 if(assets[url.pathname]&&req.method==='GET'){res.setHeader('content-type',url.pathname.endsWith('.js')?'text/javascript':'text/html');return res.end(await readFile(new URL(`./web/${assets[url.pathname]}`,import.meta.url)));}
 let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>16384)throw new HttpError(413,'Solicitud demasiado grande');chunks.push(chunk);}
 let body={};try{if(size)body=JSON.parse(Buffer.concat(chunks));}catch{throw new HttpError(400,'JSON inválido');}
 if(!body||typeof body!=='object'||Array.isArray(body))throw new HttpError(400,'JSON inválido');
 const user=demo?'demo-user':await aws.authenticate(req.headers.authorization,req.method);
 const r=await api({method:req.method,path:url.pathname,user,body,cursor:url.searchParams.get('cursor')});send(r.status,r.data);
 }catch(e){send(e.status||500,{error:e.status?e.message:'Error interno'});if(!e.status)console.error(e.name);}
}).listen(Number(process.env.PORT||8080),demo?'127.0.0.1':(process.env.HOST||'127.0.0.1'),()=>console.log('MesaAyuda: http://localhost:8080'));
