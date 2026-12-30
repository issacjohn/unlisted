import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" rx="224" fill="#161513"/>
  <rect x="216" y="286" width="400" height="58" rx="29" fill="#F2EFE6"/>
  <rect x="216" y="640" width="330" height="58" rx="29" fill="#F2EFE6"/>
  <circle cx="606" cy="669" r="29" fill="#F2EFE6"/>
  <rect x="160" y="436" width="704" height="128" rx="26" fill="#E8492A"/>
  <rect x="196" y="486" width="188" height="28" rx="14" fill="#161513" opacity="0.28"/>
</svg>`;

mkdirSync('src-tauri/icons', { recursive: true });
await sharp(Buffer.from(svg)).png().toFile('app-icon.png');
console.log('wrote app-icon.png');
