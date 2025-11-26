import React, { useEffect, useState, useCallback } from 'react';
import { GoogleMap, useJsApiLoader, Marker, InfoWindow } from '@react-google-maps/api';
import { DaySchedule } from './Itinerary';

const containerStyle = {
    width: '100%',
    height: '100%'
};

const defaultCenter = {
    lat: 35.6762,
    lng: 139.6503
};

interface GoogleTripMapProps {
    itinerary: DaySchedule[];
}

export default function GoogleTripMap({ itinerary }: GoogleTripMapProps) {
    const { isLoaded } = useJsApiLoader({
        id: 'google-map-script',
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || ""
    });

    const [map, setMap] = useState<google.maps.Map | null>(null);
    const [markers, setMarkers] = useState<{ lat: number; lng: number; title: string }[]>([]);
    const [selectedMarker, setSelectedMarker] = useState<{ lat: number; lng: number; title: string } | null>(null);

    const onLoad = useCallback(function callback(map: google.maps.Map) {
        setMap(map);
    }, []);

    const onUnmount = useCallback(function callback(map: google.maps.Map) {
        setMap(null);
    }, []);

    useEffect(() => {
        if (!isLoaded || !map) return;

        const geocodeLocations = async () => {
            const geocoder = new google.maps.Geocoder();
            const newMarkers: { lat: number; lng: number; title: string }[] = [];
            const bounds = new google.maps.LatLngBounds();

            const activities = itinerary.flatMap(day => day.activities);

            // Process sequentially to avoid rate limits, though Google is generous
            for (const activity of activities.slice(0, 15)) { // Limit to 15 for now
                if (!activity.location && !activity.title) continue;

                const query = activity.location && activity.location.length > 2 ? activity.location : activity.title;

                try {
                    const result = await new Promise<google.maps.GeocoderResult[]>((resolve, reject) => {
                        geocoder.geocode({ address: query + ", Japan" }, (results, status) => {
                            if (status === 'OK' && results) {
                                resolve(results);
                            } else {
                                reject(status);
                            }
                        });
                    });

                    if (result[0]) {
                        const loc = result[0].geometry.location;
                        const marker = {
                            lat: loc.lat(),
                            lng: loc.lng(),
                            title: activity.title
                        };
                        newMarkers.push(marker);
                        bounds.extend(loc);
                    }
                } catch (e) {
                    console.error("Geocoding failed for", query, e);
                }

                // Small delay
                await new Promise(r => setTimeout(r, 200));
            }

            setMarkers(newMarkers);
            if (newMarkers.length > 0) {
                map.fitBounds(bounds);
            }
        };

        geocodeLocations();
    }, [isLoaded, map, itinerary]);

    if (!isLoaded) {
        return <div className="h-full w-full flex items-center justify-center bg-slate-100">Loading Google Maps...</div>;
    }

    return (
        <GoogleMap
            mapContainerStyle={containerStyle}
            center={defaultCenter}
            zoom={10}
            onLoad={onLoad}
            onUnmount={onUnmount}
            options={{
                mapTypeControl: false,
                streetViewControl: false,
                fullscreenControl: false
            }}
        >
            {markers.map((marker, idx) => (
                <Marker
                    key={idx}
                    position={{ lat: marker.lat, lng: marker.lng }}
                    onClick={() => setSelectedMarker(marker)}
                />
            ))}

            {selectedMarker && (
                <InfoWindow
                    position={{ lat: selectedMarker.lat, lng: selectedMarker.lng }}
                    onCloseClick={() => setSelectedMarker(null)}
                >
                    <div className="p-2">
                        <h3 className="font-bold text-sm">{selectedMarker.title}</h3>
                    </div>
                </InfoWindow>
            )}
        </GoogleMap>
    );
}
