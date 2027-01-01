package pe.mispendientes.alarma;

import android.app.*;
import android.content.*;
import android.media.AudioManager;
import android.net.Uri;
import android.os.*;
import android.provider.*;
import android.view.*;
import android.widget.*;
import java.util.List;

public class Main extends Activity {
  static final String PAGINA = "https://jersoncarhuas-svg.github.io/mis-pendientes/";
  private static Main viva;
  private final Handler h = new Handler(Looper.getMainLooper());
  private boolean probando;

  static void refrescar() { final Main m = viva; if (m != null) m.runOnUiThread(new Runnable() { @Override public void run() { m.ver(); } }); }
  static void web(Activity a, String q) { try { a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(PAGINA + q))); } catch (ActivityNotFoundException e) { Toast.makeText(a, "No encontré un navegador. Instala Chrome.", Toast.LENGTH_LONG).show(); } }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    viva = this;
    setVolumeControlStream(AudioManager.STREAM_ALARM);
    Tono.canales(this);
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != 0) requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 2);
    if (b == null) conectar(getIntent());
    ver();
  }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); conectar(i); ver(); }
  @Override protected void onResume() { super.onResume(); ver(); traer(0); }
  @Override protected void onDestroy() { if (viva == this) viva = null; super.onDestroy(); }
  @Override public void onRequestPermissionsResult(int q, String[] p, int[] r) { ver(); }

  /** La página, ya con la sesión abierta, le pasa a esta app el permiso para leer solo su lista. */
  private void conectar(Intent i) {
    if (i == null || !Intent.ACTION_VIEW.equals(i.getAction())) return;
    final String r = i.getStringExtra("r"), u = i.getStringExtra("u");
    i.removeExtra("r");
    if (r == null || r.isEmpty() || u == null) return;
    String ant = Alarmas.prefs(this).getString("u", "");
    if (ant.isEmpty() || ant.equals(u)) { guardar(r, u); return; }
    new AlertDialog.Builder(this).setTitle("¿Cambiar de cuenta?").setMessage("Esta alarma ya está conectada con otra lista. ¿Quieres usar la nueva?").setNegativeButton("No", null)
        .setPositiveButton("Sí, cambiar", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int w) { guardar(r, u); } }).show();
  }
  private void guardar(String r, String u) {
    Alarmas.prefs(this).edit().putString("r", r).putString("u", u).putString("id", "").putString("j", "[]").putBoolean("caida", false).putLong("visto", 0).commit();
    traer(0); traer(4000); traer(12000);
    ver();
  }
  private void traer(long espera) {
    if (Alarmas.prefs(this).getString("r", "").isEmpty()) return;
    h.postDelayed(new Runnable() { @Override public void run() { new Thread() { @Override public void run() { Nube.traer(getApplicationContext()); Alarmas.programar(getApplicationContext()); refrescar(); } }.start(); } }, espera);
  }

  private boolean huawei() { return (Build.MANUFACTURER + Build.BRAND).toLowerCase().matches(".*(huawei|honor).*"); }
  private boolean bateria() { return ((PowerManager) getSystemService(POWER_SERVICE)).isIgnoringBatteryOptimizations(getPackageName()); }
  private boolean avisos() { return Build.VERSION.SDK_INT < 24 || ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).areNotificationsEnabled(); }
  private boolean abrir(Intent i) { try { startActivity(i); return true; } catch (RuntimeException e) { return false; } }
  private Intent ficha() { return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())); }

  void ver() {
    final SharedPreferences p = Alarmas.prefs(this);
    ScrollView viejo = findViewById(7);
    int y = viejo == null ? 0 : viejo.getScrollY();
    final boolean con = !p.getString("r", "").isEmpty() && !p.getBoolean("caida", false);
    List<Alarmas.Una> l = Alarmas.proximas(this);
    LinearLayout todo = Vista.columna(this), cab = Vista.columna(this), c = Vista.columna(this);
    int ancho = getResources().getDisplayMetrics().widthPixels, lado = Math.max(Vista.dp(this, 20), (ancho - Vista.dp(this, 620)) / 2);
    cab.setBackgroundColor(Vista.TINTA);
    cab.setPadding(lado, Vista.dp(this, 26), lado, Vista.dp(this, 26));
    cab.addView(Vista.texto(this, "Alarma de Mis pendientes", 16, Vista.HIELO, false));
    Vista.poner(cab, Vista.texto(this, !con ? "Falta conectar tu lista" : l.isEmpty() ? "No hay alarmas próximas" : l.get(0).t, 28, 0xffffffff, true), 4);
    if (con && !l.isEmpty()) Vista.poner(cab, Vista.texto(this, "Suena: " + Alarmas.cuando(l.get(0).s), 17, Vista.HIELO, false), 4);
    todo.addView(cab);
    c.setPadding(lado, Vista.dp(this, 6), lado, Vista.dp(this, 40));
    todo.addView(c);

    if (!con) {
      LinearLayout t = Vista.tarjeta(this, c, "Conecta tu lista");
      Vista.poner(t, Vista.texto(this, "Se abre tu página Mis pendientes en Chrome. Ahí toca Conectar este equipo.", 16, Vista.SUAVE, false), 4);
      Button b = Vista.boton(this, "Abrir mi página", Vista.ROSA, 0xffffffff);
      b.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { web(Main.this, "?alarma=1"); } });
      Vista.poner(t, b, 14);
    }

    LinearLayout s = Vista.tarjeta(this, c, "Sonido");
    final String[][] op = {{"calma", "Calma"}, {"campanas", "Campanas"}, {"alegre", "Alegre"}, {"mia", p.getString("nombre", "").isEmpty() ? "Elegir una canción" : p.getString("nombre", "")}};
    RadioGroup g = new RadioGroup(this);
    for (int i = 0; i < op.length; i++) {
      RadioButton r = new RadioButton(this);
      r.setId(100 + i); r.setText(op[i][1]); r.setTextSize(17); r.setTextColor(Vista.TEXTO); r.setMinHeight(Vista.dp(this, 48)); r.setChecked(p.getString("sonido", "calma").equals(op[i][0]));
      final String k = op[i][0];
      r.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
        if (!k.equals("mia")) { p.edit().putString("sonido", k).commit(); ver(); return; }
        try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*"), 3); } catch (ActivityNotFoundException e) { Toast.makeText(Main.this, "No pude abrir tus archivos.", Toast.LENGTH_LONG).show(); ver(); }
      } });
      g.addView(r, new RadioGroup.LayoutParams(-1, -2));
    }
    Vista.poner(s, g, 6);
    final AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
    boolean mudo = am.getStreamVolume(AudioManager.STREAM_ALARM) == 0;
    Vista.poner(s, Vista.texto(this, mudo ? "El volumen está en cero: súbelo para que suene" : "Volumen de la alarma", 15, mudo ? 0xffa80d49 : Vista.SUAVE, mudo), 8);
    SeekBar q = new SeekBar(this);
    q.setMax(am.getStreamMaxVolume(AudioManager.STREAM_ALARM)); q.setProgress(am.getStreamVolume(AudioManager.STREAM_ALARM)); q.setMinimumHeight(Vista.dp(this, 48)); q.setContentDescription("Volumen de la alarma");
    q.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
      @Override public void onProgressChanged(SeekBar b, int n, boolean u) { if (u) try { am.setStreamVolume(AudioManager.STREAM_ALARM, n, 0); } catch (SecurityException e) { } }
      @Override public void onStartTrackingTouch(SeekBar b) { }
      @Override public void onStopTrackingTouch(SeekBar b) { ver(); }
    });
    Vista.poner(s, q, 0);
    Button pr = Vista.boton(this, "Probar con la app cerrada", Vista.ROSA, 0xffffffff);
    pr.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
      long t = Alarmas.ahora() + 60000;
      java.util.Calendar k = java.util.Calendar.getInstance(); k.setTimeInMillis(t);
      Alarmas.luego(Main.this, "prueba", "Prueba: tu alarma funciona", String.format(java.util.Locale.US, "%02d:%02d", k.get(java.util.Calendar.HOUR_OF_DAY), k.get(java.util.Calendar.MINUTE)), t);
      new AlertDialog.Builder(Main.this).setTitle("Suena en 1 minuto").setMessage("Cierra esta app y apaga la pantalla. Debe sonar sola.").setPositiveButton("Entendido", null).show();
      ver();
    } });
    Vista.poner(s, pr, 12);

    LinearLayout a = Vista.tarjeta(this, c, "Para que no falle");
    boolean ok = avisos();
    paso(a, ok, "Notificaciones", ok ? "Permitidas" : "Toca para permitirlas", new View.OnClickListener() { @Override public void onClick(View v) { if (Build.VERSION.SDK_INT < 26 || !abrir(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()))) abrir(ficha()); } });
    ok = bateria();
    paso(a, ok, "Batería", ok ? "Sin restricciones" : "Toca y elige Permitir, para que no la cierre", new View.OnClickListener() { @Override public void onClick(View v) { if (!abrir(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))) && !abrir(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))) abrir(ficha()); } });
    if (huawei()) paso(a, p.getBoolean("inicio", false), "Inicio de aplicaciones (Huawei)", "Apaga «Gestionar automáticamente» para esta app y deja activados los 3 interruptores", new View.OnClickListener() { @Override public void onClick(View v) {
      p.edit().putBoolean("inicio", true).commit();
      String[] n = {"startupmgr.ui.StartupNormalAppListActivity", "appcontrol.activity.StartupAppControlActivity", "optimize.process.ProtectActivity"};
      for (String x : n) if (abrir(new Intent().setComponent(new ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager." + x)))) return;
      Toast.makeText(Main.this, "Abre Ajustes y busca «Inicio de aplicaciones».", Toast.LENGTH_LONG).show();
      abrir(new Intent(Settings.ACTION_SETTINGS));
    } });

    if (con) {
      LinearLayout t = Vista.tarjeta(this, c, "Próximas alarmas");
      if (l.isEmpty()) Vista.poner(t, Vista.texto(this, "Ponle hora a un pendiente y aparece aquí en unos minutos.", 16, Vista.SUAVE, false), 4);
      for (int i = 0; i < Math.min(6, l.size()); i++) { Vista.poner(t, Vista.texto(this, l.get(i).t, 17, Vista.TEXTO, true), i == 0 ? 10 : 14); t.addView(Vista.texto(this, Alarmas.cuando(l.get(i).s), 15, Vista.SUAVE, false)); }
      long vi = p.getLong("visto", 0);
      Vista.poner(t, Vista.texto(this, vi == 0 ? "Trayendo tu lista…" : "Lista actualizada: " + Alarmas.cuando(vi).toLowerCase(), 14, Vista.SUAVE, false), 16);
      Button b = Vista.boton(this, "Abrir mis pendientes", Vista.GRIS, Vista.TEXTO), x = Vista.boton(this, "Desconectar", 0xffffffff, 0xffa80d49);
      b.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { web(Main.this, ""); } });
      x.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { p.edit().remove("r").remove("u").remove("id").remove("idv").remove("j").remove("visto").remove("caida").commit(); Alarmas.programar(Main.this); ver(); } });
      Vista.poner(t, b, 12); Vista.poner(t, x, 4);
    }
    ScrollView z = new ScrollView(this);
    z.setId(7); z.setBackgroundColor(Vista.FONDO); z.addView(todo);
    setContentView(z);
    final int yy = y; final ScrollView zz = z;
    z.post(new Runnable() { @Override public void run() { zz.scrollTo(0, yy); } });
  }
  private void paso(LinearLayout en, boolean ok, String t, String d, View.OnClickListener f) {
    LinearLayout r = Vista.columna(this);
    r.setBackground(Vista.caja(this, ok ? 0xffe3f3ec : 0xffffe6ef, 14));
    int m = Vista.dp(this, 14);
    r.setPadding(m, m, m, m);
    r.addView(Vista.texto(this, (ok ? "✓ " : "") + t, 17, ok ? 0xff12704b : 0xffa80d49, true));
    r.addView(Vista.texto(this, d, 15, Vista.SUAVE, false));
    r.setOnClickListener(f); r.setFocusable(true);
    Vista.poner(en, r, 10);
  }
  @Override protected void onActivityResult(int q, int r, Intent i) {
    if (q != 3) return;
    if (r == RESULT_OK && i != null && i.getData() != null) {
      Uri u = i.getData();
      String n = "Mi canción";
      try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (SecurityException e) { android.util.Log.w("alarma", "permiso", e); }
      try { android.database.Cursor c = getContentResolver().query(u, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null); if (c != null) { if (c.moveToFirst() && c.getString(0) != null) n = c.getString(0).replaceAll("\\.[^.]+$", ""); c.close(); } } catch (RuntimeException e) { }
      Alarmas.prefs(this).edit().putString("sonido", "mia").putString("cancion", u.toString()).putString("nombre", n).commit();
    }
    ver();
  }
}
