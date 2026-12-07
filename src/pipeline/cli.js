import fs from 'fs';
import 'dotenv/config';
import { runD2DBPipeline } from './d2db_pipeline.js';

const main = async () => {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error("Usage: node cli.js <input.json> <output.json>");
    process.exit(1);
  }

  const inputPath = args[0];
  const outputPath = args[1];

  try {
    const rawData = fs.readFileSync(inputPath, 'utf8');
    const inputJson = JSON.parse(rawData);
    
    const rawApiKey = process.env.VITE_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
    const apiKey = rawApiKey ? rawApiKey.trim() : null;
    
    const rawOrKey = process.env.OPENROUTER_API_KEY_1 || process.env.OPENROUTER_API_KEY_2;
    const orKey = rawOrKey ? rawOrKey.trim() : null;

    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      throw new Error("Missing or invalid GEMINI_API_KEY in backend environment. Ensure dotenv is loaded and key is set.");
    }

    const result = await runD2DBPipeline(inputJson, apiKey, orKey);

    fs.writeFileSync(outputPath, JSON.stringify(result, null, 2), 'utf8');
    process.exit(0);

  } catch (err) {
    console.error("CLI Execution Error:", err);
    // Write error to output file so backend can send structured error to frontend
    const errOutput = {
      status: "validation_failed",
      error: err.message,
      stack: err.stack
    };
    fs.writeFileSync(outputPath, JSON.stringify(errOutput, null, 2), 'utf8');
    process.exit(1);
  }
};

main();
