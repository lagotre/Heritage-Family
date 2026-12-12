# Legado Histórico

Árbol genealógico familiar.

## Abrirlo en este computador

    npm install
    npm run dev

Luego entra a http://localhost:3000

## Conexión con Supabase

Crea un archivo `.env.local` (en Vercel van como variables de entorno):

    NEXT_PUBLIC_SUPABASE_URL=...
    NEXT_PUBLIC_SUPABASE_KEY=...   (clave publicable)

## Etapa actual: evaluación

La aplicación está **abierta**: quien tenga el enlace puede ver y editar. Falta agregar cuentas, aprobación y roles.

Todo cambio o borrado queda copiado en la tabla `historial`, visible solo desde Supabase.
