package com.kalima.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.common.moduleinstall.ModuleInstall;
import com.google.android.gms.common.moduleinstall.ModuleInstallClient;
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanner;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;

/** ماسح Google الجاهز فقط: شاشة المسح من خدمات Google، دون إذن كاميرا ودون نموذج مدمج في التطبيق */
@CapacitorPlugin(name = "KalimaScan")
public class KalimaScanPlugin extends Plugin {

    @PluginMethod
    public void scan(PluginCall call) {
        GmsBarcodeScannerOptions options = new GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
            .enableAutoZoom()
            .build();
        GmsBarcodeScanner scanner = GmsBarcodeScanning.getClient(getContext(), options);
        ModuleInstallClient modules = ModuleInstall.getClient(getContext());
        modules
            .areModulesAvailable(scanner)
            .addOnSuccessListener(response -> {
                if (!response.areModulesAvailable()) {
                    modules.installModules(ModuleInstallRequest.newBuilder().addApi(scanner).build());
                    call.reject("installing");
                    return;
                }
                scanner
                    .startScan()
                    .addOnSuccessListener(barcode -> {
                        JSObject result = new JSObject();
                        result.put("value", barcode.getRawValue());
                        call.resolve(result);
                    })
                    .addOnCanceledListener(() -> call.resolve(new JSObject()))
                    .addOnFailureListener(e -> call.reject(e.getMessage()));
            })
            .addOnFailureListener(e -> call.reject(e.getMessage()));
    }
}
