import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { DaySchedule } from './Itinerary';

// Fix for default marker icon in Next.js
const icon = L.icon({
    iconUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png",
    iconRetinaUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png",
    shadowUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png",
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41]
});

interface TripMapProps {
    itinerary: DaySchedule[];
}

// Component to update map center based on itinerary
function MapUpdater({ center }: { center: [number, number] }) {
    const map = useMap();
    useEffect(() => {
        map.setView(center, 10);
    }, [center, map]);
    return null;
}

export default function TripMap({ itinerary }: TripMapProps) {
    const [markers, setMarkers] = useState<{ lat: number; lon: number; title: string }[]>([]);
    const [center, setCenter] = useState<[number, number]>([35.6762, 139.6503]);

    useEffect(() => {
        const fetchCoordinates = async () => {
            const newMarkers: { lat: number; lon: number; title: string }[] = [];

            // Flatten activities
            const activities = itinerary.flatMap(day => day.activities);

            // Limit to first 10 to avoid rate limits
            for (const activity of activities.slice(0, 10)) {
                if (!activity.location) continue;

                try {
                    // Try location first
                    let query = activity.location;
                    if (!query || query.length < 3) query = activity.title; // Fallback to title

                    const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query + " Japan")}`, {
                        headers: { 'User-Agent': 'JapanHolidayApp/1.0' }
                    });

                    const data = await response.json();

                    if (data && data.length > 0) {
                        newMarkers.push({
                            lat: parseFloat(data[0].lat),
                            lon: parseFloat(data[0].lon),
                            title: activity.title
                        });
                    }
                } catch (e) {
                    console.error("Geocoding failed", e);
                }
                // Polite delay
                await new Promise(r => setTimeout(r, 800));
            }

            setMarkers(newMarkers);
            if (newMarkers.length > 0) {
                setCenter([newMarkers[0].lat, newMarkers[0].lon]);
            }
        };

        fetchCoordinates();
    }, [itinerary]);

    return (
        <div className="h-full w-full relative z-0">
            <MapContainer
                center={center}
                zoom={10}
                scrollWheelZoom={true}
                style={{ height: "100%", width: "100%" }}
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                    url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
                />
                {markers.map((marker, idx) => (
                    <Marker key={idx} position={[marker.lat, marker.lon]} icon={icon}>
                        <Popup>{marker.title}</Popup>
                    </Marker>
                ))}
                <MapUpdater center={center} />
            </MapContainer>

            <div className="absolute bottom-4 left-4 right-4 bg-white/90 backdrop-blur p-3 rounded-xl shadow-lg z-[1000] text-xs">
                <p className="font-bold text-slate-700 mb-1">Trip Map (Beta)</p>
                <p className="text-slate-500">
                    Displaying locations found via OpenStreetMap.
                </p>
            </div>
        </div>
    );
}
