/**
 * Schema Repair Loop
 * Uses LLM to repair structural errors detected by deterministic validators.
 */

export const repairSchemaWithAI = async (currentDataObj, profilerResults, validationErrors, apiKey, orKey = null) => {
  if (!validationErrors || validationErrors.length === 0) {
    return currentDataObj; // Nothing to repair
  }

  const prompt = `You are a Database Schema Repair Engine.
Your job is to fix the structural errors in a JSON dataset based on strict deterministic validation errors.

RULES:
1. ONLY return valid JSON. Do not return markdown, do not return chat messages.
2. Return an object with two keys: "corrections" (array of explanations) and "corrected_data" (the full repaired dataset object).
3. Do NOT invent new data rows (no ghost rows).
4. Do NOT invent new relationships without evidence.
5. Fix the issues mentioned in the Validation Errors.
6. If an error mentions a 'Missing referenced entity', either create the referenced table with the entities present in the text, or rename/reorganize the column to descriptive text (e.g. 'coursework', 'skills_covered') so it does not falsely require a foreign key table.
7. The "corrected_data" MUST contain EXACTLY ONE key: "document_data".

ORIGINAL DATA:
${JSON.stringify(currentDataObj, null, 2)}

DATA PROFILER EVIDENCE:
${JSON.stringify(profilerResults, null, 2)}

VALIDATION ERRORS:
${JSON.stringify(validationErrors, null, 2)}

Output Format:
{
  "corrections": [
    { "issue": "Meaningless column name", "resolution": "Renamed 'column_1' to 'student_name'." }
  ],
  "corrected_data": {
     "document_data": { ... }
  }
}
`;

  const providers = [
    { type: 'gemini', model: 'gemini-3.5-flash-lite' },
    { type: 'gemini', model: 'gemini-3.1-flash-lite' },
    { type: 'gemini', model: 'gemini-3.6-flash' },
    { type: 'gemini', model: 'gemini-3.5-flash' }
  ];

  const maxRetries = providers.length;
  let attempt = 0;

  while (attempt < maxRetries) {
    const provider = providers[attempt];
    
    // Skip if key is missing for the provider
    if (provider.type === 'gemini' && !apiKey) { attempt++; continue; }
    if (provider.type === 'openrouter' && !orKey) { attempt++; continue; }

    try {
      const abortController = new AbortController();
      const timeoutId = setTimeout(() => abortController.abort(), 60000);
      let response;
      if (provider.type === 'gemini') {
          response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${provider.model}:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: abortController.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.1, 
                responseMimeType: "application/json",
              }
            })
          });
      } else {
          response = await fetch(`https://openrouter.ai/api/v1/chat/completions`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${orKey}`
            },
            signal: abortController.signal,
            body: JSON.stringify({
              model: provider.model,
              messages: [{ role: 'user', content: prompt }],
              temperature: 0.1
            })
          });
      }
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errMsg = errorData?.error?.message || response.statusText || `Failed to reach ${provider.type} API`;
        if (response.status === 503 || response.status === 429 || errMsg.toLowerCase().includes("high demand") || errMsg.toLowerCase().includes("quota") || errMsg.toLowerCase().includes("rate limit")) {
            throw new Error(`RETRY_REQUIRED: ${errMsg}`);
        }
        throw new Error(errMsg);
      }

      const data = await response.json();
      let candidateText = '';
      
      if (provider.type === 'gemini') {
          candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      } else {
          candidateText = data.choices?.[0]?.message?.content;
      }
      
      let cleanedText = candidateText.trim();
      if (cleanedText.startsWith('```json')) cleanedText = cleanedText.substring(7);
      if (cleanedText.endsWith('```')) cleanedText = cleanedText.substring(0, cleanedText.length - 3);

      const parsedJson = JSON.parse(cleanedText);
      return parsedJson;

    } catch (error) {
      attempt++;
      const errMsg = error.name === 'AbortError' ? 'RETRY_REQUIRED: API Request timed out after 60 seconds' : (error.message || String(error));
      if (attempt >= maxRetries || !errMsg.includes('RETRY_REQUIRED')) {
        if (errMsg.toLowerCase().includes('high demand') || errMsg.toLowerCase().includes('quota') || errMsg.includes('503')) {
          throw new Error("Model in high demand, wait some time.");
        }
        throw new Error(`AI Repair Failed: ${errMsg.replace('RETRY_REQUIRED: ', '')}`);
      }
      console.log(`${provider.type} failed (Attempt ${attempt}/${maxRetries}). Retrying in ${attempt * 2} seconds...`);
      await new Promise(resolve => setTimeout(resolve, attempt * 2000));
    }
  }
};
