package pe.mispendientes.app;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import android.util.AtomicFile;
import java.io.*;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.*;

/** Guarda la lista y decide cuándo suena cada aviso. */
final class Datos {
  static final String CANAL = "avisos";
  static final long MIN = 60000L;
  static long desfase = 0; // solo lo cambian las pruebas
  private Datos() {}
  static long ahora() { return System.currentTimeMillis() + desfase; }

  private static AtomicFile archivo(Context c) { return new AtomicFile(new File(c.getFilesDir(), "pendientes.json")); }
  private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("estado", 0); }

  static synchronized String leer(Context c) {
    try { return new String(archivo(c).readFully(), "UTF-8"); }
    catch (FileNotFoundException e) { return ""; }
    catch (IOException e) { throw new RuntimeException(e); }
  }
  private static void escribir(Context c, String s) throws IOException {
    AtomicFile f = archivo(c);
    FileOutputStream o = f.startWrite();
    try { o.write(s.getBytes("UTF-8")); f.finishWrite(o); } catch (IOException e) { f.failWrite(o); throw e; }
  }
  private static JSONObject json(Context c) throws JSONException {
    String s = leer(c);
    return s.isEmpty() ? new JSONObject() : new JSONObject(s);
  }

  /** Antes de cambiar la lista, avisa lo que ya venció con la lista anterior. */
  static synchronized boolean guardar(Context c, String s) {
    try { new JSONObject(s); procesar(c); escribir(c, s); programar(c); return true; }
    catch (Exception e) { android.util.Log.e("pendientes", "guardar", e); return false; }
  }

  static String dia(Calendar k) { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(k.getTime()); }
  static String hoy() { Calendar k = Calendar.getInstance(); k.setTimeInMillis(ahora()); return dia(k); }
  private static Calendar cal(String fecha, String hora) {
    Calendar k = Calendar.getInstance();
    k.clear();
    String[] f = fecha.split("-"), h = hora.split(":");
    k.set(Integer.parseInt(f[0]), Integer.parseInt(f[1]) - 1, Integer.parseInt(f[2]), Integer.parseInt(h[0]), Integer.parseInt(h[1]), 0);
    return k;
  }
  static boolean toca(JSONObject x, String f) {
    String ini = x.optString("fecha"), r = x.optString("repite");
    if (r.isEmpty()) return ini.equals(f);
    if (ini.isEmpty() || f.compareTo(ini) < 0) return false;
    int d = cal(f, "12:00").get(Calendar.DAY_OF_WEEK);
    if (r.equals("diario")) return true;
    if (r.equals("laboral")) return d != Calendar.SATURDAY && d != Calendar.SUNDAY;
    return d == cal(ini, "12:00").get(Calendar.DAY_OF_WEEK);
  }
  static boolean hecho(JSONObject x, String f) {
    if (x.optString("repite").isEmpty()) return x.optBoolean("hecho");
    JSONObject h = x.optJSONObject("hechos");
    Object v = h == null ? null : h.opt(f);
    return v != null && !Boolean.FALSE.equals(v) && !"".equals(v);
  }

  /** Próximo aviso de un pendiente después de t, o Long.MAX_VALUE. */
  static long proximo(JSONObject x, long t) {
    long mejor = Long.MAX_VALUE, p = x.optLong("pospuesto", 0);
    String hora = x.optString("hora"), fecha = x.optString("fecha");
    if (p > t && !(x.optString("repite").isEmpty() && x.optBoolean("hecho"))) mejor = p;
    if (hora.isEmpty() || fecha.isEmpty()) return mejor;
    long antes = x.optInt("antes") * MIN;
    if (x.optString("repite").isEmpty()) {
      long s = cal(fecha, hora).getTimeInMillis() - antes;
      return !x.optBoolean("hecho") && s > t ? Math.min(mejor, s) : mejor;
    }
    Calendar k = Calendar.getInstance();
    k.setTimeInMillis(t);
    if (dia(k).compareTo(fecha) < 0) k = cal(fecha, "12:00");
    for (int i = 0; i < 16; i++) {
      String f = dia(k);
      if (toca(x, f) && !hecho(x, f)) {
        long s = cal(f, hora).getTimeInMillis() - antes;
        if (s > t) return Math.min(mejor, s);
      }
      k.add(Calendar.DATE, 1);
    }
    return mejor;
  }
  static long proximoDiario(JSONObject d, long t) {
    JSONObject a = d.optJSONObject("aviso");
    if (a != null && !a.optBoolean("activo", true)) return Long.MAX_VALUE;
    String h = a == null ? "08:00" : a.optString("hora", "08:00");
    Calendar k = Calendar.getInstance();
    k.setTimeInMillis(t);
    Calendar s = cal(dia(k), h);
    if (s.getTimeInMillis() <= t) { k.add(Calendar.DATE, 1); s = cal(dia(k), h); }
    return s.getTimeInMillis();
  }

  /** Muestra todo lo que venció desde la última revisión. */
  static synchronized void procesar(Context c) {
    long ahora = ahora(), ult = prefs(c).getLong("ultimo", ahora);
    if (ult > ahora) ult = ahora;
    try {
      JSONObject d = json(c);
      JSONArray v = d.optJSONArray("items");
      for (int i = 0; v != null && i < v.length(); i++) {
        JSONObject x = v.getJSONObject(i);
        try { if (proximo(x, ult) <= ahora) avisar(c, x); } catch (RuntimeException e) { android.util.Log.e("pendientes", "item", e); }
      }
      if (proximoDiario(d, ult) <= ahora) diario(c, v);
    } catch (JSONException e) { android.util.Log.e("pendientes", "procesar", e); }
    prefs(c).edit().putLong("ultimo", ahora).commit();
  }

  static synchronized long programar(Context c) {
    long ahora = ahora(), m = Long.MAX_VALUE;
    try {
      JSONObject d = json(c);
      JSONArray v = d.optJSONArray("items");
      for (int i = 0; v != null && i < v.length(); i++)
        try { m = Math.min(m, proximo(v.getJSONObject(i), ahora)); } catch (RuntimeException e) { android.util.Log.e("pendientes", "item", e); }
      m = Math.min(m, proximoDiario(d, ahora));
    } catch (JSONException e) { android.util.Log.e("pendientes", "programar", e); }
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    PendingIntent pi = PendingIntent.getBroadcast(c, 0, new Intent(c, Aviso.class).setAction("sonar"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    am.cancel(pi);
    if (m == Long.MAX_VALUE) return m;
    if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, m, pi);
    else am.setAlarmClock(new AlarmManager.AlarmClockInfo(m, abrir(c)), pi);
    return m;
  }

  static PendingIntent abrir(Context c) {
    return PendingIntent.getActivity(c, 1, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }
  static void canal(Context c) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationChannel n = new NotificationChannel(CANAL, "Avisos de pendientes", NotificationManager.IMPORTANCE_HIGH);
    n.enableVibration(true);
    ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).createNotificationChannel(n);
  }
  @SuppressWarnings("deprecation")
  private static Notification.Builder nota(Context c, String titulo, String texto) {
    canal(c);
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c);
    if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
    return b.setSmallIcon(R.drawable.nota).setColor(0xffc4145a).setContentTitle(titulo).setContentText(texto)
        .setStyle(new Notification.BigTextStyle().bigText(texto)).setContentIntent(abrir(c)).setAutoCancel(true)
        .setCategory(Notification.CATEGORY_REMINDER).setShowWhen(true);
  }
  private static PendingIntent accion(Context c, String a, String id, String f) {
    Intent i = new Intent(c, Aviso.class).setAction(a).setData(Uri.parse("pend:" + Uri.encode(id) + "/" + f)).putExtra("id", id).putExtra("f", f);
    return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }
  @SuppressWarnings("deprecation")
  static void avisar(Context c, JSONObject x) {
    String id = x.optString("id"), n = x.optString("nota"), hora = x.optString("hora");
    String txt = (hora.isEmpty() ? "Pendiente por levantar" : "Para las " + hora12(hora)) + (n.isEmpty() ? "" : "\n" + n);
    Notification.Builder b = nota(c, x.optString("titulo"), txt);
    b.addAction(R.drawable.nota, "Ya está OK", accion(c, "ok", id, hoy()));
    b.addAction(R.drawable.nota, "En 10 minutos", accion(c, "luego", id, hoy()));
    ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(id, 1, b.build());
  }
  static String hora12(String h) {
    int a = Integer.parseInt(h.substring(0, 2));
    return (a % 12 == 0 ? 12 : a % 12) + h.substring(2) + (a < 12 ? " a. m." : " p. m.");
  }
  static void diario(Context c, JSONArray v) throws JSONException {
    String t = hoy();
    StringBuilder s = new StringBuilder();
    int n = 0;
    for (int i = 0; v != null && i < v.length(); i++) {
      JSONObject x = v.getJSONObject(i);
      String f = x.optString("fecha");
      boolean si = x.optString("repite").isEmpty() ? !x.optBoolean("hecho") && !f.isEmpty() && f.compareTo(t) <= 0 : toca(x, t) && !hecho(x, t);
      if (si) { if (n++ < 8) s.append(n > 1 ? "\n" : "").append("• ").append(x.optString("titulo")); }
    }
    if (n > 8) s.append("\ny ").append(n - 8).append(" más");
    String titulo = n == 0 ? "Hoy no tienes nada por levantar" : n == 1 ? "Tienes 1 pendiente por levantar" : "Tienes " + n + " pendientes por levantar";
    ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify("diario", 2, nota(c, titulo, n == 0 ? "Toca y dime qué tienes pendiente." : s.toString()).build());
  }

  /** Botones del aviso: OK o posponer. */
  static synchronized void boton(Context c, String a, String id, String f) {
    try {
      procesar(c);
      JSONObject d = json(c);
      JSONArray v = d.optJSONArray("items");
      for (int i = 0; v != null && i < v.length(); i++) {
        JSONObject x = v.getJSONObject(i);
        if (!x.optString("id").equals(id)) continue;
        if (a.equals("luego")) x.put("pospuesto", ahora() + 10 * MIN);
        else {
          SimpleDateFormat z = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
          z.setTimeZone(TimeZone.getTimeZone("UTC"));
          String ya = z.format(new Date(ahora()));
          x.put("pospuesto", 0);
          if (x.optString("repite").isEmpty()) x.put("hecho", true).put("hechoEl", ya);
          else { JSONObject h = x.optJSONObject("hechos"); if (h == null) h = new JSONObject(); x.put("hechos", h.put(f, ya)); }
        }
      }
      escribir(c, d.toString());
      programar(c);
    } catch (Exception e) { android.util.Log.e("pendientes", "boton", e); }
    ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(id, 1);
    MainActivity.recargar();
  }
}
