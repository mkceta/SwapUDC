# Guía de Contribución a SwapUDC 🤝

<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- Copyright (C) 2026 - SwapUDC Contributors -->

¡Gracias por querer mejorar SwapUDC! Como proyecto open-source para la comunidad universitaria, valoramos cada Pull Request. Seguimos las mejores prácticas de la Eclipse Foundation para asegurar un código limpio y mantenible.

## 🏗️ Configuración del Entorno

1. **Fork & Clone**: Haz un fork del repositorio y clónalo localmente.
2. **Entorno Expo**: Asegúrate de tener instalado `expo-cli` globalmente o usa `npx expo`.
3. **Supabase Local (Opcional)**: Recomendamos usar una instancia de desarrollo en Supabase.com para pruebas rápidas.
4. **Linting**: Usamos ESLint con la configuración estándar de Expo. Ejecuta `npm run lint` antes de subir cambios.

## 🛠️ Estándares de Código

- **TypeScript por defecto**: No se aceptan Pull Requests con archivos `.js` o tipos `any` injustificados.
- **Componentes Atómicos**: Mantén los componentes pequeños y reutilizables en `/components`.
- **Hooks Personalizados**: La lógica de negocio pesada debe ir en `/hooks` para facilitar los tests unitarios.

## 📜 Convenciones de Commits

Seguimos [Conventional Commits](https://www.conventionalcommits.org/):

- `feat(ui): añadir mapa en detalle de piso`
- `fix(auth): corregir validación de dominio @udc.es`
- `docs(readme): actualizar guía de instalación`

## 🚀 Proceso de Pull Request

1. Crea una rama descriptiva (`git checkout -b feat/nueva-funcionalidad`).
2. Realiza tus cambios y asegúrate de que el proyecto compila (`npx tsc --noEmit`).
3. Haz push a tu fork y abre una PR contra la rama `main` del repositorio original.
4. Un mantenedor revisará tu código en menos de 24h (¡estamos en Hackathon mode! ⚡).

## ⚖️ Certificate of Origin (DCO)

Al contribuir, aceptas que tus aportaciones están bajo la licencia **AGPL-3.0** y que tienes el derecho legal de distribuirlas.

---
*¡Release early, release often!*
