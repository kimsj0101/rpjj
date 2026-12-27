import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
// 깃허브 페이지는 주소가 /저장소이름/ 아래다. 상대 주소로 만들어 어떤 이름이어도 된다.
let ver = 'dev'; try { ver = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* 첫 저장 전 */ }
export default defineConfig({ base: './', define: { __VERSION__: JSON.stringify(process.env.RPJJ_VERSION ?? ver) }, build: { target: 'es2023', chunkSizeWarningLimit: 1500 }, worker: { format: 'es' }, server: { port: 5188, strictPort: true } });
