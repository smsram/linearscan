// const { withDangerousMod, withAppBuildGradle } = require('@expo/config-plugins');
// const fs = require('fs');
// const path = require('path');

// module.exports = function withNativeScanner(config) {
//   config = withDangerousMod(config, [
//     'android',
//     async (config) => {
//       // 1. Copy Kotlin Files
//       const targetDir = path.join(config.modRequest.projectRoot, 'android/app/src/main/java/com/smsram/linearscan');
//       const sourceDir = path.join(config.modRequest.projectRoot, 'modules/native-scanner');

//       if (fs.existsSync(sourceDir)) {
//         fs.mkdirSync(targetDir, { recursive: true });
//         const files = fs.readdirSync(sourceDir).filter(f => f.endsWith('.kt'));
//         files.forEach(file => fs.copyFileSync(path.join(sourceDir, file), path.join(targetDir, file)));
//       }

//       // 2. Inject ScannerPackage
//       const mainAppPath = path.join(targetDir, 'MainApplication.kt');
//       if (fs.existsSync(mainAppPath)) {
//         let content = fs.readFileSync(mainAppPath, 'utf8');
//         if (!content.includes('add(ScannerPackage())')) {
//           content = content.replace(
//             /PackageList\(this\)\.packages\.apply\s*\{([\s\S]*?)\}/,
//             `PackageList(this).packages.apply {\n          $1\n          add(ScannerPackage())\n        }`
//           );
//           fs.writeFileSync(mainAppPath, content, 'utf8');
//         }
//       }

//       // 3. SILENCE VS CODE GRADLE ERRORS PERMANENTLY
//       const buildGradlePath = path.join(config.modRequest.projectRoot, 'android/app/build.gradle');
//       if (fs.existsSync(buildGradlePath)) {
//         let gradleContent = fs.readFileSync(buildGradlePath, 'utf8');
//         gradleContent = gradleContent.replace(
//           /new groovy\.json\.JsonSlurper\(\)/g,
//           `java.lang.Class.forName("groovy.json.JsonSlurper").newInstance()`
//         );
//         gradleContent = gradleContent.replace(
//           /throw new GradleException/g,
//           `throw new RuntimeException`
//         );
//         fs.writeFileSync(buildGradlePath, gradleContent, 'utf8');
//       }

//       return config;
//     },
//   ]);

//   // 4. Inject Dependencies
//   config = withAppBuildGradle(config, (config) => {
//     if (!config.modResults.contents.includes('androidx.camera:camera-core')) {
//       config.modResults.contents = config.modResults.contents.replace(
//         /dependencies\s*\{/,
//         `dependencies {\n    implementation 'com.quickbirdstudios:opencv:4.5.3.0'\n    implementation 'androidx.camera:camera-core:1.3.1'\n    implementation 'androidx.camera:camera-camera2:1.3.1'\n    implementation 'androidx.camera:camera-lifecycle:1.3.1'\n    implementation 'androidx.camera:camera-view:1.3.1'\n    implementation 'com.google.guava:guava:31.1-android'`
//       );
//     }
//     return config;
//   });

//   return config;
// };