package pe.mispendientes.alarma;

import android.content.*;

/** El equipo borra las alarmas al reiniciar: aquí se vuelven a poner. */
public class Arranque extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) { Alarmas.programar(c); }
}
