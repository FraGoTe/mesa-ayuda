# MesaAyuda: código del laboratorio

Aplicación educativa en JavaScript con frontend, servidor EC2 y handler Lambda. Requiere Node.js 22 o superior. No crea recursos AWS automáticamente.

## Probar sin AWS

Desde esta carpeta, ejecutar `npm run demo` y abrir http://localhost:8080. No requiere npm install ni credenciales: la demo utiliza solo módulos de Node. Los datos están en memoria y desaparecen al reiniciar. Los adjuntos están deshabilitados. La demo escucha únicamente en loopback y no debe exponerse a Internet.

Ejecutar `npm test` para verificar aislamiento entre usuarios, conflictos de versión, validación y paginación.

## Archivos

- `core.mjs`: reglas independientes de AWS y almacenamiento en memoria.
- `aws.mjs`: persistencia DynamoDB, POST firmado S3 y autenticación Cognito para EC2.
- `index.mjs`: handler Lambda para API Gateway HTTP API payload 2.0.
- `server.mjs`: servidor HTTP para EC2/local, escucha en loopback por defecto.
- `web/`: interfaz, flujo Cognito Authorization Code + PKCE y callback.
- `mesa.service`: unidad systemd de ejemplo; comprobar la ruta `/usr/bin/node`.

## Instalación de dependencias para AWS

Con Node.js 22: `npm ci --omit=dev` si existe package-lock.json; si no, `npm install --omit=dev`. npm prepara librerías, no es AWS CLI. Conservar el lockfile generado para reproducir el paquete.

## Recursos desde la consola

1. Revisar Billing → Free Tier y Credits. EC2, IPv4, EBS, frontend y API pueden consumir créditos. Sin beneficios vigentes, la demo local es la alternativa sin AWS.
2. Crear DynamoDB `mesa-lab`: PK String, SK String, Standard, Provisioned 1 RCU/1 WCU, Auto Scaling desactivado. No activar PITR ni backups para los datos ficticios del taller.
3. Crear S3 privado de adjuntos, SSE-S3, sin versionado. Crear otro bucket privado para `web/` y una distribución CloudFront con OAC. Copiar la política sugerida por CloudFront al bucket web, restringida a esa distribución. Default root object `index.html`. Usar origen S3 normal, no website endpoint.
4. Crear Cognito User Pool y cliente SPA sin secreto. Crear dominio Cognito y resource server `mesa`, scopes `read` y `write`. Habilitar Authorization Code, openid y ambos scopes en el cliente. Registrar exactamente `https://DOMINIO-CLOUDFRONT/callback.html` y logout `https://DOMINIO-CLOUDFRONT/`. Habilitar registro de usuarios para el taller y confirmar los correos de dos usuarios.
5. Crear rol Lambda con AWSLambdaBasicExecutionRole y política de datos: dynamodb:GetItem, Query, PutItem, UpdateItem sobre ARN de la tabla; s3:PutObject sobre `arn:aws:s3:::BUCKET/users/*`.
6. Crear una Lambda Node.js 22 x86_64, 256 MB, timeout 10 s, fuera de VPC. Handler `index.handler`. Variables TABLE_NAME, ATTACHMENTS_BUCKET, USER_POOL_ID, CLIENT_ID. Lambda proporciona AWS_REGION: no sobrescribirla.
7. Comprimir `index.mjs`, `aws.mjs`, `core.mjs`, package.json y node_modules en la raíz de un ZIP. Cargar con Code → Upload from → .zip file. El ZIP del proyecto fuente no sustituye este paquete con dependencias.
8. Crear HTTP API de API Gateway, integración Lambda payload 2.0, stage lab y auto-deploy. Crear rutas POST /tickets, GET /tickets, GET /tickets/{id}, PATCH /tickets/{id}, POST /tickets/{id}/upload-url. Todas apuntan a la misma Lambda. Conceder a API Gateway el permiso de invocación.
9. Crear JWT authorizer: identity source `$request.header.Authorization`, issuer `https://cognito-idp.us-east-1.amazonaws.com/POOL_ID`, audience CLIENT_ID. Asociarlo a todas las rutas; scope `mesa/read` para GET, `mesa/write` para POST/PATCH. No crear Function URL pública.
10. En CORS de API Gateway, permitir el origen CloudFront exacto, métodos GET/POST/PATCH/OPTIONS y headers authorization/content-type. Sin barra final en el origen.
11. Configurar CORS en el bucket de adjuntos como se indica abajo. El POST firmado exige archivos de 1 byte a 1 MiB y dura cinco minutos.
12. Editar `web/config.js`: demo=false, apiBase=`https://API_ID.execute-api.us-east-1.amazonaws.com/lab`, clientId, cognitoDomain y callbacks. Subir **el contenido** de web/ al bucket web. Invalidar `/*` en CloudFront si se reemplazan archivos, revisando su cobertura.
13. Iniciar sesión y probar creación, listado, cambio de estado y adjunto. En CloudWatch, fijar retención de `/aws/lambda/mesa-api` a 1 día. Verificar el aislamiento con otro usuario.

### CORS de S3

En Permissions → CORS, sustituir el dominio y pegar:

```json
[{"AllowedOrigins":["https://DOMINIO-CLOUDFRONT"],"AllowedMethods":["POST"],"AllowedHeaders":["*"],"MaxAgeSeconds":300}]
```

Los objetos no se hacen públicos. El código no implementa listado o descarga de adjuntos ni los registra como entidad en DynamoDB: la carga se comprueba en la consola S3.

## EC2 opcional

Confirmar cobertura para cómputo, EBS e IPv4. Crear una sola t3.micro elegible con Amazon Linux 2023, 8 GiB gp3, CPU Standard, en subred pública con ruta al Internet Gateway e IPv4 automática. Sin NAT ni ALB. Security group sin entrada y salida HTTPS. Rol EC2 con AmazonSSMManagedInstanceCore y la política de datos anterior.

Desde Connect → Session Manager, instalar Node.js 22, colocar el código en `/opt/mesa` e instalar dependencias. Crear usuario de servicio `mesa` y darle lectura al proyecto. Copiar `.env.example` a `/etc/mesa.env`, completar valores y protegerlo. Copiar mesa.service a `/etc/systemd/system/`, comprobar la ruta de Node y ejecutar:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now mesa
curl http://127.0.0.1:8080/health
curl -i http://127.0.0.1:8080/tickets
```

El segundo curl debe recibir 401. No establecer DEMO_MODE en EC2. El servicio real valida access tokens de Cognito. La web pública del taller usa Lambda; EC2 se prueba dentro de Session Manager para no añadir dominio, TLS público o balanceador. Terminar la instancia después de la práctica y revisar el volumen.

## Límites y pruebas

Esta entrega es un laboratorio, no un servicio de producción. No incluye idempotencia de POST, borrado de tickets, roles de agentes, recuperación, antivirus ni refresco automático de tokens. Si vence el token, volver a iniciar sesión. Los access tokens de la SPA se guardan en sessionStorage; revisar el diseño de sesión y protección XSS antes de producción.

Las pruebas locales cubren reglas de negocio y un almacenamiento en memoria. No certifican políticas IAM, despliegue AWS, integración Cognito, facturación ni una carga real en S3: comprobar esos puntos en la cuenta del laboratorio.

## Limpieza

Eliminar API, Lambda, logs, tabla, pool y cliente Cognito. Deshabilitar/eliminar CloudFront, vaciar/eliminar buckets. Terminar EC2 y eliminar EBS restante, roles y red exclusivos del ejercicio. Revisar Billing tras la actualización del consumo. No borrar recursos compartidos con otros proyectos.
