# AUTH V2.2 · alcance autorizado

Autorización del propietario: Passkeys nativas de ASP.NET Core Identity 10 sobre usuarios, sesiones y autorización existentes; OTP por correo como acceso inicial y recuperación. Teléfono como identificador y ACCESO_PROTEGIDO=YES.

Registro y operaciones sensibles solo con sesión y verificación reciente. Múltiples credenciales propias, nombres y revocación; validación WebAuthn nativa, challenges temporales de consumo único, RP ID/orígenes explícitos, user verification obligatoria, CSRF, límites, auditoría y bloqueos existentes.

UI V2 permanente: acceso minimalista, Passkey principal y correo alternativo, oferta opcional tras primer OTP y Seguridad en Ajustes. Sin promesas de Face ID exclusivo ni botones simulados.

Revisar y proponer duración de sesiones sin ampliarla arbitrariamente. Validar en PostgreSQL aislado y Playwright con autenticador virtual, distinguiéndolo del iPhone físico.

Sin cambios financieros, PWA, migraciones habituales, mensajes reales, Raspberry Pi, Cloudflare, commits, pushes ni despliegues. [Implementación, configuración y propuesta de sesiones](../AUTH-V2.2.md).
