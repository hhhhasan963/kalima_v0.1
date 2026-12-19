package com.alamati_lite.app;

import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.blockstore.Blockstore;
import com.google.android.gms.auth.blockstore.BlockstoreClient;
import com.google.android.gms.auth.blockstore.RetrieveBytesRequest;
import com.google.android.gms.auth.blockstore.StoreBytesData;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * إضافة محلية لقفل «طالب واحد لكل جهاز»:
 *  - getDeviceId: معرّف ANDROID_ID (يبقى بعد إعادة التنصيب ويتغيّر بإعادة ضبط المصنع).
 *  - blockstoreSet / blockstoreGet: تخزين صغير عبر Block Store (خدمات Google Play) ليصمد القفل بعد حذف التطبيق.
 * إن لم تتوفر خدمات Google ترفض الدوال وتتصرف الواجهة بدونها.
 */
@CapacitorPlugin(name = "DeviceLock")
public class DeviceLockPlugin extends Plugin {

    @PluginMethod
    public void getDeviceId(PluginCall call) {
        String id = Settings.Secure.getString(getContext().getContentResolver(), Settings.Secure.ANDROID_ID);
        JSObject ret = new JSObject();
        ret.put("id", id == null ? "" : id);
        call.resolve(ret);
    }

    @PluginMethod
    public void blockstoreSet(PluginCall call) {
        String key = call.getString("key");
        String value = call.getString("value");
        if (key == null || value == null) {
            call.reject("key and value are required");
            return;
        }
        try {
            BlockstoreClient client = Blockstore.getClient(getContext());
            StoreBytesData request = new StoreBytesData.Builder()
                    .setBytes(value.getBytes(StandardCharsets.UTF_8))
                    .setKey(key)
                    .build();
            client.storeBytes(request)
                    .addOnSuccessListener(result -> call.resolve())
                    .addOnFailureListener(e -> call.reject("blockstore_set_failed: " + e.getMessage()));
        } catch (Exception e) {
            call.reject("blockstore_unavailable: " + e.getMessage());
        }
    }

    @PluginMethod
    public void blockstoreGet(PluginCall call) {
        final String key = call.getString("key");
        if (key == null) {
            call.reject("key is required");
            return;
        }
        try {
            BlockstoreClient client = Blockstore.getClient(getContext());
            RetrieveBytesRequest request = new RetrieveBytesRequest.Builder()
                    .setKeys(Arrays.asList(key))
                    .build();
            client.retrieveBytes(request)
                    .addOnSuccessListener(response -> {
                        var data = response.getBlockstoreDataMap().get(key);
                        String value = data == null ? null : new String(data.getBytes(), StandardCharsets.UTF_8);
                        JSObject ret = new JSObject();
                        ret.put("value", value);
                        call.resolve(ret);
                    })
                    .addOnFailureListener(e -> call.reject("blockstore_get_failed: " + e.getMessage()));
        } catch (Exception e) {
            call.reject("blockstore_unavailable: " + e.getMessage());
        }
    }
}
