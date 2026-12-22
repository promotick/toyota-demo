# Admin de beneficios

Panel de administración para programas de beneficios, en Angular 22 con el sistema de diseño Zonacards. Toyota es el primer programa; otro programa se arma con un archivo de configuración, sin tocar código.

## Empezar

Requiere Node 24 LTS (24.15 o superior). Con Node 25 funciona, pero Angular avisa que no lo soporta.

```bash
npm install
npm start            # http://localhost:4330, con datos simulados
```

En la pantalla de ingreso hay un botón por cada rol de prueba. Las cuentas están en `src/app/mocks/demo-users.ts`.

| Comando | Qué hace |
|---|---|
| `npm start` | Desarrollo con API simulada |
| `npm run build:demo` y `npm run serve:demo` | Demo compilada, servida con cabeceras de seguridad en http://localhost:4331 |
| `npm run check:prod` | Compila producción y falla si queda algo de la demo |
| `npm test` | Pruebas unitarias |
| `npm run test:e2e` | Compila la demo y corre las pruebas de navegador (la primera vez: `npx playwright install chromium`) |
| `npm run check` | Todo lo anterior |

## Ver estados de la demo

- `?escenario=vacio`, `?escenario=error`, `?escenario=lento` en cualquier pantalla.
- `?programa=ejemplo` muestra el mismo panel como otro programa; `?programa=toyota` regresa.
- Los cambios duran mientras la pestaña esté abierta. Al día siguiente los datos se regeneran.

## Demo publicada

Cada vez que se sube a `main`, GitHub publica la demo en https://promotick.github.io/toyota-demo/ (`.github/workflows/pages.yml`). Es pública y usa solo datos simulados: lo que cada persona cambia queda en su navegador.

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md): cómo está armado y cómo agregar un módulo
- [Replicar](docs/REPLICAR.md): crear el Admin de otro programa
- [API](docs/API.md): contrato que debe cumplir el backend
- [Producción](docs/PRODUCCION.md): qué falta y qué revisar antes de publicar
