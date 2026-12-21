import os
import asyncio
import hashlib
import chromadb
from google import genai

class DynamicCorrectionMemory:
    def __init__(self, api_key: str):
        self.chroma_client = chromadb.PersistentClient(path="./chroma_memory")
        self.collection = self.chroma_client.get_or_create_collection(name="schema_failure_corrections")
        self.genai_client = genai.Client(api_key=api_key)

    async def _embed_text(self, text: str) -> list[float]:
        def _get_embedding():
            try:
                result = self.genai_client.models.embed_content(
                    model="gemini-embedding-001",
                    contents=text[:2000] # Limit size for embedding
                )
                return result.embeddings[0].values
            except Exception as e:
                print(f"Embedding failed: {e}")
                return None
            
        return await asyncio.to_thread(_get_embedding)

    async def retrieve_relevant_corrections(self, query_text: str, top_k: int = 2) -> str:
        try:
            count = await asyncio.to_thread(self.collection.count)
            if count == 0:
                return ""

            embedding = await self._embed_text(query_text)
            if not embedding:
                return ""

            def _query_chroma():
                return self.collection.query(
                    query_embeddings=[embedding],
                    n_results=top_k
                )

            results = await asyncio.to_thread(_query_chroma)
            
            if not results["documents"] or not results["documents"][0]:
                return ""

            docs = results["documents"][0]
            metadatas = results["metadatas"][0]
            
            prompt_section = "\n\n### CRITICAL: LEARN FROM PAST MISTAKES ###\n"
            prompt_section += "Review the following historical failures and their human/system corrections for similar inputs:\n"

            for i, doc in enumerate(docs):
                meta = metadatas[i]
                prompt_section += f"\n[Past Failure Reason]: {meta.get('failure_reason')}\n"
                prompt_section += f"[Bad Output]: {meta.get('bad_output')}\n"
                prompt_section += f"[Correct Output (Must Follow)]: {doc}\n"

            return prompt_section
        except Exception as e:
            print(f"Failed to retrieve dynamic corrections: {e}")
            return ""

    async def record_correction(self, input_text: str, bad_output: str, failure_reason: str, corrected_output: str):
        embedding = await self._embed_text(input_text)
        
        # Deduplication using SHA-256 of the input
        doc_id = hashlib.sha256(input_text.encode('utf-8')).hexdigest()

        def _upsert_chroma():
            self.collection.upsert(
                ids=[doc_id],
                embeddings=[embedding],
                metadatas=[{
                    "bad_output": bad_output,
                    "failure_reason": failure_reason
                }],
                documents=[corrected_output]
            )
            
        await asyncio.to_thread(_upsert_chroma)
