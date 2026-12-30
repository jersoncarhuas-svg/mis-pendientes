# Mis pendientes

Copia de seguridad del código. La app que se usa está en Claude: https://claude.ai/artifact/2zfgGW98JDKZ17szywwGjE

- `web/`: la app compartida (iPhone, iPad, Android y PC). La lista, los avisos y las reuniones funcionan solo dentro de Claude.
- `android/`: el código de la app instalable para Android (versión 1.0, con su propia lista).

La clave para firmar la app de Android no está aquí, a propósito.

## Versión para GitHub (en preparación)

- `docs/`: la página que publica GitHub. Se arma con `python3 github/armar.py`; no se edita a mano.
- `github/config.js`: los datos del proyecto de Firebase. Todavía está vacío.
- `github/firestore.rules`: las reglas que hacen privada la lista. Van en la consola de Firebase.
- `github/nube.js`: conecta la app con Firebase, Google Calendar y el micrófono del navegador.
