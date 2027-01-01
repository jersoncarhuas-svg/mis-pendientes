package pe.mispendientes.alarma;

import android.app.Activity;
import android.content.Intent;
import android.os.*;
import android.view.*;
import android.widget.*;
import org.json.JSONArray;

/** Lo que se ve cuando suena, también con la pantalla bloqueada. */
public class Pantalla extends Activity {
  private static Pantalla viva;
  static void cerrar() { final Pantalla p = viva; if (p != null) p.runOnUiThread(new Runnable() { @Override public void run() { p.finish(); } }); }
  @SuppressWarnings("deprecation")
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    viva = this;
    if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    ver();
  }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); ver(); }
  @Override protected void onDestroy() { if (viva == this) viva = null; super.onDestroy(); }
  private void ver() {
    JSONArray v = Tono.sonando(this);
    if (v.length() == 0) { finish(); return; }
    LinearLayout l = Vista.columna(this);
    l.setGravity(Gravity.CENTER);
    int m = Vista.dp(this, 24);
    l.setPadding(m, m, m, m);
    TextView h = Vista.texto(this, Alarmas.hora(v.optJSONObject(0).optString("h")), 24, Vista.HIELO, false), t = Vista.texto(this, Tono.titulo(v), 34, 0xffffffff, true);
    h.setGravity(Gravity.CENTER); t.setGravity(Gravity.CENTER);
    l.addView(h); Vista.poner(l, t, 8);
    Button a = Vista.boton(this, "Detener", Vista.ROSA, 0xffffffff), d = Vista.boton(this, "En 10 minutos", 0xff0e3a4d, 0xffffffff), o = Vista.boton(this, "Abrir mis pendientes", Vista.TINTA, Vista.HIELO);
    a.setTextSize(22); a.setMinHeight(Vista.dp(this, 76));
    LinearLayout bs = Vista.columna(this);
    Vista.poner(bs, a, 36); Vista.poner(bs, d, 12); Vista.poner(bs, o, 8);
    l.addView(bs, new LinearLayout.LayoutParams(Math.min(getResources().getDisplayMetrics().widthPixels - 2 * m, Vista.dp(this, 420)), -2));
    a.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View x) { Tono.cerrar(Pantalla.this, false); } });
    d.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View x) { Tono.cerrar(Pantalla.this, true); } });
    o.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View x) { Tono.cerrar(Pantalla.this, false); Main.web(Pantalla.this, ""); } });
    ScrollView s = new ScrollView(this);
    s.setFillViewport(true); s.setBackgroundColor(Vista.TINTA); s.addView(l);
    setContentView(s);
  }
}
