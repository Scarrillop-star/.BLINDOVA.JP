# BLINDOVA — Plataforma educativa accesible

BLINDOVA es la renovación del proyecto MEMORA. Conserva el registro de asistencia y agrega calendario personal, tareas del docente, entregas y guías de pasos sugeridos. La interfaz incluye controles de lectura por voz del navegador y estructura semántica para facilitar el uso con lectores de pantalla.

## Cuentas de demostración

| Usuario | Contraseña | Rol |
|---|---|---|
| usuario1 | 1234 | Estudiante |
| usuario2 | 1234 | Estudiante |
| usuario3 | 1234 | Estudiante |
| docente | 1234 | Docente |

Estas credenciales son únicamente para el prototipo escolar. No deben usarse para cuentas reales.

## Ejecutar localmente

Necesitas Node.js 18 o superior.

```bash
npm install
npm start
```

Abre `http://localhost:3000`.

Para restablecer las cuentas de demostración:

```bash
npm run seed
```

## Publicar con GitHub y Render

1. Descomprime este proyecto.
2. Abre la carpeta descomprimida y **sube lo que hay DENTRO** a tu repositorio de GitHub (no la carpeta). En la página principal del repositorio debes ver directamente `package.json`, `server.js`, `db.js`, `routes`, `public`… Si ves una sola carpeta (por ejemplo `BLINDOVA`) y `package.json` está dentro de ella, Render no lo encontrará.
3. En Render crea un servicio **New Web Service** y conecta ese repositorio.
4. Configura:
   - Language / Runtime: `Node`
   - Root Directory: déjalo vacío
   - Build Command: `npm install`
   - Start Command: `npm start`
5. Añade estas variables de entorno:
   - `NODE_VERSION` = `20` (esto es importante: Render usa Node 24 por defecto y `better-sqlite3` 9 no funciona con esa versión)
   - `NODE_ENV` = `production`
   - `SESSION_SECRET` = una cadena larga, privada y difícil de adivinar
   - `MEMORA_ESP32_KEY` = una clave privada que también configurarás en el ESP32
   - `MEMORA_TZ` = `America/Guayaquil`

Si el despliegue falla, entra a **Logs** en Render y mira las últimas líneas: dicen qué pasó. El proyecto ya fija Node 20 en `package.json` y `.node-version`, y crea solo la carpeta `data`, pero la variable `NODE_VERSION` es la forma más segura.

### Importante sobre la base de datos

El proyecto heredado utiliza SQLite en `data/memora.db`. En un hosting con almacenamiento efímero, los datos pueden perderse cuando el servicio se reinicia o se vuelve a desplegar. Para conservar asistencias, tareas, entregas y calendarios en producción, configura un disco persistente compatible con tu plan de Render o migra la base de datos a PostgreSQL antes de usarlo con datos reales. No consideres los datos del prototipo como respaldo.

## Funciones incluidas

- **Inicio de sesión normal:** usuario y contraseña.
- **Acceso por huella:** la página crea una solicitud temporal y espera la identificación del ESP32.
- **Asistencia:** conserva el cálculo de presente, atraso y ausente del proyecto anterior.
- **Mi calendario:** cada cuenta puede guardar actividades propias por fecha y asignar un color discreto.
- **Tareas:** el docente publica asignatura, día, instrucciones y fecha límite.
- **Entregas:** el estudiante redacta y envía su respuesta; el docente puede consultar las entregas.
- **Pasos:** la aplicación genera una guía orientativa mediante reglas sencillas según el tipo de tarea. No utiliza IA todavía.
- **Lectura por voz:** usa la voz disponible en el navegador mediante Speech Synthesis. La voz exacta depende del dispositivo y del navegador.

## Integración de huella: estado y requisito del ESP32

El inicio de sesión visual está preparado, pero para que el acceso biométrico funcione con el sensor real también se debe actualizar el firmware del ESP32.

Flujo previsto:
1. El navegador crea una solicitud temporal en `POST /api/auth/fingerprint/challenge`.
2. El ESP32 consulta `GET /api/auth/fingerprint/pending` enviando el encabezado `x-memora-key`.
3. Al reconocer la huella, el ESP32 envía `POST /api/auth/fingerprint/identify` con `challenge_id` y `student_id`, usando el mismo encabezado.
4. El navegador detecta la confirmación, abre la cuenta correspondiente y se registra la asistencia.

El ESP32 debe consultar las solicitudes pendientes mientras la pantalla de acceso está esperando. El identificador `student_id` debe corresponder al ID real del estudiante en la base de datos. El código del ESP32 todavía debe adaptarse a este nuevo intercambio; el botón de huella no puede reconocer por sí solo un sensor que no esté conectado.

La ruta anterior `POST /api/attendance/fingerprint` se conserva para el registro directo de asistencia que ya utilizaba el proyecto.

## Accesibilidad

- Navegación mediante enlaces y botones con nombres claros.
- Etiquetas asociadas a los campos.
- Mensajes de estado anunciados mediante `aria-live`.
- Botón para escuchar el contenido principal y botón para detener la lectura.
- Diseño responsive y controles visibles de alto contraste.

La lectura de voz incorporada es una ayuda básica. Para una versión final dirigida a personas ciegas, debe probarse con lectores de pantalla reales (por ejemplo NVDA en Windows y TalkBack en Android) y con el sensor físico.
