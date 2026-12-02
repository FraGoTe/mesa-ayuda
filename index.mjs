import {api} from './aws.mjs';
export async function handler(event){
 try{const method=event.requestContext?.http?.method;const c=event.requestContext?.authorizer?.jwt?.claims;
 if(!c?.sub)return response(401,{error:'Token requerido'});
 if(!(c.scope||'').split(' ').includes(method==='GET'?'mesa/read':'mesa/write'))return response(403,{error:'Scope insuficiente'});
 let body={};if(event.body){const raw=event.isBase64Encoded?Buffer.from(event.body,'base64').toString():event.body;if(Buffer.byteLength(raw)>16384)return response(413,{error:'Solicitud demasiado grande'});try{body=JSON.parse(raw);}catch{return response(400,{error:'JSON inválido'});}}
 if(!body||Array.isArray(body)||typeof body!=='object')return response(400,{error:'JSON inválido'});
 const route=event.routeKey?.split(' ')[1];const path=route?.replace('{id}',event.pathParameters?.id||'')||event.rawPath;
 const r=await api({method,path,user:c.sub,body,cursor:event.queryStringParameters?.cursor});return response(r.status,r.data);
 }catch(e){console.error(JSON.stringify({requestId:event.requestContext?.requestId,error:e.name}));return response(e.status||500,{error:e.status?e.message:'Error interno'});}
}
function response(statusCode,data){return {statusCode,headers:{'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(data)};}
