import {randomUUID} from 'node:crypto';
export class HttpError extends Error {constructor(status,message){super(message);this.status=status;}}
export function createApi(store,signUpload){
 return async ({method,path,user,body={},cursor})=>{
  if(!user) throw new HttpError(401,'Inicia sesión');
  const match=path.match(/^\/tickets(?:\/([a-f0-9-]{36})(\/upload-url)?)?$/);
  if(!match) throw new HttpError(404,'Ruta desconocida');
  const id=match[1];
  if(!id && method==='GET') return {status:200,data:await store.list(user,cursor)};
  if(!id && method==='POST'){
   if(typeof body.title!=='string'||!body.title.trim()||body.title.length>120||typeof body.description!=='string'||body.description.length>4000) throw new HttpError(400,'Título o descripción inválidos');
   const ticket={id:randomUUID(),title:body.title.trim(),description:body.description,status:'ABIERTO',version:1,createdAt:new Date().toISOString()};
   await store.create(user,ticket);return {status:201,data:ticket};
  }
  if(!id) throw new HttpError(405,'Método no permitido');
  const item=await store.get(user,id);if(!item) throw new HttpError(404,'Ticket no encontrado');
  if(match[2]&&method==='POST'){
   if(!signUpload) throw new HttpError(501,'Adjuntos no disponibles en demo');
   return {status:200,data:await signUpload(user,id)};
  }
  if(match[2]) throw new HttpError(405,'Método no permitido');
  if(method==='GET') return {status:200,data:item};
  if(method==='PATCH'){
   if(!['ABIERTO','CERRADO'].includes(body.status)||!Number.isSafeInteger(body.version)||body.version<1) throw new HttpError(400,'Estado o versión inválidos');
   return {status:200,data:await store.update(user,id,body.status,body.version)};
  }
  throw new HttpError(405,'Método no permitido');
 };
}
export function memoryStore(){
 const data=new Map();const key=(u,id)=>`${u}/${id}`;
 return {async list(u,c){const items=[...data.entries()].filter(([k])=>k.startsWith(`${u}/`)).map(([,v])=>v);const i=Number(c||0);if(!Number.isSafeInteger(i)||i<0)throw new HttpError(400,'Cursor inválido');return {items:items.slice(i,i+20),cursor:i+20<items.length?String(i+20):null};},async get(u,id){return data.get(key(u,id));},async create(u,t){data.set(key(u,t.id),t);},async update(u,id,status,version){const t=data.get(key(u,id));if(!t)throw new HttpError(404,'Ticket no encontrado');if(t.version!==version)throw new HttpError(409,'Recarga el ticket antes de modificarlo');const n={...t,status,version:version+1};data.set(key(u,id),n);return n;}};
}
