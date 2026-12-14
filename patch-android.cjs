// Corre no GitHub Actions depois de "cap add android".
// 1) Usa SEMPRE a mesma chave de assinatura (para as atualizações não apagarem os teus dados).
// 2) Aumenta o versionCode a cada build.
// 3) Garante as permissões necessárias para alarmes.
const fs = require('fs');

const gradle = 'android/app/build.gradle';
let g = fs.readFileSync(gradle, 'utf8');
fs.copyFileSync('android-signing/agenda10x.keystore', 'android/app/agenda10x.keystore');

if (!g.includes('agenda10x.keystore')) {
  g = g.replace(/android\s*\{/, `android {
    signingConfigs {
        debug {
            storeFile file('agenda10x.keystore')
            storePassword 'agenda10x'
            keyAlias 'agenda10x'
            keyPassword 'agenda10x'
        }
    }`);
}
const run = process.env.GITHUB_RUN_NUMBER || '1';
g = g.replace(/versionCode\s+\d+/, `versionCode ${run}`);
g = g.replace(/versionName\s+"[^"]*"/, `versionName "1.0.${run}"`);
fs.writeFileSync(gradle, g);

const manifest = 'android/app/src/main/AndroidManifest.xml';
let m = fs.readFileSync(manifest, 'utf8');
for (const p of ['POST_NOTIFICATIONS', 'SCHEDULE_EXACT_ALARM', 'USE_EXACT_ALARM', 'RECEIVE_BOOT_COMPLETED', 'VIBRATE', 'WAKE_LOCK']) {
  if (!m.includes(`android.permission.${p}`)) {
    m = m.replace('</manifest>', `    <uses-permission android:name="android.permission.${p}" />\n</manifest>`);
  }
}
fs.writeFileSync(manifest, m);
console.log('Android preparado. versionCode =', run);
