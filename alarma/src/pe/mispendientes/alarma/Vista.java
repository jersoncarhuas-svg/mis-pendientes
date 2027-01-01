package pe.mispendientes.alarma;

import android.app.Activity;
import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.*;
import android.content.res.ColorStateList;
import android.view.*;
import android.widget.*;

/** Piezas de pantalla con los colores de la app. */
final class Vista {
  static final int TINTA = 0xff07202d, TEXTO = 0xff0a2230, SUAVE = 0xff526b78, FONDO = 0xffeef5f8, ROSA = 0xffd3165f, HIELO = 0xffa9cbd8, GRIS = 0xffe6eff3;
  private Vista() {}
  static int dp(Context c, float n) { return Math.round(n * c.getResources().getDisplayMetrics().density); }
  static GradientDrawable caja(Context c, int color, float r) { GradientDrawable g = new GradientDrawable(); g.setColor(color); g.setCornerRadius(dp(c, r)); return g; }
  static TextView texto(Context c, String s, float sp, int color, boolean negrita) {
    TextView t = new TextView(c);
    t.setText(s); t.setTextSize(sp); t.setTextColor(color); t.setLineSpacing(0, 1.08f);
    if (negrita) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
    return t;
  }
  static Button boton(Context c, String s, int fondo, int color) {
    Button b = new Button(c);
    b.setText(s); b.setAllCaps(false); b.setTextSize(17); b.setTextColor(color); b.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
    b.setStateListAnimator(null); b.setMinHeight(dp(c, 54)); b.setPadding(dp(c, 16), dp(c, 8), dp(c, 16), dp(c, 8));
    b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33000000), caja(c, fondo, 18), null));
    return b;
  }
  static LinearLayout columna(Context c) { LinearLayout l = new LinearLayout(c); l.setOrientation(LinearLayout.VERTICAL); return l; }
  static LinearLayout tarjeta(Context c, LinearLayout en, String titulo) {
    LinearLayout l = columna(c);
    l.setBackground(caja(c, 0xffffffff, 20));
    l.setPadding(dp(c, 18), dp(c, 18), dp(c, 18), dp(c, 18));
    poner(en, l, 12);
    if (titulo != null) l.addView(texto(c, titulo, 18, TEXTO, true));
    return l;
  }
  static void poner(LinearLayout en, View v, float arriba) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = dp(en.getContext(), arriba); en.addView(v, p); }
}
