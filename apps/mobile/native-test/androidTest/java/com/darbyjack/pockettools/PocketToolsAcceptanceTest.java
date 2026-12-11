package com.darbyjack.pockettools;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import java.lang.reflect.Constructor;
import java.lang.reflect.Method;

import org.junit.Test;
import org.junit.runner.RunWith;

import static org.junit.Assert.assertTrue;

/** Device-level integration checks for the packaged QuickJS JNI runtime. */
@RunWith(AndroidJUnit4.class)
public final class PocketToolsAcceptanceTest {
  private static final String MINI_APP_SOURCE =
      "import { defineMiniApp, setting, ui } from '@pocket-tools/sdk';\n" +
      "export default defineMiniApp({\n" +
      "  manifest: { id: 'android-native-test', name: 'Android Native Test', " +
      "description: 'Instrumented runtime fixture.', sdkVersion: '1.0' },\n" +
      "  settings: { amount: setting.number({ label: 'Amount', default: 2 }) },\n" +
      "  screens: { home(context) { return ui.page({ title: 'Native test', children: [" +
      "ui.metric({ label: 'Echo', value: context.settings.get('amount'), format: 'number' })] }); } }\n" +
      "});";

  @Test
  public void testNativeQuickJsInspectsAndRendersSdk10MiniApp() throws Exception {
    Object bridge = quickJsBridge();
    Object limits = defaultLimits();
    Method run = runMethod();

    String inspection = (String) run.invoke(bridge, MINI_APP_SOURCE,
        "{\"mode\":\"inspect\",\"now\":\"2026-12-10T00:00:00.000Z\"," +
        "\"settings\":{},\"records\":{},\"timers\":{}}", limits);
    assertTrue("Native QuickJS should return a successful SDK 1.0 inspection: " + inspection,
        inspection.contains("\"ok\":true") && inspection.contains("android-native-test"));

    String rendered = (String) run.invoke(bridge, MINI_APP_SOURCE,
        "{\"mode\":\"render\",\"screen\":\"home\"," +
        "\"now\":\"2026-12-10T00:00:00.000Z\",\"settings\":{\"amount\":7}," +
        "\"records\":{},\"timers\":{}}", limits);
    assertTrue("Native QuickJS should render the supplied setting value: " + rendered,
        rendered.contains("\"ok\":true") && rendered.contains("Echo") &&
        rendered.contains("\"value\":7"));
  }

  @Test
  public void testNativeQuickJsInterruptsAnUntrustedInfiniteLoop() throws Exception {
    String result = (String) runMethod().invoke(quickJsBridge(),
        "while (true) {}\nexport default null;",
        "{\"mode\":\"inspect\",\"now\":\"2026-12-10T00:00:00.000Z\"," +
        "\"settings\":{},\"records\":{},\"timers\":{}}", defaultLimits());
    assertTrue("Sandbox timeout should produce a structured failure: " + result,
        result.contains("RUNTIME_TIMEOUT") || result.contains("UNHANDLED_PROMISE_REJECTION"));
  }

  private Object quickJsBridge() throws Exception {
    ClassLoader appClassLoader = InstrumentationRegistry.getInstrumentation()
        .getTargetContext().getClassLoader();
    Class<?> bridge = Class.forName(
        "com.darbyjack.pockettools.quickjs.PocketQuickJsBridge", true, appClassLoader);
    return bridge.getField("INSTANCE").get(null);
  }

  private Object defaultLimits() throws Exception {
    ClassLoader appClassLoader = InstrumentationRegistry.getInstrumentation()
        .getTargetContext().getClassLoader();
    Class<?> limits = Class.forName(
        "com.darbyjack.pockettools.quickjs.SandboxLimits", true, appClassLoader);
    Constructor<?> constructor = limits.getDeclaredConstructor();
    constructor.setAccessible(true);
    return constructor.newInstance();
  }

  private Method runMethod() throws Exception {
    ClassLoader appClassLoader = InstrumentationRegistry.getInstrumentation()
        .getTargetContext().getClassLoader();
    Class<?> bridge = Class.forName(
        "com.darbyjack.pockettools.quickjs.PocketQuickJsBridge", true, appClassLoader);
    Class<?> limits = Class.forName(
        "com.darbyjack.pockettools.quickjs.SandboxLimits", true, appClassLoader);
    return bridge.getMethod("run", String.class, String.class, limits);
  }
}
