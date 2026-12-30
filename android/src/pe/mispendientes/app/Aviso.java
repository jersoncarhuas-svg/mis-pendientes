package pe.mispendientes.app;

import android.content.*;

public class Aviso extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    if ("sonar".equals(i.getAction())) { Datos.procesar(c); Datos.programar(c); }
    else if (i.getStringExtra("id") != null) Datos.boton(c, i.getAction(), i.getStringExtra("id"), i.getStringExtra("f"));
  }
}
