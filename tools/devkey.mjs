// 개발자 열쇠 한 쌍을 만든다: npm run devkey
import fs from 'node:fs'; import path from 'node:path';
const dir = '개발자열쇠', file = path.join(dir, 'rpjj.devkey.json'); if (fs.existsSync(file) && !process.argv.includes('--again')) { console.log(`이미 열쇠가 있어요: ${path.resolve(file)}\n새로 만들려면 npm run devkey -- --again (예전 열쇠는 못 쓰게 됩니다)`); process.exit(0); }
const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), pr = await crypto.subtle.exportKey('jwk', k.privateKey), pu = await crypto.subtle.exportKey('jwk', k.publicKey);
fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(pr)); fs.writeFileSync('data/dev-public-key.json', JSON.stringify({ 설명: '공개되어도 되는 열쇠. 확인하는 데만 쓰인다', kty: pu.kty, crv: pu.crv, x: pu.x, y: pu.y }, null, 2));
console.log(`비밀 열쇠: ${path.resolve(file)}\n  → 아무에게도 주지 마세요. 깃에 올라가지 않게 막혀 있습니다.\n공개 열쇠: data/dev-public-key.json (게임에 들어갑니다)`);
