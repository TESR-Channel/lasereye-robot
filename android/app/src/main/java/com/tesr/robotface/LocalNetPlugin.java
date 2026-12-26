package com.tesr.robotface;

import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** ขอสิทธิ์ติดต่ออุปกรณ์ในวง Wi-Fi ซึ่ง Android 17 ขึ้นไปบังคับ รุ่นก่อนหน้าไม่ต้องขอ */
@CapacitorPlugin(name = "LocalNet", permissions = @Permission(alias = "lan", strings = { "android.permission.ACCESS_LOCAL_NETWORK" }))
public class LocalNetPlugin extends Plugin {

    @PluginMethod
    public void allow(PluginCall call) {
        if (android.os.Build.VERSION.SDK_INT < 37 || getPermissionState("lan") == PermissionState.GRANTED) call.resolve();
        else requestPermissionForAlias("lan", call, "done");
    }

    @PermissionCallback
    private void done(PluginCall call) {
        if (getPermissionState("lan") == PermissionState.GRANTED) call.resolve();
        else call.reject("local network denied");
    }
}
