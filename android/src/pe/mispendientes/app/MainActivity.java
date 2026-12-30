package pe.mispendientes.app;

import android.app.*;
import android.content.*;
import android.os.*;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.webkit.*;
import java.util.ArrayList;
import org.json.JSONObject;

public class MainActivity extends Activity {
  private static MainActivity viva;
  private WebView w;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    viva = this;
    Datos.canal(this);
    Datos.procesar(this);
    Datos.programar(this);
    w = new WebView(this);
    w.setBackgroundColor(0xffdff1f7);
    w.getSettings().setJavaScriptEnabled(true);
    w.getSettings().setTextZoom(100);
    w.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
    });
    w.setWebChromeClient(new WebChromeClient());
    w.addJavascriptInterface(new Puente(), "App");
    setContentView(w);
    w.loadUrl("file:///android_asset/index.html");
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != 0)
      requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 2);
  }
  @Override protected void onResume() { super.onResume(); recargar(); }
  @Override protected void onDestroy() { if (viva == this) viva = null; w.destroy(); super.onDestroy(); }
  @Override public void onRequestPermissionsResult(int q, String[] p, int[] r) { recargar(); }

  static void recargar() { final MainActivity a = viva; if (a != null) a.js("window.recargar&&recargar()"); }
  private void js(final String s) { runOnUiThread(new Runnable() { @Override public void run() { if (w != null && !isDestroyed()) w.evaluateJavascript(s, null); } }); }

  @SuppressWarnings("deprecation")
  @Override public void onBackPressed() {
    w.evaluateJavascript("window.atras?atras():false", new ValueCallback<String>() {
      @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
    });
  }
  @Override protected void onActivityResult(int q, int r, Intent i) {
    if (q != 1) return;
    ArrayList<String> t = r == RESULT_OK && i != null ? i.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
    js("oido(" + JSONObject.quote(t == null || t.isEmpty() ? "" : t.get(0)) + ")");
  }

  private class Puente {
    @JavascriptInterface public String leer() { return Datos.leer(MainActivity.this); }
    @JavascriptInterface public boolean guardar(String s) { return Datos.guardar(MainActivity.this, s); }
    @JavascriptInterface public void escuchar() {
      runOnUiThread(new Runnable() { @Override public void run() {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-PE")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Dime tu pendiente, con día y hora");
        try { startActivityForResult(i, 1); } catch (ActivityNotFoundException e) { js("sinVoz()"); }
      } });
    }
    @JavascriptInterface public boolean permitido() {
      NotificationManager n = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
      if (Build.VERSION.SDK_INT >= 24 && !n.areNotificationsEnabled()) return false;
      if (Build.VERSION.SDK_INT >= 26) { NotificationChannel c = n.getNotificationChannel(Datos.CANAL); return c == null || c.getImportance() != NotificationManager.IMPORTANCE_NONE; }
      return true;
    }
    @JavascriptInterface public void ajustes() {
      Intent i = Build.VERSION.SDK_INT >= 26 ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
          : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + getPackageName()));
      startActivity(i);
    }
  }
}
