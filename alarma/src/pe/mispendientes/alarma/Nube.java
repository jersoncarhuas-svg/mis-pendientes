package pe.mispendientes.alarma;

import android.content.*;
import java.io.*;
import java.net.*;
import org.json.*;

/** Trae de la lista privada del usuario las horas que deben sonar. No usa servicios de Google del teléfono. */
final class Nube {
  // Son los mismos datos públicos que usa la página.
  static final String CLAVE = "AIzaSyD00yh5pKkSah8YAjYh8p6uGGyIDwde10g", PROYECTO = "mis-pendientes-9c6b3";
  static String SESION = "https://securetoken.googleapis.com", DATOS = "https://firestore.googleapis.com";
  private Nube() {}

  private static String[] pedir(String u, String cuerpo, String permiso) throws IOException {
    HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection();
    h.setConnectTimeout(4000);
    h.setReadTimeout(5000);
    try {
      if (permiso != null) h.setRequestProperty("Authorization", "Bearer " + permiso);
      if (cuerpo != null) {
        h.setDoOutput(true);
        h.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
        OutputStream o = h.getOutputStream();
        o.write(cuerpo.getBytes("UTF-8"));
        o.close();
      }
      int c = h.getResponseCode();
      InputStream i = c < 400 ? h.getInputStream() : h.getErrorStream();
      ByteArrayOutputStream b = new ByteArrayOutputStream();
      if (i != null) { byte[] t = new byte[8192]; for (int n; (n = i.read(t)) > 0; ) b.write(t, 0, n); i.close(); }
      return new String[] {String.valueOf(c), b.toString("UTF-8")};
    } finally { h.disconnect(); }
  }

  /** "" si salió bien, "sesion" si hay que conectar otra vez, "red" si no hubo conexión. */
  static synchronized String traer(Context c) {
    SharedPreferences p = Alarmas.prefs(c);
    String r = p.getString("r", "");
    if (r.isEmpty()) return "sesion";
    try {
      String id = p.getString("id", "");
      for (int v = 0; v < 2; v++) {
        if (id.isEmpty() || p.getLong("idv", 0) < System.currentTimeMillis()) {
          String[] s = pedir(SESION + "/v1/token?key=" + CLAVE, "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(r, "UTF-8"), null);
          if (s[0].startsWith("5") || s[0].equals("429")) return "red";
          if (!s[0].equals("200")) { p.edit().putBoolean("caida", true).commit(); return "sesion"; }
          JSONObject j = new JSONObject(s[1]);
          id = j.getString("id_token");
          r = j.optString("refresh_token", r);
          if (!r.isEmpty() && p.getString("r", "").isEmpty()) return "sesion"; // se desconectó mientras tanto
          p.edit().putString("id", id).putString("r", r).putString("u", j.getString("user_id")).putLong("idv", System.currentTimeMillis() + 3000000L).commit();
        }
        String[] d = pedir(DATOS + "/v1/projects/" + PROYECTO + "/databases/(default)/documents/usuarios/" + Uri(p.getString("u", "")) + "/ajustes/alarmas", null, id);
        if (d[0].equals("401")) { id = ""; continue; }
        if (!d[0].equals("200") && !d[0].equals("404")) return "red";
        String l = "[]";
        if (d[0].equals("200")) { JSONObject f = new JSONObject(d[1]).optJSONObject("fields"), x = f == null ? null : f.optJSONObject("j"); if (x != null) l = x.optString("stringValue", "[]"); }
        new JSONArray(l);
        if (p.getString("r", "").isEmpty()) return "sesion";
        p.edit().putString("j", l).putLong("visto", System.currentTimeMillis()).putBoolean("caida", false).commit();
        return "";
      }
      return "sesion";
    } catch (IOException e) { return "red"; }
    catch (JSONException e) { android.util.Log.e("alarma", "datos", e); return "red"; }
  }
  private static String Uri(String s) { return android.net.Uri.encode(s); }
}
