package com.alamati_lite.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // الإضافات المحلية تُسجَّل قبل super.onCreate
        registerPlugin(DeviceLockPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
