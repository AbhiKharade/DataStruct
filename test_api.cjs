const fs = require('fs');

async function run() {
  const envContent = fs.readFileSync('.env', 'utf-8');
  const match = envContent.match(/VITE_GEMINI_API_KEY=(.*)/);
  if (!match) {
    console.log("No key found");
    return;
  }
  const key = match[1].trim();
  console.log("Key:", key.substring(0, 5) + "...");

  const testModel = async (modelName) => {
    try {
      console.log(`Testing ${modelName}...`);
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${key}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: "Hello!" }] }]
        })
      });
      const data = await response.json();
      if (response.ok) {
        console.log(`SUCCESS: ${modelName} works!`);
      } else {
        console.log(`FAILED: ${modelName} - ${data.error?.message}`);
      }
    } catch (e) {
      console.log(`ERROR: ${modelName} - ${e.message}`);
    }
  };

  await testModel('gemini-2.5-flash');
  await testModel('gemini-2.5-flash-lite');
  await testModel('gemini-3.1-flash-lite');
  await testModel('gemini-3.5-flash-lite');
  await testModel('gemini-3.6-flash');
  await testModel('gemini-3.5-flash');
  await testModel('gemini-flash-latest');
}

run();
