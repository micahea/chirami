// Makes the Firefox version from the Chrome build: same code, different manifest.
import fs from 'node:fs';

fs.rmSync('dist-firefox', { recursive: true, force: true });
fs.cpSync('dist', 'dist-firefox', { recursive: true });

const m = JSON.parse(fs.readFileSync('dist/manifest.json', 'utf8'));
delete m.minimum_chrome_version;
m.background = { scripts: ['background.js'], type: 'module' }; // Firefox has no extension service workers
m.browser_specific_settings = {
  gecko: {
    id: 'chirami@chirami.local', // fixed since the first Mozilla release: never change it (forks need their own)
    strict_min_version: '140.0',
    data_collection_permissions: { required: ['none'] },
  },
};
fs.writeFileSync('dist-firefox/manifest.json', JSON.stringify(m, null, 2));
