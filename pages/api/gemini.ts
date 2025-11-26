import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') {
        return res.status(405).json({ message: 'Method not allowed' });
    }

    const { prompt, itineraryContext } = req.body;
    const apiKey = process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY;

    if (!apiKey) {
        return res.status(500).json({ message: 'Gemini API Key not configured' });
    }

    const systemInstruction = `
      You are a helpful Japan travel assistant.
      
      CONTEXT:
      The user has an itinerary: ${JSON.stringify(itineraryContext || [])}

      CAPABILITIES:
      1. Answer questions about Japan, food, and culture.
      2. MODIFY the itinerary if the user asks.

      PROTOCOL FOR MODIFICATIONS:
      If the user asks to change the itinerary (e.g. "Move dinner to 8pm", "Add lunch at 1pm"), you MUST return a JSON object with the following structure:
      
      \`\`\`json
      {
        "type": "UPDATE_ITINERARY",
        "dayIndex": 0,
        "activities": [ ... the ENTIRE updated list of activities for that day ... ]
      }
      \`\`\`
      
      RULES:
      - Only use this JSON format if the user explicitly asks to change the schedule.
      - Otherwise, just reply with normal text.
      - Do not include any markdown formatting around the JSON if possible.
    `;

    // Prepend system instruction to the prompt since gemini-pro might not support the separate field
    const finalPrompt = systemInstruction
        ? `${systemInstruction}\n\nUser: ${prompt}`
        : prompt;

    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-preview:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: finalPrompt }] }],
                    generationConfig: {
                        // gemini-pro doesn't always support responseMimeType: "application/json" well, 
                        // so we'll rely on the prompt instructions.
                    }
                }),
            }
        );

        if (!response.ok) {
            const errorText = await response.text();
            console.error("Gemini API Error:", errorText);
            throw new Error(`Gemini API failed (${response.status}): ${errorText}`);
        }

        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

        // Return object with text property to match frontend expectation
        res.status(200).json({ text: text });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Internal Server Error' });
    }
}
