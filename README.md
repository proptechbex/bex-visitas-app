# BEX Visitas — app instalable

App de registro de visitantes para edificios (oficial de seguridad y panel del administrador).
Publicada en **https://registro.bexrentals.com**.

- `index.html`: app del oficial (funciona sin internet, se instala en el celular).
- `admin.html`: panel del administrador (también instalable).
- Solo contiene código. Los datos de cada cliente viven en su propio Google (Sheets, Drive y Gmail),
  conectados por el enlace que reciben los oficiales y usuarios.
- Se publica sola con GitHub Actions (`.github/workflows/publicar.yml`) en cada cambio.
