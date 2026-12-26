# Percha

Armario digital para el iPhone. Es una web app sin servidor: se aloja en GitHub Pages y tus datos se quedan en tu teléfono.

## Publicarla

1. Crea un repositorio en GitHub y sube esta carpeta. Con una cuenta gratuita, GitHub Pages exige que sea público.
2. En **Settings → Pages**, elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`.
3. En un par de minutos estará en `https://TU-USUARIO.github.io/TU-REPO/`.

El repositorio contiene solo el código. Las fotos, prendas y claves nunca se suben.

## Instalarla en el iPhone

Abre la dirección en **Safari** → **Compartir** → **Añadir a pantalla de inicio**. Ábrela siempre desde ese icono: Safari y la app instalada guardan los datos por separado.

## Qué hace

- **Hoy:** looks según clima, ocasión, colores y lo que usaste hace poco. Puedes fijar prendas y descartar combinaciones.
- **Armario:** varias fotos a la vez, recorte de fondo, retoque a mano, filtros, lavado, préstamos y lista de deseos con «¿combina con lo que tengo?».
- **Looks:** lienzo táctil, estilista con IA y probador (con IA o a mano).
- **Plan:** calendario de uso, semana planeada, diario con foto y maletas según el pronóstico.
- **Más:** costo por uso, prendas olvidadas, copias de seguridad y ajustes.
- **Giro 3D** de cada prenda, con foto opcional de la espalda.

## IA (opcional)

Todo lo demás funciona sin claves. Se añaden en **Más → Ajustes**:

| Servicio | Para qué | Costo |
|---|---|---|
| Claude API | Rellena la ficha desde la foto, revisa que el render sea fiel y hace de estilista | Por uso |
| fal.ai | Aísla la prenda y crea su render (Nano Banana 3), y probador (FASHN v1.6) | Por uso; probador, unos US$0.075 por prenda |

Con las dos claves, al añadir una foto: Claude describe la prenda, fal.ai genera el render con fondo transparente y Claude lo compara con la foto. Si no es fiel se repite una vez, y si sigue sin serlo se usa el recorte. La foto original siempre se conserva.

Las claves se guardan sin cifrar en el dispositivo y van directas a cada servicio. Ponles un límite de gasto. No las escribas nunca en el código.

## Límites

- El probador muestra apariencia, no talla. No funciona con calzado ni accesorios.
- El giro 3D es la foto con grosor, no un modelo real de la prenda.
- No hay sincronización entre dispositivos ni notificaciones: haría falta un servidor. Para pasar datos, exporta e importa una copia.

## Desarrollo

```
python -m http.server 8123      # abrir http://localhost:8123
node --test tests/*.test.mjs    # pruebas
node tools/stamp.mjs            # obligatorio tras cada cambio: actualiza la versión sin conexión
```

Clima: [Open-Meteo](https://open-meteo.com). `vendor/anthropic.js` es el SDK oficial de Claude 1.25.0 empaquetado con esbuild (licencia en `vendor/anthropic.LICENSE`).
