import {DynamoDBClient} from '@aws-sdk/client-dynamodb';
import {DynamoDBDocumentClient,GetCommand,PutCommand,QueryCommand,UpdateCommand} from '@aws-sdk/lib-dynamodb';
import {S3Client} from '@aws-sdk/client-s3';
import {createPresignedPost} from '@aws-sdk/s3-presigned-post';
import {CognitoJwtVerifier} from 'aws-jwt-verify';
import {randomUUID} from 'node:crypto';
import {createApi,HttpError} from './core.mjs';
const region=process.env.AWS_REGION||'us-east-1';
const db=DynamoDBDocumentClient.from(new DynamoDBClient({region}));
const s3=new S3Client({region});const TableName=process.env.TABLE_NAME;
const key=(u,id)=>({PK:`USER#${u}`,SK:`TICKET#${id}`});
const clean=t=>{if(!t)return t;const {PK,SK,...rest}=t;return rest;};
const store={
 async get(u,id){return clean((await db.send(new GetCommand({TableName,Key:key(u,id),ConsistentRead:true}))).Item);},
 async create(u,t){await db.send(new PutCommand({TableName,Item:{...key(u,t.id),...t},ConditionExpression:'attribute_not_exists(PK)'}));},
 async list(u,cursor){let ExclusiveStartKey;if(cursor){try{ExclusiveStartKey=JSON.parse(Buffer.from(cursor,'base64url'));}catch{throw new HttpError(400,'Cursor inválido');}if(ExclusiveStartKey.PK!==`USER#${u}`||typeof ExclusiveStartKey.SK!=='string'||Object.keys(ExclusiveStartKey).length!==2)throw new HttpError(400,'Cursor inválido');}
 const r=await db.send(new QueryCommand({TableName,KeyConditionExpression:'PK = :p',ExpressionAttributeValues:{':p':`USER#${u}`},Limit:20,ConsistentRead:true,ExclusiveStartKey}));return {items:(r.Items||[]).map(clean),cursor:r.LastEvaluatedKey?Buffer.from(JSON.stringify(r.LastEvaluatedKey)).toString('base64url'):null};},
 async update(u,id,status,version){try{return clean((await db.send(new UpdateCommand({TableName,Key:key(u,id),UpdateExpression:'SET #s = :s, #v = :n',ConditionExpression:'#v = :v',ExpressionAttributeNames:{'#s':'status','#v':'version'},ExpressionAttributeValues:{':s':status,':n':version+1,':v':version},ReturnValues:'ALL_NEW'}))).Attributes);}catch(e){if(e.name==='ConditionalCheckFailedException')throw new HttpError(409,'Recarga el ticket antes de modificarlo');throw e;}}
};
export const api=createApi(store,async(u,id)=>{const Key=`users/${u}/tickets/${id}/${randomUUID()}`;const r=await createPresignedPost(s3,{Bucket:process.env.ATTACHMENTS_BUCKET,Key,Conditions:[['content-length-range',1,1048576]],Expires:300});return {...r,key:Key};});
let verifier;
export async function authenticate(token,method){
 if(!token?.startsWith('Bearer '))throw new HttpError(401,'Token requerido');
 verifier??=CognitoJwtVerifier.create({userPoolId:process.env.USER_POOL_ID,clientId:process.env.CLIENT_ID,tokenUse:'access'});
 let claims;try{claims=await verifier.verify(token.slice(7));}catch{throw new HttpError(401,'Token inválido o expirado');}
 const scope=method==='GET'?'mesa/read':'mesa/write';if(!(claims.scope||'').split(' ').includes(scope))throw new HttpError(403,'Scope insuficiente');return claims.sub;
}
