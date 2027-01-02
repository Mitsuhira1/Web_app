/* exe の作り方。名前と版の番号は Web 版(web/pc-firebase)から取る */
'use strict';
const fs = require('fs');
const path = require('path');
const WEB = path.resolve(__dirname, '../../web/pc-firebase');
const pick = (file, re) => {
  const m = re.exec(fs.readFileSync(path.join(WEB, file), 'utf8'));
  if (!m) throw new Error(file + ' から名前か版を読めません');
  return m[1];
};
const version = pick('js/version.js', /APP_VERSION\s*=\s*'([^']+)'/);

module.exports = {
  appId: 'io.github.mitsuhira1.asobibako',
  productName: pick('index.html', /<title>([^<]+)<\/title>/),
  extraMetadata: { version },
  directories: { output: 'dist' },
  files: [
    'src/**/*',
    'package.json',
    {
      from: WEB,
      to: 'web',
      // ルールの動画(約 320MB)は入れない。見る時に公開ページから読む(src/serve.js)
      filter: ['**/*', '!assets/rule-steps/**/*.mp4', '!sw.js', '!tools/**', '!database.rules.json', '!hashes.json'],
    },
  ],
  electronLanguages: ['ja', 'en-US'],
  publish: null,
  win: { target: ['nsis', 'portable'], icon: path.join(WEB, 'icons/icon-round-512.png'), executableName: 'Asobibako' },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    artifactName: 'Asobibako-Setup-${version}.${ext}',
  },
  portable: { artifactName: 'Asobibako-Portable-${version}.${ext}' },
};
