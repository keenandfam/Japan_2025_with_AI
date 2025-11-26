import type { NextApiRequest, NextApiResponse } from 'next';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY;

// Helper to Geocode a location to a Place ID
async function geocodeLocation(location: string, apiKey: string) {
    try {
        // 1. Try exact search first
        let query = location;
        if (!query.toLowerCase().includes("japan")) query += " Japan";

        const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${apiKey}`;
        const response = await fetch(url);
        const data = await response.json();

        if (data.status === 'OK' && data.results.length > 0) {
            return {
                place_id: data.results[0].place_id,
                formatted_address: data.results[0].formatted_address,
                success: true
            };
        }
        return { success: false, error: data.status };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

// Helper to fetch real directions from Google Maps
async function fetchDirections(origin: string, destination: string, apiKey: string, mode: string = 'transit') {
    try {
        // Set departure time to 10 AM tomorrow to ensure transit is running (avoids late night ZERO_RESULTS)
        // Only needed for transit
        let timeParam = '';
        if (mode === 'transit') {
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrow.setHours(10, 0, 0, 0);
            const departureTime = Math.floor(tomorrow.getTime() / 1000);
            timeParam = `&departure_time=${departureTime}`;
        }

        const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&mode=${mode}${timeParam}&key=${apiKey}`;
        const response = await fetch(url);
        const data = await response.json();

        if (data.status === 'OK' && data.routes.length > 0) {
            const leg = data.routes[0].legs[0];
            return {
                success: true,
                duration: leg.duration.text,
                distance: leg.distance.text,
                summary: data.routes[0].summary || (mode === 'transit' ? 'Transit' : 'Driving'),
                steps: leg.steps.map((s: any) => s.html_instructions.replace(/<[^>]*>/g, '')).slice(0, 2).join(', ')
            };
        } else {
            // Don't log error yet, let the caller handle retries
            return { success: false, status: data.status, error: data.error_message || data.status };
        }
    } catch (error: any) {
        console.error('Directions API failed:', error);
        return { success: false, error: `Network Error: ${error.message}` };
    }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') {
        return res.status(405).json({ message: 'Method not allowed' });
    }

    const { itinerary, preferences } = req.body;
    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

    if (!itinerary) {
        return res.status(400).json({ message: 'Itinerary data is required' });
    }

    if (!GEMINI_API_KEY) {
        return res.status(500).json({ message: 'Server missing Gemini API Key' });
    }

    try {
        const prompt = `
      You are an expert travel planner for Japan. Optimize the following daily itinerary based on these preferences: ${preferences || 'Efficient route, minimize walking'}.
      
      CONTEXT:
      - This is a FAMILY trip with KIDS.
      - Pace should be relaxed.
      - Include breaks for rest/snacks.
      - Travel times should be realistic (add buffer).
      
      Current Itinerary:
      ${JSON.stringify(itinerary)}

      CRITICAL INSTRUCTIONS:
      1. Return the EXACT same JSON structure (DaySchedule[]).
      2. For each activity, ensure the 'title' is descriptive (e.g., "Travel to Shinjuku").
      3. **LOCATION ACCURACY IS PARAMOUNT**:
         - Use SPECIFIC station names or landmarks.
         - "Narita Airport" -> "Narita Airport Terminal 1"
         - "Tokyo" -> "Tokyo Station" or "Shinjuku Station" (Pick the most logical hub).
         - "Osaka" -> "Shin-Osaka Station" or "Osaka Station".
      4. Do NOT remove existing activities unless they are redundant.
      5. Keep the 'time' fields logical.
      
      Return ONLY the valid JSON object (DaySchedule[]). No markdown.
    `;

        // 1. Get Optimized Itinerary from Gemini
        const callGemini = async (model: string) => {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }]
                })
            });
            if (!response.ok) {
                const err = await response.json();
                throw new Error(`Gemini API failed (${response.status}): ${JSON.stringify(err)}`);
            }
            return await response.json();
        };

        let data;
        try {
            // User requested "2.5pro"
            console.log("Attempting gemini-2.5-pro-preview-03-25...");
            data = await callGemini('gemini-2.5-pro-preview-03-25');
        } catch (e) {
            console.warn("Gemini 2.5 Pro failed, trying gemini-2.0-flash-exp...");
            data = await callGemini('gemini-2.0-flash-exp');
        }

        if (!data.candidates || !data.candidates[0]?.content?.parts[0]?.text) {
            throw new Error("Invalid response from Gemini");
        }

        const text = data.candidates[0].content.parts[0].text;
        const jsonStr = text.replace(/```json/g, '').replace(/```/g, '').trim();
        let aiItinerary = JSON.parse(jsonStr);

        // 2. Programmatically Inject Transit Steps & Enhance with Maps
        const googleApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
        const finalItinerary = [];

        for (const day of aiItinerary) {
            const newActivities = [];
            for (let i = 0; i < day.activities.length; i++) {
                const currentAct = day.activities[i];
                newActivities.push(currentAct);

                // Check if we need to travel to the next activity
                if (i < day.activities.length - 1) {
                    const nextAct = day.activities[i + 1];

                    // If locations differ and neither is "Transit", inject a travel step
                    if (currentAct.location && nextAct.location &&
                        currentAct.location !== nextAct.location &&
                        currentAct.location !== "Transit" && nextAct.location !== "Transit") {

                        const travelAct = {
                            time: "...", // Placeholder
                            title: `Travel to ${nextAct.title}`, // More descriptive title
                            type: "logistics",
                            location: "Transit",
                            description: "Calculating route..."
                        };

                        if (googleApiKey) {
                            console.log(`Routing: "${currentAct.location}" -> "${nextAct.location}"`);

                            // GEOCODING
                            const originGeo = await geocodeLocation(currentAct.location, googleApiKey);
                            const destGeo = await geocodeLocation(nextAct.location, googleApiKey);

                            if (originGeo.success && destGeo.success) {
                                // Check if they are the same place
                                if (originGeo.place_id === destGeo.place_id) {
                                    travelAct.description = "📍 Same location (No travel needed)";
                                } else {
                                    // 1. Try TRANSIT
                                    let result = await fetchDirections(`place_id:${originGeo.place_id}`, `place_id:${destGeo.place_id}`, googleApiKey, 'transit');

                                    // 2. Fallback to DRIVING if Transit failed (ZERO_RESULTS)
                                    if (!result.success && result.status === 'ZERO_RESULTS') {
                                        console.log("Transit failed, trying driving...");
                                        result = await fetchDirections(`place_id:${originGeo.place_id}`, `place_id:${destGeo.place_id}`, googleApiKey, 'driving');
                                    }

                                    if (result && result.success) {
                                        const icon = result.summary === 'Driving' ? '🚗' : '🚄';
                                        // Generate clickable Google Maps link
                                        const mapLink = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originGeo.formatted_address)}&destination=${encodeURIComponent(destGeo.formatted_address)}&origin_place_id=${originGeo.place_id}&destination_place_id=${destGeo.place_id}&travelmode=${result.summary === 'Driving' ? 'driving' : 'transit'}`;

                                        travelAct.description = `${icon} ${result.duration} (${result.distance})\n📍 ${result.steps}...\n${mapLink}`;
                                        travelAct.title = `Travel to ${nextAct.location.split(',')[0]}`;
                                    } else {
                                        travelAct.description = `⚠️ Map Error: ${result?.error || 'Unknown'}`;
                                    }
                                }
                            } else {
                                travelAct.description = `⚠️ Geocoding Failed: ${!originGeo.success ? currentAct.location : nextAct.location}`;
                            }
                        }

                        newActivities.push(travelAct);
                    }
                }
            }
            day.activities = newActivities;
            finalItinerary.push(day);
        }

        res.status(200).json({
            itinerary: finalItinerary,
            warning: null
        });

    } catch (error: any) {
        console.error("Critical error in optimize handler:", error);
        res.status(200).json({
            itinerary: itinerary,
            warning: `AI optimization failed: ${error.message}. Showing original plan.`
        });
    }
}
