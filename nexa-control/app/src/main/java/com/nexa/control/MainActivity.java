package com.nexa.control;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final int REQUEST_SPEECH = 41;
    private static final int REQUEST_MIC = 42;
    private TextView status;
    private TextToSpeech tts;
    private LinearLayout root;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(0xFF101827);
        getWindow().setNavigationBarColor(0xFF101827);
        tts = new TextToSpeech(this, result -> {
            if (result != TextToSpeech.ERROR) tts.setLanguage(new Locale("ar"));
        });

        ScrollView scroll = new ScrollView(this);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setPadding(24, 30, 24, 30);
        root.setBackgroundColor(0xFF101827);
        scroll.setBackgroundColor(0xFF101827);
        scroll.addView(root);

        TextView title = new TextView(this);
        title.setText("NEXA CONTROL");
        title.setTextColor(0xFFFFFFFF);
        title.setTextSize(30);
        title.setGravity(Gravity.CENTER);
        title.setLetterSpacing(0.08f);
        root.addView(title, match());

        TextView subtitle = new TextView(this);
        subtitle.setText("مساعدك الذكي باللغة العربية");
        subtitle.setTextColor(0xFF9CA3AF);
        subtitle.setTextSize(16);
        subtitle.setGravity(Gravity.CENTER);
        root.addView(subtitle, match());

        status = new TextView(this);
        status.setText("جاهز — اضغط الميكروفون وقل أمرك");
        status.setTextColor(0xFFE5E7EB);
        status.setTextSize(17);
        status.setGravity(Gravity.CENTER);
        status.setPadding(12, 24, 12, 24);
        root.addView(status, match());

        addButton("🎙 التحدث مع NEXA", v -> startVoice(), 0xFF2563EB);
        addButton("YouTube", v -> openApp("com.google.android.youtube", "https://youtube.com"), 0xFF263449);
        addButton("Facebook", v -> openApp("com.facebook.katana", "https://facebook.com"), 0xFF263449);
        addButton("Google", v -> openUrl("https://www.google.com"), 0xFF263449);
        addButton("خرائط Google", v -> openApp("com.google.android.apps.maps", "https://maps.google.com"), 0xFF263449);
        addButton("الكاميرا", v -> launchIntent(new Intent("android.media.action.IMAGE_CAPTURE"), "تعذر فتح الكاميرا"), 0xFF263449);
        addButton("إعدادات Wi-Fi", v -> launchIntent(new Intent(Settings.ACTION_WIFI_SETTINGS), "تعذر فتح إعدادات Wi-Fi"), 0xFF263449);
        addButton("إعدادات Bluetooth", v -> launchIntent(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS), "تعذر فتح إعدادات Bluetooth"), 0xFF263449);
        addButton("المنزل الذكي — Home Assistant", v -> openApp("io.homeassistant.companion.android", "https://www.home-assistant.io/"), 0xFF263449);

        TextView help = new TextView(this);
        help.setText("أمثلة للأوامر: افتح يوتيوب، افتح فيسبوك، افتح الخرائط، افتح الكاميرا، افتح إعدادات الواي فاي، ابحث عن الطقس.");
        help.setTextColor(0xFF9CA3AF);
        help.setTextSize(13);
        help.setGravity(Gravity.CENTER);
        help.setPadding(8, 20, 8, 8);
        root.addView(help, match());
        setContentView(scroll);
    }

    private LinearLayout.LayoutParams match() {
        return new LinearLayout.LayoutParams(-1, -2);
    }

    private void addButton(String label, View.OnClickListener listener, int color) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextColor(0xFFFFFFFF);
        b.setAllCaps(false);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(color));
        b.setOnClickListener(listener);
        LinearLayout.LayoutParams p = match();
        p.setMargins(0, 6, 0, 6);
        root.addView(b, p);
    }

    private void startVoice() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQUEST_MIC);
            return;
        }
        try {
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-JO");
            i.putExtra(RecognizerIntent.EXTRA_PROMPT, "احكي أمرك");
            startActivityForResult(i, REQUEST_SPEECH);
        } catch (ActivityNotFoundException e) {
            speak("خدمة التعرف على الصوت غير متوفرة على هذا الجهاز");
        }
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_MIC && grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) startVoice();
        else if (requestCode == REQUEST_MIC) speak("يلزم السماح باستخدام الميكروفون للأوامر الصوتية");
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_SPEECH && resultCode == RESULT_OK && data != null) {
            ArrayList<String> results = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (results != null && !results.isEmpty()) handleCommand(results.get(0));
        }
    }

    private void handleCommand(String command) {
        String c = command.toLowerCase(Locale.ROOT);
        status.setText("سمعت: " + command);
        if (contains(c, "يوتيوب", "youtube")) {
            openApp("com.google.android.youtube", "https://youtube.com");
        } else if (contains(c, "فيسبوك", "فيس بوك", "facebook")) {
            openApp("com.facebook.katana", "https://facebook.com");
        } else if (contains(c, "خرائط", "maps", "الخريطة")) {
            openApp("com.google.android.apps.maps", "https://maps.google.com");
        } else if (contains(c, "كاميرا", "camera")) {
            launchIntent(new Intent("android.media.action.IMAGE_CAPTURE"), "تعذر فتح الكاميرا");
        } else if (contains(c, "واي فاي", "wifi", "wi-fi")) {
            launchIntent(new Intent(Settings.ACTION_WIFI_SETTINGS), "تعذر فتح إعدادات Wi-Fi");
        } else if (contains(c, "بلوتوث", "bluetooth")) {
            launchIntent(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS), "تعذر فتح إعدادات Bluetooth");
        } else if (contains(c, "إعدادات", "الاعدادات", "settings")) {
            launchIntent(new Intent(Settings.ACTION_SETTINGS), "تعذر فتح الإعدادات");
        } else if (contains(c, "المنزل", "home assistant", "البيت الذكي")) {
            openApp("io.homeassistant.companion.android", "https://www.home-assistant.io/");
        } else if (contains(c, "ابحث عن", "بحث عن", "search for")) {
            String query = command.replace("ابحث عن", "").replace("بحث عن", "").replace("search for", "").trim();
            if (query.isEmpty()) query = command;
            try { openUrl("https://www.google.com/search?q=" + URLEncoder.encode(query, "UTF-8")); }
            catch (Exception e) { speak("تعذر تنفيذ البحث"); }
        } else if (contains(c, "جوجل", "google")) {
            openUrl("https://www.google.com");
        } else {
            speak("ما فهمت الأمر. جرّب: افتح يوتيوب، الخرائط، الكاميرا، أو إعدادات الواي فاي.");
        }
    }

    private boolean contains(String text, String... words) {
        for (String word : words) if (text.contains(word)) return true;
        return false;
    }

    private void openApp(String packageName, String fallbackUrl) {
        Intent launch = getPackageManager().getLaunchIntentForPackage(packageName);
        if (launch != null) launchIntent(launch, "تعذر فتح التطبيق");
        else openUrl(fallbackUrl);
    }

    private void openUrl(String url) {
        launchIntent(new Intent(Intent.ACTION_VIEW, Uri.parse(url)), "تعذر فتح الرابط");
    }

    private void launchIntent(Intent intent, String error) {
        try { startActivity(intent); }
        catch (Exception e) { speak(error); }
    }

    private void speak(String message) {
        status.setText(message);
        if (tts != null) tts.speak(message, TextToSpeech.QUEUE_FLUSH, null, "nexa_reply");
    }

    @Override protected void onDestroy() {
        if (tts != null) { tts.stop(); tts.shutdown(); }
        super.onDestroy();
    }
}