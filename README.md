# SwapUDC 🎓🔄

**SwapUDC** es la aplicación definitiva para la comunidad universitaria de la UDC (Universidade da Coruña). Diseñada por y para estudiantes, facilita la economía circular y la búsqueda de vivienda de forma segura y eficiente.

![Capas](https://img.shields.io/badge/Stack-React_Native_%7C_Expo_%7C_Supabase-blue)
![License](https://img.shields.io/badge/License-AGPL--3.0-green)

## 🌟 Características Principales

### 🛒 Marketplace Universitario
- **Compra/Venta de Productos**: Todo lo que un estudiante necesita: libros, apuntes, ropa, electrónica y más.
- **Categorías Específicas**: Organizado por tipo de producto para encontrar lo que buscas en segundos.
- **Lógica de Intercambio**: Pensado para facilitar el trueque o la venta directa.

### 🏠 Buscador de Pisos y Habitaciones
- **Feed de Alojamiento**: Especializado en zonas universitarias (Riazor, Elviña, Campus, Zapateira...).
- **Mapa Interactivo**: Visualiza la ubicación exacta de los pisos disponibles.
- **Filtros Avanzados**: Habitaciones, servicios (ascensor, calefacción), electrodomésticos, etc.

### 🎮 Gamificación y Logros
- **Sistema de Medallas**: Gana logros por publicar anuncios, realizar búsquedas o ser un "Trader" activo.
- **Perfil de Usuario**: Muestra tu reputación y tus hitos conseguidos en la plataforma.

### 💬 Comunicación y Seguridad
- **Chat Integrado**: Negocia y concreta detalles sin salir de la app.
- **Pagos con Stripe**: Transacciones seguras con soporte para Stripe Payments.
- **Autenticación UDC**: Acceso restringido a correos `@udc.es` para asegurar una comunidad real.

## 🛠️ Stack Tecnológico

- **Frontend**: [React Native](https://reactnative.dev/) + [Expo](https://expo.dev/) (SDK 54).
- **Enrutamiento**: Expo Router.
- **Backend-as-a-Service**: [Supabase](https://supabase.com/) (Database, Auth, Storage, Edge Functions).
- **Mapas**: React Native Maps.
- **Pagos**: Stripe SDK.
- **Tema**: Soporte nativo para Modo Claro y Oscuro.

## 🚀 Instalación y Desarrollo

1. **Clonar el repositorio**:
   ```bash
   git clone https://github.com/mkceta/SwapUDC.git
   cd SwapUDC
   ```

2. **Instalar dependencias**:
   ```bash
   npm install
   ```

3. **Variables de Entorno**:
   Crea un archivo `.env` o configura las constantes en `utils/supabase.ts` con tus credenciales de Supabase.

4. **Ejecutar el proyecto**:
   ```bash
   npx expo start
   ```

## ⚖️ Licencia

Este proyecto está bajo la licencia **GNU Affero General Public License v3.0 (AGPL-3.0)**. 

Significa que cualquier persona que use este software a través de la red tiene derecho a recibir el código fuente. Para más detalles, consulta el archivo [LICENSE](./LICENSE).

---
*Desarrollado con ❤️ para la UDC.*
