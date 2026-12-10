const fs = require("node:fs");
const path = require("node:path");
const { withAppBuildGradle, withDangerousMod } = require("expo/config-plugins");

const RUNNER_MARKER = "// Pocket Tools: Android instrumentation runner";
const DEPENDENCIES_MARKER = "// Pocket Tools: Android instrumentation dependencies";
const RUNNER_LINE = `    ${RUNNER_MARKER}\n    testInstrumentationRunner "androidx.test.runner.AndroidJUnitRunner"`;
const TEST_DEPENDENCIES = [
  'androidTestImplementation("androidx.test:runner:1.7.0")',
  'androidTestImplementation("androidx.test.ext:junit:1.3.0")',
  'androidTestImplementation("androidx.test:core:1.7.0")',
];
const TEST_SOURCE = path.join(
  "native-test",
  "androidTest",
  "java",
  "com",
  "darbyjack",
  "pockettools",
  "PocketToolsAcceptanceTest.java",
);
const TEST_DESTINATION = path.join(
  "app",
  "src",
  "androidTest",
  "java",
  "com",
  "darbyjack",
  "pockettools",
  "PocketToolsAcceptanceTest.java",
);

module.exports = function withAndroidInstrumentation(config) {
  config = withAppBuildGradle(config, (gradleConfig) => {
    gradleConfig.modResults.contents = configureInstrumentationGradle(
      gradleConfig.modResults.contents,
    );
    return gradleConfig;
  });

  return withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const source = path.join(modConfig.modRequest.projectRoot, TEST_SOURCE);
      const destination = path.join(modConfig.modRequest.platformProjectRoot, TEST_DESTINATION);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(source, destination);
      return modConfig;
    },
  ]);
};

function configureInstrumentationGradle(contents) {
  return configureTestDependencies(configureTestRunner(contents));
}

function configureTestRunner(contents) {
  if (contents.includes(RUNNER_MARKER)) return contents;
  const defaultConfig = /\bdefaultConfig\s*\{/gu.exec(contents);
  if (defaultConfig === null) {
    throw new Error("ANDROID_INSTRUMENTATION_CONFIG_INVALID: missing defaultConfig block.");
  }
  const insertion = defaultConfig.index + defaultConfig[0].length;
  return `${contents.slice(0, insertion)}\n${RUNNER_LINE}\n${contents.slice(insertion)}`;
}

function configureTestDependencies(contents) {
  if (contents.includes(DEPENDENCIES_MARKER)) return contents;
  const match = /\bdependencies\s*\{/gu.exec(contents);
  if (match === null) {
    throw new Error("ANDROID_INSTRUMENTATION_CONFIG_INVALID: missing dependencies block.");
  }
  const openBrace = match.index + match[0].lastIndexOf("{");
  const closeBrace = findMatchingBrace(contents, openBrace);
  const missing = TEST_DEPENDENCIES.filter((dependency) => {
    const coordinate = dependency.match(/"([^"]+)"/u)[1];
    return !contents.includes(coordinate);
  });
  if (missing.length === 0) return contents;
  const snippet = `\n    ${DEPENDENCIES_MARKER}\n${missing
    .map((dependency) => `    ${dependency}`)
    .join("\n")}\n`;
  return `${contents.slice(0, closeBrace)}${snippet}${contents.slice(closeBrace)}`;
}

function findMatchingBrace(source, openIndex) {
  let depth = 0;
  let state = "code";
  for (let index = openIndex; index < source.length; index += 1) {
    const character = source[index];
    const next = source[index + 1];
    if (state === "line-comment") {
      if (character === "\n") state = "code";
      continue;
    }
    if (state === "block-comment") {
      if (character === "*" && next === "/") {
        state = "code";
        index += 1;
      }
      continue;
    }
    if (state === "single-quote" || state === "double-quote") {
      if (character === "\\") {
        index += 1;
      } else if (
        (state === "single-quote" && character === "'") ||
        (state === "double-quote" && character === '"')
      ) {
        state = "code";
      }
      continue;
    }
    if (character === "/" && next === "/") {
      state = "line-comment";
      index += 1;
      continue;
    }
    if (character === "/" && next === "*") {
      state = "block-comment";
      index += 1;
      continue;
    }
    if (character === "'") {
      state = "single-quote";
      continue;
    }
    if (character === '"') {
      state = "double-quote";
      continue;
    }
    if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  throw new Error("ANDROID_INSTRUMENTATION_CONFIG_INVALID: unclosed dependencies block.");
}

module.exports.configureInstrumentationGradle = configureInstrumentationGradle;
