package pe.mispendientes.alarma;

import android.content.*;

/** Despierta a la hora de cada aviso y cada pocos minutos para ver si la lista cambió. */
public class Sonar extends BroadcastReceiver {
  @Override public void onReceive(final Context c, Intent i) {
    final String a = String.valueOf(i.getAction());
    if (a.equals("parar") || a.equals("luego")) { Tono.cerrar(c, a.equals("luego")); return; }
    final PendingResult r = goAsync();
    new Thread() { @Override public void run() { try { trabajar(c, a.equals("sonar")); } finally { if (r != null) r.finish(); } } }.start();
  }
  /** Antes de sonar mira lo último de la lista, por si ya se marcó OK en otro equipo. Si no hay red, suena igual. */
  static void trabajar(final Context c, boolean suena) {
    Alarmas.programar(c); // primero deja puesta la siguiente, por si el sistema corta este trabajo
    Thread t = new Thread() { @Override public void run() { Nube.traer(c); } };
    t.start();
    try { t.join(suena ? 4000 : 8000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    Tono.tocar(c, Alarmas.vencidas(c));
    Alarmas.programar(c);
    Main.refrescar();
  }
}
