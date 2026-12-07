import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * AI Extractor
 * Connects to Gemini API to extract raw data AND a proposed schema.
 */

export const extractWithAI = async (pages, apiKey, predefinedSchema = null, orKey = null, dynamicMemory = null) => {
  if (!apiKey && !orKey) {
    throw new Error("API Key is missing. Please set your Gemini or OpenRouter API key.");
  }

  let activeSchema = predefinedSchema;
  
  if (!activeSchema) {
    try {
      const __dirname = path.dirname(fileURLToPath(import.meta.url));
      const memoryPath = path.resolve(__dirname, 'schema_memory.json');
      if (fs.existsSync(memoryPath)) {
        const memoryContent = fs.readFileSync(memoryPath, 'utf8');
        const parsed = JSON.parse(memoryContent);
        if (Object.keys(parsed.schema || {}).length > 0) {
          activeSchema = JSON.stringify(parsed.schema, null, 2);
        }
      }
    } catch(e) {
      console.log("Could not load memory schema", e.message);
    }
  }

  const prompt = `You are a strict data extraction and schema design engine. 
I will provide you with unstructured text extracted from a document (page by page).
Your job is to extract all the information and organize it semantically into a strict JSON object representing database tables.

RULES:
1. Return ONLY valid JSON. No markdown formatting (\`\`\`json), no introductory text, no conversational text.
2. The root of the JSON MUST contain EXACTLY ONE key: "document_data".
3. "document_data" must contain arrays of objects grouped by logical table names (e.g. "student", "course", "enrollment").
4. Normalize table and column names to be lowercase with underscores (e.g., "student_name", "department").
5. Extract all relational data into separate properties.
6. Perform semantic analysis on the data values to resolve inconsistencies. For example, if you see "3rd" and "third year", normalize them to a single consistent format like "3". Normalize dates, categorical names, and other data so that identical semantic concepts use the exact same string representation in "document_data".
${activeSchema ? `7. STRICT SCHEMA ENFORCEMENT: You MUST extract the data to match the following predefined schema EXACTLY:
${activeSchema}
Do not invent any new tables or columns. If a field from the predefined schema is missing in the text, omit it or set it to null. If there is data in the text that does not fit the predefined schema, ignore it.` : ''}

${dynamicMemory ? dynamicMemory : ''}

Here is the unstructured text to parse:
"""
${JSON.stringify(pages, null, 2)}
"""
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
      const timeoutId = setTimeout(() => abortController.abort(), 180000); // 180s timeout
      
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
      
      if (!candidateText) {
        throw new Error("No text returned from AI");
      }

      let cleanedText = candidateText.trim();
      if (cleanedText.startsWith('```json')) cleanedText = cleanedText.substring(7);
      if (cleanedText.endsWith('```')) cleanedText = cleanedText.substring(0, cleanedText.length - 3);

      const parsedJson = JSON.parse(cleanedText);
      
      if (!parsedJson.document_data) {
         throw new Error("Missing required 'document_data' key in LLM output.");
      }

      return parsedJson;

    } catch (error) {
      attempt++;
      let errorMessage = error.message || String(error);
      if (error.name === 'AbortError') {
        errorMessage = 'RETRY_REQUIRED: API Request timed out after 180 seconds';
      }
      
      if (attempt >= maxRetries || !errorMessage.includes('RETRY_REQUIRED')) {
        if (errorMessage.toLowerCase().includes('high demand') || errorMessage.toLowerCase().includes('quota') || errorMessage.includes('503')) {
          throw new Error("Model in high demand, wait some time.");
        }
        throw new Error(`AI Extraction Failed: ${errorMessage.replace('RETRY_REQUIRED: ', '')}`);
      }
      
      console.log(`${provider.type} (${provider.model}) failed (Attempt ${attempt}/${maxRetries}): ${errorMessage}. Retrying in ${attempt * 2} seconds...`);
      await new Promise(resolve => setTimeout(resolve, attempt * 2000));
    }
  }
};
