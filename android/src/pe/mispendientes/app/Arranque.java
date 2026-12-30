package pe.mispendientes.app;

import android.content.*;

/** El teléfono borra las alarmas al reiniciar: aquí se vuelven a poner. */
public class Arranque extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) { Datos.procesar(c); Datos.programar(c); }
}
