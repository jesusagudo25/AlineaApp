# API aditiva de personalización 03.5/03.6

Los GET, POST y PUT existentes de `/api/finance/categories` conservan rutas, propietario, CSRF, versiones, clasificación y demás reglas. No hay endpoints nuevos.

Las lecturas añaden `iconKey` y `colorKey`: cadenas opcionales que pueden ser `null`. Los registros previos quedan con ambos valores nulos. Las escrituras admiten los mismos nombres, opcionales. Omitirlos o enviar `null` conserva la personalización al editar y deja el fallback al crear; así un cliente anterior no borra una selección existente. Para elegir una apariencia neutral se puede seleccionar `more` y `blue`.

| Campo | Identificadores permitidos |
|---|---|
| `iconKey` | `food`, `cart`, `car`, `fuel`, `home`, `services`, `health`, `education`, `technology`, `entertainment`, `shopping`, `travel`, `gift`, `pets`, `sports`, `salary`, `business`, `investment`, `more` |
| `colorKey` | `blue`, `violet`, `pink`, `red`, `orange`, `amber`, `green`, `teal`, `slate` |

Valores fuera del catálogo, incluido CSS, SVG, URL, mayúsculas no reconocidas o cadena vacía, producen HTTP 400. El frontend no interpola los identificadores recibidos como CSS: los resuelve contra su catálogo local y usa fallback si son ausentes o desconocidos. El usuario no aporta imágenes ni contenido SVG.

La migración `20261213015733_CategoryAppearance` añade únicamente dos columnas nullable `varchar(30)` a `CATEGORIES`. No actualiza, borra ni recrea filas. No modifica índices, claves, relaciones, nombres o movimientos. Su `Down` generado elimina esas dos columnas y perdería la personalización: no se ejecutó ni se propone como recuperación automática. [SQL revisado](evidence/phase035-036/migration.sql).

La ampliación del catálogo se realiza en `CategoryAppearance.cs`, `CategoryVisual.tsx` y `UiIcon.tsx` (y la paleta local si se añaden colores), manteniendo los identificadores guardados; no requiere modificar el modelo de almacenamiento.
