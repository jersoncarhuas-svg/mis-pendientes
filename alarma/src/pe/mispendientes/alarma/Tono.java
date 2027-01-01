package pe.mispendientes.alarma;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.media.*;
import android.net.Uri;
import android.os.*;
import java.util.List;
import org.json.*;

/** Toca el sonido por el volumen de alarma, aunque la app esté cerrada, hasta un minuto. */
public class Tono extends Service {
  static final String CANAL = "alarma", RESPALDO = "respaldo2";
  private MediaPlayer m;
  private PowerManager.WakeLock luz;
  private final Handler h = new Handler(Looper.getMainLooper());
  private final Runnable fin = new Runnable() { @Override public void run() { perdida(); parar(); } };

  static int pista(String s) { return s.equals("campanas") ? R.raw.campanas : s.equals("alegre") ? R.raw.alegre : R.raw.calma; }
  private static NotificationManager nm(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }
  static AudioAttributes voz() { return new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(); }
  static void canales(Context c) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationChannel n = new NotificationChannel(CANAL, "Alarma de pendientes", NotificationManager.IMPORTANCE_HIGH);
    n.setSound(null, null);
    n.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
    nm(c).createNotificationChannel(n);
    NotificationChannel r = new NotificationChannel(RESPALDO, "Alarma de respaldo", NotificationManager.IMPORTANCE_HIGH);
    r.setSound(Uri.parse("android.resource://" + c.getPackageName() + "/" + R.raw.calma), voz());
    r.enableVibration(true);
    nm(c).createNotificationChannel(r);
  }

  /** Lo que está sonando: se guarda para la pantalla, los botones y el "en 10 minutos". */
  static JSONArray sonando(Context c) { try { return new JSONArray(Alarmas.prefs(c).getString("sonando", "[]")); } catch (JSONException e) { return new JSONArray(); } }
  static String titulo(JSONArray v) { StringBuilder s = new StringBuilder(); for (int i = 0; i < v.length(); i++) s.append(i > 0 ? "\n" : "").append(v.optJSONObject(i).optString("t")); return s.toString(); }
  static void tocar(Context c, List<Alarmas.Una> l) {
    if (l.isEmpty()) return;
    try {
      JSONArray v = sonando(c);
      for (Alarmas.Una u : l) v.put(new JSONObject().put("k", u.k).put("t", u.t).put("h", u.h));
      Alarmas.prefs(c).edit().putString("sonando", v.toString()).commit();
    } catch (JSONException e) { android.util.Log.e("alarma", "sonando", e); }
    Intent i = new Intent(c, Tono.class);
    try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); }
    catch (RuntimeException e) { // si el sistema no deja abrir el servicio, suena la notificación
      android.util.Log.e("alarma", "servicio", e);
      Notification n = nota(c, RESPALDO).build();
      n.flags |= Notification.FLAG_INSISTENT;
      nm(c).notify(2, n);
    }
  }
  static void cerrar(Context c, boolean luego) {
    JSONArray v = sonando(c);
    Alarmas.prefs(c).edit().putString("sonando", "[]").commit();
    if (luego) for (int i = 0; i < v.length(); i++) { JSONObject x = v.optJSONObject(i); Alarmas.luego(c, x.optString("k"), x.optString("t"), x.optString("h"), Alarmas.ahora() + 10 * Alarmas.MIN); }
    nm(c).cancel(2);
    c.stopService(new Intent(c, Tono.class));
    Pantalla.cerrar();
  }

  private static PendingIntent boton(Context c, String a) { return PendingIntent.getBroadcast(c, 0, new Intent(c, Sonar.class).setAction(a), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }
  @SuppressWarnings("deprecation")
  static Notification.Builder nota(Context c, String canal) {
    canales(c);
    JSONArray v = sonando(c);
    String t = titulo(v), h = v.length() > 0 ? Alarmas.hora(v.optJSONObject(0).optString("h")) : "";
    PendingIntent p = PendingIntent.getActivity(c, 2, new Intent(c, Pantalla.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, canal) : new Notification.Builder(c).setPriority(Notification.PRIORITY_MAX);
    if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
    return b.setSmallIcon(R.drawable.nota).setColor(0xffd3165f).setContentTitle(t.isEmpty() ? "Tienes un pendiente" : t.replace("\n", ", ")).setContentText(h.isEmpty() ? "Ahora" : h)
        .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC).setContentIntent(p).setFullScreenIntent(p, true).setDeleteIntent(boton(c, "parar"))
        .addAction(R.drawable.nota, "Detener", boton(c, "parar")).addAction(R.drawable.nota, "En 10 minutos", boton(c, "luego"));
  }

  @Override public IBinder onBind(Intent i) { return null; }
  @Override public int onStartCommand(Intent i, int f, int id) {
    Notification n = nota(this, CANAL).setOngoing(true).build();
    if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(1, n);
    if (sonando(this).length() == 0) { parar(); return START_NOT_STICKY; }
    if (luz == null) { luz = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pendientes:alarma"); luz.acquire(70000); }
    if (m == null) {
      SharedPreferences p = Alarmas.prefs(this);
      String s = p.getString("sonido", "calma");
      m = s.equals("mia") ? abrir(Uri.parse(p.getString("cancion", ""))) : null;
      if (m == null) m = abrir(Uri.parse("android.resource://" + getPackageName() + "/" + pista(s)));
      if (m != null) m.start();
      vibra(true);
    }
    h.removeCallbacks(fin);
    h.postDelayed(fin, 60000);
    return START_NOT_STICKY;
  }
  private MediaPlayer abrir(Uri u) {
    MediaPlayer x = new MediaPlayer();
    try { x.setAudioAttributes(voz()); x.setDataSource(this, u); x.setLooping(true); x.prepare(); return x; }
    catch (Exception e) { android.util.Log.e("alarma", "sonido", e); x.release(); return null; }
  }
  @SuppressWarnings("deprecation")
  private void vibra(boolean si) {
    Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
    if (v == null || !v.hasVibrator()) return;
    if (si) v.vibrate(new long[] {0, 500, 900}, 0, voz()); else v.cancel();
  }
  /** Nadie la cerró en un minuto: deja el aviso escrito, sin sonido. */
  @SuppressWarnings("deprecation")
  private void perdida() {
    JSONArray v = sonando(this);
    if (v.length() == 0) return;
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CANAL) : new Notification.Builder(this);
    nm(this).notify(3, b.setSmallIcon(R.drawable.nota).setColor(0xffd3165f).setContentTitle(titulo(v).replace("\n", ", ")).setContentText("Sonó a las " + Alarmas.hora(v.optJSONObject(0).optString("h")) + " y no lo cerraste").setContentIntent(Alarmas.abrir(this)).setAutoCancel(true).build());
    Alarmas.prefs(this).edit().putString("sonando", "[]").commit();
    Pantalla.cerrar();
  }
  private void parar() { stopForeground(true); stopSelf(); }
  @Override public void onDestroy() {
    h.removeCallbacks(fin);
    if (m != null) { try { m.stop(); } catch (IllegalStateException e) { } m.release(); m = null; }
    vibra(false);
    if (luz != null && luz.isHeld()) luz.release();
    super.onDestroy();
  }
}
