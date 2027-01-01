package pe.mispendientes.alarma;

import android.app.*;
import android.content.*;
import android.os.Build;
import java.util.*;
import org.json.*;

/** Decide qué suena y cuándo. La lista queda guardada, así que suena aunque no haya internet. */
final class Alarmas {
  static final long MIN = 60000L, TARDE = 10 * MIN;
  static long desfase = 0; // solo lo cambian las pruebas
  private Alarmas() {}
  static long ahora() { return System.currentTimeMillis() + desfase; }
  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("alarma", 0); }

  static final class Una { String k, t, h; long s; String clave() { return k + "@" + s; } }
  private static void leer(String j, List<Una> o) {
    try {
      JSONArray v = new JSONArray(j);
      for (int i = 0; i < v.length(); i++) { JSONObject x = v.getJSONObject(i); Una u = new Una(); u.k = x.getString("k"); u.t = x.optString("t"); u.h = x.optString("h"); u.s = x.getLong("s"); o.add(u); }
    } catch (JSONException e) { android.util.Log.e("alarma", "lista", e); }
  }
  /** Lo de la lista más lo pospuesto en este equipo, en orden. */
  static List<Una> todas(Context c) {
    List<Una> o = new ArrayList<Una>();
    if (prefs(c).getBoolean("on", true)) leer(prefs(c).getString("j", "[]"), o);
    leer(prefs(c).getString("luego", "[]"), o);
    Collections.sort(o, new Comparator<Una>() { @Override public int compare(Una a, Una b) { return Long.compare(a.s, b.s); } });
    return o;
  }
  static List<Una> proximas(Context c) {
    List<Una> o = new ArrayList<Una>();
    for (Una u : todas(c)) if (u.s > ahora()) o.add(u);
    return o;
  }
  private static Set<String> sonaron(Context c) { return new HashSet<String>(prefs(c).getStringSet("sono", new HashSet<String>())); }
  /** Lo que ya toca y todavía no sonó. Lo marca para que no se repita. */
  static synchronized List<Una> vencidas(Context c) {
    long n = ahora();
    Set<String> s = sonaron(c), queda = new HashSet<String>();
    for (String k : s) { long t = Long.parseLong(k.substring(k.lastIndexOf('@') + 1)); if (n - t < 24 * 60 * MIN) queda.add(k); }
    List<Una> o = new ArrayList<Una>();
    for (Una u : todas(c)) if (u.s <= n && n - u.s < TARDE && queda.add(u.clave())) o.add(u);
    prefs(c).edit().putStringSet("sono", queda).commit();
    return o;
  }
  static synchronized void luego(Context c, String k, String t, String h, long s) {
    try {
      JSONArray v = new JSONArray(prefs(c).getString("luego", "[]")), o = new JSONArray();
      for (int i = 0; i < v.length(); i++) if (v.getJSONObject(i).getLong("s") > ahora() - TARDE) o.put(v.getJSONObject(i));
      o.put(new JSONObject().put("k", k).put("t", t).put("h", h).put("s", s));
      prefs(c).edit().putString("luego", o.toString()).commit();
    } catch (JSONException e) { android.util.Log.e("alarma", "luego", e); }
    programar(c);
  }

  private static PendingIntent pi(Context c, String a) { return PendingIntent.getBroadcast(c, 0, new Intent(c, Sonar.class).setAction(a), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }
  static PendingIntent abrir(Context c) { return PendingIntent.getActivity(c, 1, new Intent(c, Main.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }
  static void programar(Context c) {
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    boolean exacta = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
    PendingIntent s = pi(c, "sonar"), r = pi(c, "revisar");
    am.cancel(s);
    List<Una> p = proximas(c);
    if (!p.isEmpty()) {
      if (exacta) am.setAlarmClock(new AlarmManager.AlarmClockInfo(p.get(0).s - desfase, abrir(c)), s);
      else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, p.get(0).s - desfase, s);
    }
    am.cancel(r);
    if (prefs(c).getString("r", "").isEmpty()) return;
    // Mira si hay cambios cada 5 minutos; de noche, cada 30.
    int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
    long t = System.currentTimeMillis() + (h >= 23 || h < 6 ? 30 : 5) * MIN;
    if (exacta) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, r);
    else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, r);
  }

  static String hora(String h) {
    if (!h.matches("\\d\\d:\\d\\d")) return h;
    int a = Integer.parseInt(h.substring(0, 2));
    return (a % 12 == 0 ? 12 : a % 12) + h.substring(2) + (a < 12 ? " a. m." : " p. m.");
  }
  static String cuando(long s) {
    Calendar k = Calendar.getInstance(), y = Calendar.getInstance();
    y.setTimeInMillis(ahora());
    k.setTimeInMillis(s);
    String h = hora(String.format(Locale.US, "%02d:%02d", k.get(Calendar.HOUR_OF_DAY), k.get(Calendar.MINUTE)));
    if (k.get(Calendar.DAY_OF_YEAR) == y.get(Calendar.DAY_OF_YEAR)) return "Hoy, " + h;
    y.add(Calendar.DATE, 1);
    if (k.get(Calendar.DAY_OF_YEAR) == y.get(Calendar.DAY_OF_YEAR)) return "Mañana, " + h;
    String d = new java.text.SimpleDateFormat("EEEE d", new Locale("es", "PE")).format(k.getTime());
    return Character.toUpperCase(d.charAt(0)) + d.substring(1) + ", " + h;
  }
}
