package com.axisinvaders.nfcbridge;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.net.Uri;
import android.nfc.NfcAdapter;
import android.nfc.cardemulation.CardEmulation;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.util.Log;
import android.util.TypedValue;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/**
 * One screen, built in code: shows the URL being emulated, lets the user paste
 * another one, and receives axisnfc://share?url=... from Chrome. Both paths
 * go through UrlRules; a refused URL never replaces the current one.
 */
public class MainActivity extends Activity {

    private static final String TAG = NdefHceService.TAG;
    private static final int COLOR_ERROR = 0xFFD32F2F;

    private NfcAdapter nfc;
    private TextView urlView;
    private TextView noticeView;
    private ColorStateList noticeDefaultColors;
    private TextView statusView;
    private EditText input;
    private String preferredServiceNote = "";
    private String discoveryNote = "";
    private boolean nfcReceiverRegistered;

    /**
     * Turning NFC on from Quick Settings does not pause this activity, so
     * onResume alone would miss it: listen for the adapter state instead.
     */
    private final BroadcastReceiver nfcStateReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            int state = intent.getIntExtra(NfcAdapter.EXTRA_ADAPTER_STATE, NfcAdapter.STATE_OFF);
            Log.d(TAG, "NFC adapter state: " + state);
            if (state == NfcAdapter.STATE_ON) {
                setUpNfc(); // setUpNfc skipped the reader pause while NFC was off: ask now
            } else if (state == NfcAdapter.STATE_OFF && Build.VERSION.SDK_INT >= 35) {
                discoveryNote = "NFC desligado (pauso quando o NFC ligar)";
            }
            refreshUi();
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        nfc = NfcAdapter.getDefaultAdapter(this);
        setContentView(buildUi());
        // A recreated activity (rotation, process restart) must not re-apply an old link.
        if (savedInstanceState == null) {
            handleIntent(getIntent());
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        registerNfcStateReceiver();
        setUpNfc();
        refreshUi();
    }

    @Override
    protected void onPause() {
        unregisterNfcStateReceiver();
        if (nfc != null) {
            if (Build.VERSION.SDK_INT >= 35) {
                try {
                    nfc.resetDiscoveryTechnology(this);
                } catch (Exception e) {
                    Log.w(TAG, "resetDiscoveryTechnology failed", e);
                }
            }
            try {
                CardEmulation.getInstance(nfc).unsetPreferredService(this);
            } catch (Exception e) {
                Log.w(TAG, "unsetPreferredService failed", e);
            }
        }
        super.onPause();
    }

    /**
     * Preferred HCE service + (Android 15+) reader pause. Runs in onResume and
     * again when NFC is switched on while this screen is open.
     */
    private void setUpNfc() {
        preferredServiceNote = "";
        discoveryNote = "";
        if (nfc == null) {
            return;
        }
        try {
            boolean ok = CardEmulation.getInstance(nfc)
                    .setPreferredService(this, new ComponentName(this, NdefHceService.class));
            preferredServiceNote = ok ? "sim" : "não (o sistema recusou)";
        } catch (Exception e) {
            preferredServiceNote = "não (" + e.getClass().getSimpleName() + ")";
            Log.w(TAG, "setPreferredService failed", e);
        }

        if (Build.VERSION.SDK_INT >= 35) {
            // Android 15+ (API 35) only: stop this phone from polling as a
            // reader while this screen is open, so it only acts as a tag for
            // the iPhone. Listening (card emulation) keeps the default setup.
            if (!nfc.isEnabled()) {
                discoveryNote = "NFC desligado (pauso quando o NFC ligar)";
            } else {
                try {
                    nfc.setDiscoveryTechnology(this,
                            NfcAdapter.FLAG_READER_DISABLE, NfcAdapter.FLAG_LISTEN_KEEP);
                    discoveryNote = "pausado enquanto esta tela está aberta";
                } catch (Exception e) {
                    discoveryNote = "não consegui pausar (" + e.getClass().getSimpleName() + ")";
                    Log.w(TAG, "setDiscoveryTechnology failed", e);
                }
            }
        } else {
            discoveryNote = "continua ativo (pausar exige Android 15+)";
        }
        Log.d(TAG, "NFC set up: preferred=" + preferredServiceNote + ", reader=" + discoveryNote);
    }

    private void registerNfcStateReceiver() {
        if (nfc == null || nfcReceiverRegistered) {
            return;
        }
        IntentFilter filter = new IntentFilter(NfcAdapter.ACTION_ADAPTER_STATE_CHANGED);
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                // EXPORTED on purpose: this broadcast is sent by the NFC process
                // (uid "nfc"), not by system_server, and AOSP skips NOT_EXPORTED
                // receivers for senders other than root/system or this app. The
                // action is a protected broadcast, so other apps cannot send it.
                registerReceiver(nfcStateReceiver, filter, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(nfcStateReceiver, filter);
            }
            nfcReceiverRegistered = true;
        } catch (RuntimeException e) {
            Log.w(TAG, "cannot listen for NFC on/off", e);
        }
    }

    private void unregisterNfcStateReceiver() {
        if (!nfcReceiverRegistered) {
            return;
        }
        nfcReceiverRegistered = false;
        try {
            unregisterReceiver(nfcStateReceiver);
        } catch (RuntimeException e) {
            Log.w(TAG, "unregisterReceiver failed", e);
        }
    }

    /** Accepts axisnfc://share?url=<url-encoded room URL>, if UrlRules allows it. */
    private void handleIntent(Intent intent) {
        if (intent == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
            return; // reopened from "recents": the old link must not overwrite a newer URL
        }
        Uri data = intent.getData();
        if (data == null || !data.isHierarchical() || !"axisnfc".equals(data.getScheme())) {
            return;
        }
        String url = data.getQueryParameter("url");
        Log.d(TAG, "link received: " + data + " -> url=" + url);
        if (url == null) {
            showRejected("Link recusado: falta o parâmetro url. A URL atual continua valendo.");
            return;
        }
        UrlRules.Result rules = UrlRules.check(url);
        if (!rules.ok()) {
            Log.w(TAG, "link refused: " + rules.error);
            showRejected("Link recusado: " + rules.error + " A URL atual continua valendo.");
            return;
        }
        NdefHceService.saveUrl(this, rules.url);
        showNotice("URL da sala recebida pelo link.");
        toast("URL da sala recebida"); // onResume runs next and refreshes the screen
    }

    private void onUseUrlClicked() {
        UrlRules.Result rules = UrlRules.check(input.getText().toString());
        if (!rules.ok()) {
            showRejected("URL recusada: " + rules.error);
            return;
        }
        NdefHceService.saveUrl(this, rules.url);
        input.setText("");
        showNotice("URL salva.");
        refreshUi();
        toast("URL salva");
    }

    private void showNotice(String message) {
        noticeView.setTextColor(noticeDefaultColors);
        noticeView.setText(message);
        noticeView.setVisibility(View.VISIBLE);
    }

    private void showRejected(String message) {
        noticeView.setTextColor(COLOR_ERROR);
        noticeView.setText(message);
        noticeView.setVisibility(View.VISIBLE);
        toast("URL recusada: veja o motivo na tela");
    }

    private void refreshUi() {
        urlView.setText(NdefHceService.loadUrl(this));
        statusView.setText(statusText());
    }

    private String statusText() {
        StringBuilder sb = new StringBuilder();
        if (nfc == null) {
            sb.append("ERRO: este celular não tem NFC.");
        } else if (!getPackageManager().hasSystemFeature(PackageManager.FEATURE_NFC_HOST_CARD_EMULATION)) {
            sb.append("ERRO: este celular não suporta HCE (emulação de cartão NFC).");
        } else if (!nfc.isEnabled()) {
            sb.append("NFC DESLIGADO: ligue o NFC (botão abaixo ou atalhos rápidos).");
        } else {
            sb.append("Pronto: NFC ligado e HCE disponível.");
        }
        if (nfc != null) {
            sb.append("\nServiço preferido: ").append(preferredServiceNote);
            sb.append("\nLeitor NFC deste celular: ").append(discoveryNote);
        }
        sb.append("\nAparelho: ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL)
                .append(", Android ").append(Build.VERSION.RELEASE)
                .append(" (API ").append(Build.VERSION.SDK_INT).append(')');
        return sb.toString();
    }

    private View buildUi() {
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(20);
        column.setPadding(pad, pad, pad, pad);

        addView(column, text("URL que o iPhone vai abrir:", 14), 0);

        urlView = text("", 22);
        urlView.setTypeface(Typeface.DEFAULT_BOLD);
        urlView.setTextIsSelectable(true);
        addView(column, urlView, 4);

        noticeView = text("", 15);
        noticeDefaultColors = noticeView.getTextColors();
        noticeView.setVisibility(View.GONE);
        addView(column, noticeView, 8);

        addView(column, text("Aproxime o iPhone das costas deste celular (tela ligada)", 18), 24);

        statusView = text("", 15);
        addView(column, statusView, 16);

        input = new EditText(this);
        input.setHint("Cole aqui a URL da sala (...?room=XXXXXX)");
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        addView(column, input, 32);

        Button useButton = new Button(this);
        useButton.setText("Usar esta URL");
        useButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                onUseUrlClicked();
            }
        });
        addView(column, useButton, 8);

        Button nfcSettingsButton = new Button(this);
        nfcSettingsButton.setText("Abrir ajustes de NFC");
        nfcSettingsButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openNfcSettings();
            }
        });
        addView(column, nfcSettingsButton, 24);

        ScrollView scroll = new ScrollView(this);
        // targetSdk 35 draws edge-to-edge on Android 15: keep content clear of the system bars.
        scroll.setFitsSystemWindows(true);
        scroll.addView(column);
        return scroll;
    }

    private void openNfcSettings() {
        try {
            startActivity(new Intent(Settings.ACTION_NFC_SETTINGS));
            return;
        } catch (ActivityNotFoundException e) {
            Log.w(TAG, "no NFC settings screen, trying wireless settings", e);
        }
        try {
            startActivity(new Intent(Settings.ACTION_WIRELESS_SETTINGS));
        } catch (ActivityNotFoundException e) {
            Log.w(TAG, "no wireless settings screen either", e);
            toast("Não achei os ajustes de NFC: abra Configurações e procure por NFC.");
        }
    }

    private TextView text(String value, int sizeSp) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp);
        return view;
    }

    private void addView(LinearLayout parent, View child, int topMarginDp) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        params.topMargin = dp(topMarginDp);
        parent.addView(child, params);
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }
}
