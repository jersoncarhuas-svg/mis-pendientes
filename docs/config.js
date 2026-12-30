// Datos de tu proyecto de Firebase (Configuración del proyecto, Tus apps, Configuración del SDK).
// No es una clave secreta: lo que protege tu lista son las reglas de firestore.rules.
window.CONFIG_FIREBASE = {
  apiKey: 'AIzaSyD00yh5pKkSah8YAjYh8p6uGGyIDwde10g',
  authDomain: 'mis-pendientes-9c6b3.firebaseapp.com',
  projectId: 'mis-pendientes-9c6b3',
  storageBucket: 'mis-pendientes-9c6b3.firebasestorage.app',
  messagingSenderId: '36013485178',
  appId: '1:36013485178:web:13edc50e3fbb4c57699fc3'
};
// Voz grabada: la app graba el audio y Gemini, dentro de tu Firebase, lo pasa a texto. Apagada mientras "sitio" esté vacío.
// "sitio" es la clave de sitio de reCAPTCHA v3, que es pública. La clave secreta va solo en la consola de Firebase, en App Check.
window.CONFIG_VOZ = {sitio: '', modelo: 'gemini-3.5-flash-lite'};
