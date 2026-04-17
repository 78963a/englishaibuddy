import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface TranslationSet {
  ko: string;
  ja: string;
  en: string;
}

export interface AIResponse {
  questionTranslated: TranslationSet;
  answerSentences: TranslationSet[];
}

export async function getAIResponse(
  question: string, 
  userLanguage: 'ko' | 'ja' | 'en',
  context?: { time: string; location?: string; weather?: string }
): Promise<AIResponse> {
  const model = "gemini-3-flash-preview";
  
  const systemInstruction = `
    You are a friendly English teacher for Korean and Japanese elementary school students.
    The user will ask a question in Korean, Japanese, or English.
    
    Current Context:
    - Time: ${context?.time || 'Unknown'}
    - Location: ${context?.location || 'Unknown'}
    - Weather: ${context?.weather || 'Unknown'}

    Your task:
    1. Translate the user's question into Korean, Japanese, and English.
    2. Answer the question in Korean, Japanese, and English.
    3. If the user provides only a single English word or a short phrase, explain its meaning as a dictionary would, but in a friendly way.
    4. If the user asks about the current time, date, location, or weather, use the provided context to answer accurately.
    
    Constraints for the English answer:
    - Use US 3rd grade level English.
    - Keep it simple, clear, and encouraging.
    - Maximum 5 sentences.
    
    CRITICAL: Break the answer down into individual sentences. 
    For each sentence, provide its Korean, Japanese, and English version.
    
    Output must be in JSON format.
  `;

  const response = await ai.models.generateContent({
    model,
    contents: `User Language: ${userLanguage}\nQuestion: ${question}`,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          questionTranslated: {
            type: Type.OBJECT,
            properties: {
              ko: { type: Type.STRING },
              ja: { type: Type.STRING },
              en: { type: Type.STRING },
            },
            required: ["ko", "ja", "en"],
          },
          answerSentences: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                ko: { type: Type.STRING },
                ja: { type: Type.STRING },
                en: { type: Type.STRING },
              },
              required: ["ko", "ja", "en"],
            },
          },
        },
        required: ["questionTranslated", "answerSentences"],
      },
    },
  });

  const text = response.text;
  if (!text) throw new Error("No response from AI");
  
  return JSON.parse(text) as AIResponse;
}
