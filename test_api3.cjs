require('dotenv').config();
const key = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
if (!key) {
  console.error('Missing GEMINI_API_KEY or VITE_GEMINI_API_KEY in environment');
  process.exit(1);
}
const testModel = async (modelName) => {
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: "Hello!" }] }] })
    });
    const data = await response.json();
    if (response.ok) {
      console.log(`SUCCESS: ${modelName} works!`);
    } else {
      console.log(`FAILED: ${modelName} - ${data.error?.message}`);
    }
  } catch (e) {}
};
testModel('gemini-3.6-flash');
testModel('gemini-1.5-flash');
