package com.tesr.robotface;

import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/** ให้ Android สร้างเสียงพูดเป็นไฟล์ เพื่อให้หน้าเว็บปรับเสียงเป็นผู้ชายและขยับปากตามคลื่นเสียงจริง */
@CapacitorPlugin(name = "RobotVoice")
public class RobotVoicePlugin extends Plugin {

    private static final Pattern MALE = Pattern.compile("(^|[^e])male|smtm|niwat", Pattern.CASE_INSENSITIVE);
    private final Map<String, PluginCall> calls = new ConcurrentHashMap<>();
    private final List<PluginCall> waiting = new ArrayList<>();
    private TextToSpeech tts;
    private boolean ready = false;

    @PluginMethod
    public synchronized void synthesize(PluginCall call) {
        if (ready) {
            begin(call);
            return;
        }
        waiting.add(call);
        if (tts == null) tts = new TextToSpeech(getContext().getApplicationContext(), this::onInit);
    }

    private synchronized void onInit(int status) {
        ready = status == TextToSpeech.SUCCESS;
        if (ready) tts.setOnUtteranceProgressListener(listener);
        for (PluginCall call : waiting) {
            if (ready) begin(call);
            else call.reject("speech engine unavailable");
        }
        waiting.clear();
        if (!ready) tts = null;
    }

    private void begin(PluginCall call) {
        String id = UUID.randomUUID().toString();
        if (tts.setLanguage(new Locale("th", "TH")) < TextToSpeech.LANG_AVAILABLE) {
            call.reject("no thai voice");
            return;
        }
        boolean male = pickMaleVoice();
        tts.setSpeechRate(call.getFloat("rate", 1f));
        tts.setPitch(male ? 1f : call.getFloat("pitch", 1f));
        call.getData().put("male", male);
        calls.put(id, call);
        if (tts.synthesizeToFile(call.getString("text", ""), new Bundle(), file(id), id) != TextToSpeech.SUCCESS) fail(id);
    }

    private boolean pickMaleVoice() {
        try {
            for (Voice v : tts.getVoices()) {
                boolean usable = !v.isNetworkConnectionRequired() && !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED);
                if (usable && "th".equals(v.getLocale().getLanguage()) && MALE.matcher(v.getName()).find()) return tts.setVoice(v) == TextToSpeech.SUCCESS;
            }
        } catch (RuntimeException e) {
            // บางเครื่องไม่บอกรายชื่อเสียง ใช้เสียงหลักแล้วปรับให้ทุ้มแทน
        }
        return false;
    }

    private File file(String id) {
        return new File(getContext().getCacheDir(), "voice-" + id + ".wav");
    }

    private void fail(String id) {
        PluginCall call = calls.remove(id);
        file(id).delete();
        if (call != null) call.reject("speech failed");
    }

    private final UtteranceProgressListener listener = new UtteranceProgressListener() {
        @Override
        public void onStart(String id) {}

        @Override
        public void onError(String id) {
            fail(id);
        }

        @Override
        public void onDone(String id) {
            PluginCall call = calls.remove(id);
            if (call == null) return;
            try {
                JSObject result = new JSObject();
                result.put("audio", Base64.encodeToString(Files.readAllBytes(file(id).toPath()), Base64.NO_WRAP));
                result.put("male", call.getBoolean("male", false));
                call.resolve(result);
            } catch (IOException e) {
                call.reject("speech failed");
            } finally {
                file(id).delete();
            }
        }
    };

    @Override
    protected void handleOnDestroy() {
        if (tts != null) tts.shutdown();
    }
}
