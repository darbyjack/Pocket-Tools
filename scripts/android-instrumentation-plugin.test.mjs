import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const {
  configureInstrumentationGradle,
} = require("../apps/mobile/plugins/with-android-instrumentation.cjs");

test("Android instrumentation Gradle config is added once inside its blocks", () => {
  const input = `android {
  defaultConfig {
    applicationId "com.example"
  }
}

dependencies {
  implementation("com.example:runtime:1.0")
  if (enabled) {
    implementation("com.example:optional:1.0")
  }
}
`;

  const configured = configureInstrumentationGradle(input);
  const configuredAgain = configureInstrumentationGradle(configured);

  assert.equal(configuredAgain, configured);
  assert.ok(
    configured.includes('testInstrumentationRunner "androidx.test.runner.AndroidJUnitRunner"'),
  );
  assert.ok(configured.includes('androidTestImplementation("androidx.test:runner:1.7.0")'));
  assert.ok(configured.includes('androidTestImplementation("androidx.test.ext:junit:1.3.0")'));
  assert.ok(configured.includes('androidTestImplementation("androidx.test:core:1.7.0")'));
  assert.equal(configured.split("androidTestImplementation(").length - 1, 3);
  assert.ok(configured.indexOf("androidTestImplementation") > configured.indexOf("dependencies {"));
  assert.ok(configured.indexOf("androidTestImplementation") < configured.lastIndexOf("}"));
});

test("Android instrumentation config rejects incomplete generated Gradle files", () => {
  assert.throws(
    () => configureInstrumentationGradle("android { defaultConfig { } }"),
    /missing dependencies block/u,
  );
  assert.throws(
    () => configureInstrumentationGradle('dependencies { implementation("x:y:1") }'),
    /missing defaultConfig block/u,
  );
});
