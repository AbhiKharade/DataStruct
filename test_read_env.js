import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const testEnv = () => {
    try {
        const __dirname = path.dirname(fileURLToPath(import.meta.url));
        const envPath = path.resolve(__dirname, '.env');
        console.log("Reading from:", envPath);
        const envContent = fs.readFileSync(envPath, 'utf8');
        let foundKey = null;
        for (let line of envContent.split('\n')) {
            if (line.includes('VITE_GEMINI_API_KEY=')) {
                foundKey = line.split('=')[1].trim();
                break;
            }
        }
        console.log("Found Key:", foundKey);
    } catch (e) {
        console.error(e);
    }
};

testEnv();
