package com.axisinvaders.nfcbridge;

import android.content.Context;
import android.content.SharedPreferences;
import android.nfc.cardemulation.HostApduService;
import android.os.Bundle;
import android.util.Log;

/**
 * Emulates an NFC Forum Type 4 Tag whose NDEF file holds the URL saved by
 * MainActivity. Debug with:  adb logcat -s AxisHCE
 */
public class NdefHceService extends HostApduService {

    static final String TAG = "AxisHCE";
    static final String PREFS = "axis_nfc";
    static final String KEY_URL = "url";
    static final String DEFAULT_URL = "https://tiagosalviatto.github.io/axis-invaders/?room=TEST01";

    private Type4Tag tag;
    private String tagUrl;

    /**
     * The saved URL, or DEFAULT_URL when nothing is saved or the saved value no
     * longer passes UrlRules (e.g. saved by an older build without the allowlist).
     */
    static String loadUrl(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String saved = prefs.getString(KEY_URL, null);
        if (saved == null || saved.length() == 0) {
            return DEFAULT_URL;
        }
        UrlRules.Result rules = UrlRules.check(saved);
        if (!rules.ok()) {
            Log.w(TAG, "saved URL not allowed (" + rules.error + "), using default: " + saved);
            return DEFAULT_URL;
        }
        return rules.url;
    }

    static void saveUrl(Context context, String url) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_URL, url)
                .apply();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        Log.d(TAG, "service created");
    }

    @Override
    public byte[] processCommandApdu(byte[] commandApdu, Bundle extras) {
        Log.d(TAG, "<- " + Type4Tag.hex(commandApdu));
        byte[] response;
        try {
            // Pick up a new URL only when a reader starts a session (SELECT of the
            // NDEF app). Rebuilding between SELECT and READ BINARY would forget the
            // selection and break that tap.
            if (tag == null || Type4Tag.isSelectByName(commandApdu)) {
                refreshTag();
            }
            response = tag.process(commandApdu);
        } catch (RuntimeException e) {
            // Type4Tag should never throw; this keeps the service alive if it does.
            Log.e(TAG, "error handling APDU", e);
            response = new byte[] {0x6F, 0x00};
        }
        Log.d(TAG, "-> " + Type4Tag.hex(response));
        return response;
    }

    @Override
    public void onDeactivated(int reason) {
        String why = reason == DEACTIVATION_LINK_LOSS ? "link loss"
                : reason == DEACTIVATION_DESELECTED ? "deselected"
                : String.valueOf(reason);
        Log.d(TAG, "deactivated: " + why);
        if (tag != null) {
            tag.reset();
        }
    }

    @Override
    public void onDestroy() {
        Log.d(TAG, "service destroyed");
        super.onDestroy();
    }

    /** (Re)builds the tag when the saved URL changed since it was last built. */
    private void refreshTag() {
        String url = loadUrl(this);
        if (tag != null && url.equals(tagUrl)) {
            return;
        }
        try {
            tag = new Type4Tag(url);
        } catch (IllegalArgumentException e) {
            Log.e(TAG, "cannot encode saved URL, using default: " + url, e);
            tag = new Type4Tag(DEFAULT_URL);
        }
        tagUrl = url;
        Log.d(TAG, "tag ready for " + url);
    }
}
