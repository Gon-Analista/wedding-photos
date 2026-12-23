# Pásame las Fotos

Álbum compartido para una boda. Los invitados escanean un QR, suben fotos sin registrarse y ven las de todos. También dan corazones, cumplen retos y escriben en un libro de deseos. Los novios lo descargan completo en ZIP.

Funciona en Cloudflare: Workers (web), R2 (fotos) y D1 (lista de fotos). Los límites gratuitos alcanzan para una boda normal.

## Probar en tu computadora

Necesitas Node 22 o posterior.

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

- Invitados: `http://localhost:8787/#invitados-de-prueba`
- Novios: `http://localhost:8787/novios#novios-de-prueba`

Pruebas automáticas: `npm test`

## Publicar

1. Crea una cuenta en [Cloudflare](https://dash.cloudflare.com) y activa **R2** en el panel.

2. Inicia sesión y crea la base de datos y el almacén:

   ```bash
   npx wrangler login
   ```
   ```bash
   npx wrangler d1 create pasame-las-fotos
   ```
   ```bash
   npx wrangler r2 bucket create pasame-las-fotos
   ```

3. En `wrangler.jsonc`, pega el `database_id` que mostró el segundo comando y revisa `COUPLE`.

4. Publica. Al final verás la dirección `https://pasame-las-fotos.<tu-subdominio>.workers.dev`:

   ```bash
   npm run deploy
   ```

5. Crea dos claves distintas. Ejecuta esto dos veces y guarda los resultados:

   ```bash
   node -e "console.log(require('crypto').randomBytes(12).toString('base64url'))"
   ```

   Guárdalas en Cloudflare, una en cada comando:

   ```bash
   npx wrangler secret put GUEST_KEY
   ```
   ```bash
   npx wrangler secret put ADMIN_KEY
   ```

   Opcional: con `npx wrangler secret put PLAYLIST_URL` guardas una lista de Spotify y los invitados verán un botón para abrirla.

6. Abre `https://<tu-dirección>/novios#<ADMIN_KEY>`. Ahí están el QR para imprimir, la descarga y el botón para cerrar la subida. **No compartas ese enlace con los invitados.**

   Si cambias `GUEST_KEY` o la dirección, los QR ya impresos dejan de funcionar.

### Fotos directo a R2 (recomendado para la boda)

Sin este paso todo funciona, pero cada miniatura gasta una de las 100.000 peticiones diarias gratuitas de Workers. Con él, las fotos no pasan por el Worker.

1. En `r2-cors.json`, pon tu dirección real (sin `/` al final) y ejecuta:

   ```bash
   npx wrangler r2 bucket cors set pasame-las-fotos --file r2-cors.json
   ```

2. En el panel de Cloudflare, dentro de R2, crea un token de API con permiso **Object Read & Write** solo para el bucket `pasame-las-fotos`.

3. Guarda los tres datos que te da (el *Account ID* también aparece en la página de R2):

   ```bash
   npx wrangler secret put R2_ACCOUNT_ID
   ```
   ```bash
   npx wrangler secret put R2_ACCESS_KEY_ID
   ```
   ```bash
   npx wrangler secret put R2_SECRET_ACCESS_KEY
   ```

4. Sube y abre una foto para comprobarlo. Si falla, borra el secreto `R2_ACCESS_KEY_ID` y volverá al modo anterior.

## Nombres y retos

Al entrar por primera vez se pregunta el nombre, que queda guardado para ese teléfono y aparece en sus fotos. Hay que escribirlo para entrar y se cambia tocando el saludo de la portada. Los retos están en `public/missions.js`; se dan por cumplidos al subir una foto desde su tarjeta, sin comprobar el contenido.

En el panel, los novios ven los invitados con sus fotos y retos, quiénes completaron los ocho y las fotos de cada reto.

## Pantalla en vivo

Es una página para el proyector o la tele del salón: va pasando las fotos, muestra primero las recién llegadas, intercala mensajes del libro de deseos y deja el QR siempre a la vista. Se abre desde el panel de los novios. En una computadora ajena usa el botón **Copiar enlace** de esa sección, que no da acceso al panel.

Lo que borran los novios desaparece de la pantalla en unos 15 segundos. Los mensajes borrados dejan de salir en un minuto.

## Antes y después de la boda

- Una semana antes, pruébalo con iPhone y Android, usando los datos móviles del salón.
- Prueba la pantalla en el proyector del salón y con su internet.
- Imprime una hoja y escanéala antes de imprimir el resto.
- Después, descarga los ZIP desde una computadora, guarda dos copias y cierra la subida.

## Detalles

- Las fotos se convierten a JPEG en el teléfono, con un máximo de 4096 px por lado. Así se resuelven las HEIC de iPhone y se elimina la ubicación GPS.
- Cada dispositivo puede dar un corazón por foto y dejar hasta 20 mensajes.
- Solo admite fotos, no videos.
- Cada invitado puede borrar las suyas desde el mismo teléfono, y se eliminan al momento. Lo que borran los novios va a la papelera del panel, donde se puede restaurar o eliminar para siempre. También pueden ocultar fotos: no las ve nadie más, pero se incluyen en la descarga.
- Deja de aceptar fotos al llegar a 9,5 GB (`MAX_TOTAL_GB`).
