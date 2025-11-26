import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') {
        return res.status(405).json({ message: 'Method not allowed' });
    }

    const { csvUrl } = req.body;

    if (!csvUrl) {
        return res.status(400).json({ message: 'CSV URL is required' });
    }

    try {
        const response = await fetch(csvUrl);
        if (!response.ok) throw new Error('Failed to fetch CSV');

        const csvText = await response.text();
        // Parse CSV properly handling quoted fields
        const rows: string[][] = [];
        let currentRow: string[] = [];
        let currentField = '';
        let inQuotes = false;

        for (let i = 0; i < csvText.length; i++) {
            const char = csvText[i];
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                currentRow.push(currentField.trim());
                currentField = '';
            } else if ((char === '\n' || char === '\r') && !inQuotes) {
                if (currentField || currentRow.length > 0) {
                    currentRow.push(currentField.trim());
                    rows.push(currentRow);
                }
                currentRow = [];
                currentField = '';
                // Handle \r\n
                if (char === '\r' && csvText[i + 1] === '\n') i++;
            } else {
                currentField += char;
            }
        }
        if (currentField || currentRow.length > 0) {
            currentRow.push(currentField.trim());
            rows.push(currentRow);
        }

        const newItinerary: any[] = [];

        // Row 0: Dates (starting col 1)
        // Row 1: Cities
        // Row 2+: Times (col 0) -> Activities

        if (rows.length < 2) throw new Error("Invalid CSV format");

        const dateRow = rows[0];
        const cityRow = rows[1];

        // Iterate through columns (Days)
        for (let col = 1; col < dateRow.length; col++) {
            const date = dateRow[col];
            if (!date) continue;

            const city = cityRow[col] || "Japan";
            const dayActivities: any[] = [];
            const votingOptions: { text: string, votes: string[] }[] = [];

            // Iterate through rows to find activities and options
            for (let row = 2; row < rows.length; row++) {
                const rowData = rows[row];
                const timeLabel = rowData[0]; // e.g. "7:00" or "Activity option 1"
                const cellContent = rowData[col];

                if (!cellContent) continue;

                // Check if it's an option row
                if (timeLabel?.toLowerCase().includes('option')) {
                    votingOptions.push({ text: cellContent, votes: [] });
                }
                // Otherwise it's a time slot
                else if (timeLabel && timeLabel.includes(':')) {
                    let type = 'activity';
                    const lowerTitle = cellContent.toLowerCase();
                    if (lowerTitle.includes('flight') || lowerTitle.includes('train') || lowerTitle.includes('booked')) type = 'logistics';
                    if (lowerTitle.includes('dinner') || lowerTitle.includes('lunch') || lowerTitle.includes('breakfast')) type = 'food';
                    if (lowerTitle.includes('teamlabs')) type = 'activity';

                    dayActivities.push({
                        time: timeLabel,
                        title: cellContent,
                        location: city,
                        type: type
                    });
                }
            }

            // If we found voting options, add a special voting activity
            if (votingOptions.length > 0) {
                dayActivities.push({
                    time: "Flexible",
                    title: "Vote on Activity",
                    location: city,
                    type: "vote_required",
                    options: votingOptions
                });
            }

            if (dayActivities.length > 0) {
                // Format Day string (e.g. "Day 1 - Tokyo")
                const dayNum = col;
                newItinerary.push({
                    day: `Day ${dayNum} - ${city}`,
                    date: date,
                    activities: dayActivities.sort((a, b) => a.time.localeCompare(b.time))
                });
            }
        }

        res.status(200).json({ itinerary: newItinerary });
    } catch (error: any) {
        console.error(error);
        res.status(500).json({ message: error.message || 'Internal Server Error' });
    }
}
