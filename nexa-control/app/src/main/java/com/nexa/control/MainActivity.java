package com.nexa.control;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final int REQUEST_SPEECH = 41;
    private static final int REQUEST_MIC = 42;
    private TextView status;
    private TextToSpeech tts;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        tts = new TextToSpeech(this, result -> {
            if (result != TextToSpeech.ERROR) tts.setLanguage(new Locale("ar"));
        });
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(28, 36, 28, 36);
        root.setBackgroundColor(0xFF101827);

        TextView title = new TextView(this);
        title.setText("NEXA CONTROL");
        title.setTextColor(0xFFFFFFFF);
        title.setTextSize(30);
        title.setGravity(Gravity.CENTER);
        root.addView(title, match());

        status = new TextView(this);
        status.setText("مساعدك الصوتي جاهز");
        status.setTextColor(0xFFE5E7EB);
        status.setTextSize(18);
        status.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams sp = match();
        sp.setMargins(0, 28, 0, 28);
        root.addView(status, sp);

        addButton(root, "تحدث مع NEXA", v -> startVoice());
        addButton(root, "فتح YouTube", v -> openApp("com.google.android.youtube", "https://youtube.com"));
        addButton(root, "فتح Facebook", v -> openApp("com.facebook.katana", "https://facebook.com"));
        addButton(root, "المنزل الذكي", v -> openApp("io.homeassistant.companion.android", "https://www.home-assistant.io/"));

        TextView note = new TextView(this);
        note.setText("الأوامر الصوتية تفتح التطبيقات أو المواقع المدعومة. ربط أجهزة المنزل يحتاج إعداداً وموافقة داخل منصة المنزل الذكي.");
        note.setTextColor(0xFF9CA3AF);
        note.setTextSize(13);
        note.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams np = match();
        np.setMargins(0, 24, 0, 0);
        root.addView(note, np);
        setContentView(root);
    }

    private LinearLayout.LayoutParams match() {
        return new LinearLayout.LayoutParams(-1, -2);
    }

    private void addButton(LinearLayout root, String label, View.OnClickListener listener) {
        Button b = new Button(this);
        b.setText(label);
        b.setOnClickListener(listener);
        LinearLayout.LayoutParams p = match();
        p.setMargins(0, 8, 0, 8);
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
        if (c.contains("يوتيوب") || c.contains("youtube")) {
            openApp("com.google.android.youtube", "https://youtube.com");
        } else if (c.contains("فيس") || c.contains("facebook")) {
            openApp("com.facebook.katana", "https://facebook.com");
        } else if (c.contains("المنزل") || c.contains("home assistant")) {
            openApp("io.homeassistant.companion.android", "https://www.home-assistant.io/");
        } else {
            speak("لم أفهم الأمر بعد. جرّب فتح يوتيوب أو فيسبوك أو المنزل الذكي.");
        }
    }

    private void openApp(String packageName, String fallbackUrl) {
        Intent launch = getPackageManager().getLaunchIntentForPackage(packageName);
        try {
            if (launch != null) startActivity(launch);
            else startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl)));
        } catch (Exception e) {
            speak("تعذر فتح التطبيق");
        }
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
