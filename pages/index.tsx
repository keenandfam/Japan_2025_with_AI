import type { NextPage } from 'next';
import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Settings, Bot, Calendar, ThumbsUp, FileSpreadsheet, X, Save, Loader2, Map as MapIcon, Sparkles, Edit2 } from 'lucide-react';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { collection, doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import Itinerary, { DaySchedule } from '../components/Itinerary';
import Polls, { Poll } from '../components/Polls';
import GoogleTripMap from '../components/GoogleTripMap';
import Chat from '../components/Chat';

const TripMap = dynamic(() => import('../components/TripMap'), {
    ssr: false,
    loading: () => <div className="h-full w-full flex items-center justify-center bg-slate-100 text-slate-400">Loading Map...</div>
});

const initialItinerary: DaySchedule[] = [
    {
        day: "Day 1",
        date: "Dec 20",
        activities: [
            { time: "14:00", title: "Arrive at Narita International Airport", type: "logistics", location: "Narita International Airport" },
            { time: "16:30", title: "Check in to Hotel", type: "logistics", location: "Shinjuku, Tokyo" },
            { time: "18:00", title: "TeamLab Planets", type: "activity", location: "TeamLab Planets, Tokyo" },
            { time: "20:00", title: "Dinner in Toyosu", type: "food", location: "Toyosu Market" }
        ]
    },
    {
        day: "Day 2",
        date: "Dec 21",
        activities: [
            { time: "09:00", title: "Meiji Shrine", type: "activity", location: "Meiji Jingu" },
            { time: "11:00", title: "Harajuku Shopping", type: "activity", location: "Takeshita Street" },
            { time: "13:00", title: "Lunch at Gyoza Lou", type: "food", location: "Harajuku Gyozaro" },
            { time: "15:00", title: "Shibuya Crossing", type: "activity", location: "Shibuya Crossing" }
        ]
    }
];

const Home: NextPage = () => {
    const [user, setUser] = useState<any>(null);
    const [username, setUsername] = useState("");
    const [savedName, setSavedName] = useState("");
    const [activeTab, setActiveTab] = useState("itinerary");

    const [itinerary, setItinerary] = useState<DaySchedule[]>(initialItinerary);
    const [optimizedItinerary, setOptimizedItinerary] = useState<DaySchedule[] | null>(null);
    const [polls, setPolls] = useState<Poll[]>([]);
    const [loading, setLoading] = useState(true);
    const [isOptimizing, setIsOptimizing] = useState(false);
    const [isOptimizeModalOpen, setIsOptimizeModalOpen] = useState(false);
    const [optimizeSettings, setOptimizeSettings] = useState({ targetDay: 'all', startTime: '09:00' });

    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isChatOpen, setIsChatOpen] = useState(false);
    const [pasteData, setPasteData] = useState("");
    const [sheetUrl, setSheetUrl] = useState("");
    const [importStatus, setImportStatus] = useState<{ type: string, msg: string } | null>(null);
    const [isEditing, setIsEditing] = useState(false);

    const appId = 'keenan-japan-trip';

    const [authError, setAuthError] = useState<string | null>(null);
    const [isAuthTimeout, setIsAuthTimeout] = useState(false);

    useEffect(() => {
        const initAuth = async () => {
            if (!auth) return;
            try {
                await signInAnonymously(auth);
            } catch (err: any) {
                console.error("Auth failed:", err);
                setAuthError(err.message || "Authentication failed");
            }
        };
        initAuth();

        // Timeout check
        const timer = setTimeout(() => {
            if (!auth?.currentUser) setIsAuthTimeout(true);
        }, 5000);

        if (auth) {
            onAuthStateChanged(auth, (u) => {
                if (u) {
                    setUser(u);
                    const storedName = localStorage.getItem(`holiday_user_name_${appId}`);
                    if (storedName) setSavedName(storedName);
                }
            });
        }
        return () => clearTimeout(timer);
    }, []);

    useEffect(() => {
        const loadDefaultSheet = async () => {
            try {
                const response = await fetch("https://docs.google.com/spreadsheets/d/e/2PACX-1vRBvzZEvAL2-wEC-Avqlr9jfJsl5vjehzdsRD9HzGv9oPTwb62Ms5PRa6doSM3oAcaov4pxisAX32qQ/pub?output=csv");
                const csvText = await response.text();

                // Simple CSV Parser
                const rows = csvText.split('\n').slice(1); // Skip header
                const newItinerary: DaySchedule[] = [];
                let currentDay: DaySchedule | null = null;

                rows.forEach(row => {
                    const cols = row.split(',').map(c => c.trim());
                    if (cols.length < 3) return;

                    // Format: Date, Time, Activity, Location, Type, Notes
                    const dateStr = cols[0];
                    const timeStr = cols[1];
                    const titleStr = cols[2];
                    const locStr = cols[3];
                    const typeStr = cols[4] || 'activity';

                    if (dateStr && (!currentDay || currentDay.date !== dateStr)) {
                        if (currentDay) newItinerary.push(currentDay);
                        currentDay = {
                            day: `Day ${newItinerary.length + 1}`,
                            date: dateStr,
                            activities: []
                        };
                    }

                    if (currentDay && titleStr) {
                        currentDay.activities.push({
                            time: timeStr || "00:00",
                            title: titleStr,
                            location: locStr,
                            type: typeStr,
                            description: cols[5], // Notes
                            options: [], // Initialize empty options
                            votes: []    // Initialize empty votes
                        });
                    }
                });
                if (currentDay) newItinerary.push(currentDay);

                if (newItinerary.length > 0) {
                    setItinerary(newItinerary);
                }
            } catch (err) {
                console.error("Failed to load default sheet:", err);
            }
        };

        // Only load if we haven't loaded from Firestore yet
        if (loading) {
            loadDefaultSheet();
        }
    }, []);

    useEffect(() => {
        if (!user) return;

        const itineraryRef = doc(db, 'artifacts', appId, 'public', 'data', 'itinerary', 'main');
        const optimizedRef = doc(db, 'artifacts', appId, 'public', 'data', 'itinerary', 'optimized');

        const unsubscribeItinerary = onSnapshot(itineraryRef, (docSnap) => {
            if (docSnap.exists()) {
                setItinerary(docSnap.data().days || []);
            } else {
                setItinerary(initialItinerary);
            }
            setLoading(false);
        });

        const unsubscribeOptimized = onSnapshot(optimizedRef, (docSnap) => {
            if (docSnap.exists()) setOptimizedItinerary(docSnap.data().days || null);
        });

        const pollsRef = collection(db, 'artifacts', appId, 'public', 'data', 'polls');
        const unsubscribePolls = onSnapshot(pollsRef, (snapshot) => {
            const pollsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Poll));
            setPolls(pollsData);
        });

        return () => {
            unsubscribeItinerary();
            unsubscribeOptimized();
            unsubscribePolls();
        };
    }, [user]);

    const handleNameSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!username.trim()) return;
        setSavedName(username);
        localStorage.setItem(`holiday_user_name_${appId}`, username);
    };

    const handleSheetSync = async () => {
        if (!sheetUrl.trim()) return;
        setImportStatus({ type: 'loading', msg: 'Syncing from Google Sheets...' });

        try {
            const response = await fetch('/api/sync-sheet', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ csvUrl: sheetUrl })
            });

            if (!response.ok) throw new Error('Sync failed');

            const data = await response.json();
            if (data.itinerary && data.itinerary.length > 0) {
                const itineraryRef = doc(db, 'artifacts', appId, 'public', 'data', 'itinerary', 'main');
                await setDoc(itineraryRef, { days: data.itinerary, updatedAt: serverTimestamp() });
                setImportStatus({ type: 'success', msg: 'Itinerary Synced!' });
                setTimeout(() => { setIsSettingsOpen(false); setImportStatus(null); setSheetUrl(""); }, 1500);
            } else {
                throw new Error("No data found in sheet");
            }
        } catch (err: any) {
            setImportStatus({ type: 'error', msg: err.message || 'Sync failed' });
        }
    };

    const handleOptionVote = async (dayIdx: number, actIdx: number, optIdx: number) => {
        if (!savedName) return alert("Please enter your name first!");

        const newItinerary = [...itinerary];
        const activity = newItinerary[dayIdx].activities[actIdx];

        if (!activity.options) return;

        const option = activity.options[optIdx];
        const hasVoted = option.votes.includes(savedName);

        if (hasVoted) {
            option.votes = option.votes.filter(n => n !== savedName);
        } else {
            option.votes.push(savedName);
        }

        // Optimistic update
        setItinerary(newItinerary);

        // Save to Firestore
        try {
            const itineraryRef = doc(db, 'artifacts', appId, 'public', 'data', 'itinerary', 'main');
            await setDoc(itineraryRef, { days: newItinerary }, { merge: true });
        } catch (err) {
            console.error("Failed to save vote:", err);
        }
    };

    const handleOptimize = async () => {
        setIsOptimizing(true);
        try {
            const response = await fetch('/api/optimize', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itinerary, settings: optimizeSettings })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Optimization failed');
            }

            const data = await response.json();

            if (data.warning) {
                alert(data.warning);
            }

            // Save to Firestore
            const optimizedRef = doc(db, 'artifacts', appId, 'public', 'data', 'itinerary', 'optimized');
            await setDoc(optimizedRef, { days: data.itinerary, updatedAt: serverTimestamp() });

            setOptimizedItinerary(data.itinerary);
            setIsOptimizeModalOpen(false);
        } catch (error: any) {
            console.error("Optimization failed:", error);
            alert(`Optimization failed. Please try again. Error: ${error.message}`);
        } finally {
            setIsOptimizing(false);
        }
    };

    const handleImport = async () => {
        if (!pasteData.trim()) return;
        setImportStatus({ type: 'loading', msg: 'Parsing data...' });

        try {
            // Basic parsing logic (simplified for brevity, can be expanded)
            const rows = pasteData.split(/\n/);
            const newItinerary: DaySchedule[] = [];
            let currentDay: DaySchedule | null = null;

            rows.forEach(row => {
                const cols = row.split(/\t/);
                const col0 = cols[0]?.trim();
                const col1 = cols[1]?.trim();
                const col2 = cols[2]?.trim();

                if (col0 && (col0.includes('Day') || col0.includes('Mon') || col0.includes('Tue') || col0.includes('/'))) {
                    currentDay = { day: col0, date: col0, activities: [] };
                    newItinerary.push(currentDay);
                }

                if (col1 && col2 && currentDay) {
                    let type = 'activity';
                    const lowerTitle = col2.toLowerCase();
                    if (lowerTitle.includes('flight') || lowerTitle.includes('train')) type = 'logistics';
                    if (lowerTitle.includes('dinner') || lowerTitle.includes('lunch')) type = 'food';
                    if (lowerTitle.includes('vote')) type = 'vote_required';

                    currentDay.activities.push({
                        time: col1,
                        title: col2,
                        location: cols[3]?.trim() || "",
                        type: type
                    });
                }
            });

            if (newItinerary.length > 0) {
                const itineraryRef = doc(db, 'artifacts', appId, 'public', 'data', 'itinerary', 'main');
                await setDoc(itineraryRef, { days: newItinerary, updatedAt: serverTimestamp() });
                setImportStatus({ type: 'success', msg: 'Schedule updated!' });
                setTimeout(() => { setIsSettingsOpen(false); setImportStatus(null); setPasteData(""); }, 1500);
            } else {
                throw new Error("No valid data found");
            }
        } catch (err) {
            setImportStatus({ type: 'error', msg: 'Failed to parse.' });
        }
    };

    if (!auth) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
                <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md border border-red-100">
                    <div className="bg-red-50 text-red-600 p-4 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-6">
                        <Settings size={32} />
                    </div>
                    <h1 className="text-2xl font-bold text-slate-800 mb-2">Setup Required</h1>
                    <p className="text-slate-500 mb-6">
                        The app is running, but it needs your API keys to connect to Firebase and Gemini.
                    </p>
                    <div className="bg-slate-100 p-4 rounded-lg text-left text-xs font-mono text-slate-600 mb-6 overflow-x-auto">
                        <p className="mb-2 font-bold">1. Rename file:</p>
                        <p className="mb-4">.env.local.example &rarr; .env.local</p>
                        <p className="mb-2 font-bold">2. Add keys:</p>
                        <p>NEXT_PUBLIC_FIREBASE_API_KEY=...</p>
                        <p>GEMINI_API_KEY=...</p>
                    </div>
                    <p className="text-xs text-slate-400">
                        Restart the server after adding keys.
                    </p>
                </div>
            </div>
        );
    }

    if (!user) {
        return (
            <div className="flex flex-col items-center justify-center h-screen text-slate-500 gap-4">
                {authError ? (
                    <div className="text-red-500 bg-red-50 p-4 rounded-xl text-center">
                        <p className="font-bold">Connection Error</p>
                        <p className="text-sm">{authError}</p>
                        <button onClick={() => window.location.reload()} className="mt-2 text-xs underline">Retry</button>
                    </div>
                ) : isAuthTimeout ? (
                    <div className="text-center">
                        <p className="mb-2">Taking longer than expected...</p>
                        <button
                            onClick={() => window.location.reload()}
                            className="bg-slate-200 px-4 py-2 rounded-lg text-sm font-bold hover:bg-slate-300 transition-colors"
                        >
                            Reload App
                        </button>
                    </div>
                ) : (
                    <>
                        <Loader2 className="animate-spin text-red-500" size={32} />
                        <p>Loading Holiday Hub...</p>
                    </>
                )}
            </div>
        );
    }

    if (!savedName) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-red-600 to-red-800 flex flex-col items-center justify-center p-6 text-white">
                <div className="bg-white/10 backdrop-blur-md p-8 rounded-2xl shadow-xl w-full max-w-sm border border-white/20 text-center">
                    <div className="bg-white text-red-600 p-3 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-6 shadow-lg border-4 border-red-100">
                        <span className="text-4xl">🇯🇵</span>
                    </div>
                    <h1 className="text-3xl font-bold mb-2">Keenan Family</h1>
                    <h2 className="text-xl font-light opacity-90 mb-8">Japan Trip Hub</h2>
                    <form onSubmit={handleNameSubmit} className="space-y-4">
                        <input
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            className="w-full px-4 py-3 rounded-xl text-slate-800 focus:outline-none focus:ring-4 focus:ring-red-300/50"
                            placeholder="Your Name (e.g. Dad)"
                            autoFocus
                        />
                        <button
                            type="submit"
                            disabled={!username.trim()}
                            className="w-full bg-white text-red-700 font-bold py-3 rounded-xl shadow-lg hover:bg-red-50 transition-all disabled:opacity-50"
                        >
                            Join the Adventure
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    const handleItineraryChange = async (newItinerary: DaySchedule[]) => {
        setItinerary(newItinerary);
        try {
            const itineraryRef = doc(db, 'artifacts', appId, 'public', 'data', 'itinerary', 'main');
            await setDoc(itineraryRef, { days: newItinerary }, { merge: true });
        } catch (err) {
            console.error("Failed to save itinerary:", err);
            alert("Failed to save changes!");
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800 max-w-md mx-auto shadow-2xl overflow-hidden relative">
            <header className="bg-white px-6 pt-12 pb-6 shadow-sm z-10 border-b border-slate-100 flex justify-between items-center sticky top-0">
                <div>
                    <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                        <span className="text-2xl">🇯🇵</span> Keenan Japan
                    </h1>
                    <p className="text-xs text-slate-500 font-medium">Konnichiwa, {savedName}!</p>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={() => setIsEditing(!isEditing)}
                        className={`p-2 rounded-full transition-colors ${isEditing ? 'bg-purple-100 text-purple-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                        title="Edit Itinerary"
                    >
                        <Edit2 size={20} />
                    </button>
                    <button
                        onClick={() => setIsSettingsOpen(true)}
                        className="bg-slate-100 text-slate-600 p-2 rounded-full hover:bg-slate-200 transition-colors"
                    >
                        <Settings size={20} />
                    </button>
                    <button
                        onClick={() => setIsChatOpen(true)}
                        className="bg-red-50 text-red-600 p-2 rounded-full hover:bg-red-100 transition-colors relative"
                    >
                        <Bot size={20} />
                        <span className="absolute -top-1 -right-1 flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                        </span>
                    </button>
                </div>
            </header>

            <main className="flex-1 overflow-y-auto pb-24 scrollbar-hide">
                {activeTab === 'itinerary' && (
                    <Itinerary
                        itinerary={itinerary}
                        onVoteRequest={() => setActiveTab('voting')}
                        onOptionVote={handleOptionVote}
                        onItineraryChange={handleItineraryChange}
                        currentUserName={savedName}
                        isEditable={isEditing}
                    />
                )}
                {activeTab === 'voting' && (
                    <Polls polls={polls} savedName={savedName} appId={appId} />
                )}
                {activeTab === 'map' && (
                    <div className="h-[calc(100vh-200px)] w-full">
                        <GoogleTripMap itinerary={itinerary} />
                    </div>
                )}
                {activeTab === 'ai_plan' && (
                    <div className="p-4 space-y-6">
                        <div className="bg-gradient-to-br from-purple-600 to-indigo-700 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-2xl"></div>
                            <div className="relative z-10 text-center">
                                <div className="bg-white/20 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 backdrop-blur-sm">
                                    <Sparkles className="text-yellow-300" size={32} />
                                </div>
                                <h2 className="text-2xl font-bold mb-2">AI Travel Optimizer</h2>
                                <p className="text-purple-100 text-sm mb-6">
                                    I can analyze your schedule and re-arrange it for the most efficient travel times and flow.
                                </p>
                                <button
                                    onClick={() => setIsOptimizeModalOpen(true)}
                                    disabled={isOptimizing}
                                    className="bg-white text-purple-700 px-6 py-3 rounded-xl font-bold shadow-lg hover:bg-purple-50 transition-all disabled:opacity-70 flex items-center justify-center gap-2 mx-auto w-full sm:w-auto"
                                >
                                    {isOptimizing ? (
                                        <>
                                            <Loader2 className="animate-spin" size={20} />
                                            Optimizing...
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles size={20} />
                                            {optimizedItinerary ? 'Regenerate Plan' : 'Generate Optimized Plan'}
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        {optimizedItinerary && (
                            <div className="animate-in slide-in-from-bottom-4 fade-in duration-500">
                                <div className="flex items-center gap-2 mb-4 px-2">
                                    <div className="h-1 w-1 rounded-full bg-purple-500"></div>
                                    <h3 className="font-bold text-slate-700">Optimized Schedule</h3>
                                </div>
                                <Itinerary
                                    itinerary={optimizedItinerary}
                                    onVoteRequest={() => { }}
                                    onOptionVote={() => { }}
                                    currentUserName={savedName}
                                    isOptimizedView={true}
                                />
                            </div>
                        )}
                    </div>
                )}
            </main>

            {/* Optimization Settings Modal */}
            {isOptimizeModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl p-6 animate-in zoom-in-95">
                        <h3 className="text-xl font-bold text-slate-900 mb-4">Optimization Settings</h3>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Target Day</label>
                                <select
                                    className="w-full p-3 bg-slate-50 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    value={optimizeSettings.targetDay}
                                    onChange={(e) => setOptimizeSettings(prev => ({ ...prev, targetDay: e.target.value }))}
                                >
                                    <option value="all">Optimize Whole Trip</option>
                                    {itinerary.map((day, idx) => (
                                        <option key={idx} value={idx}>Day {idx + 1} - {day.day}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Leave Hotel At</label>
                                <input
                                    type="time"
                                    className="w-full p-3 bg-slate-50 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    value={optimizeSettings.startTime}
                                    onChange={(e) => setOptimizeSettings(prev => ({ ...prev, startTime: e.target.value }))}
                                />
                            </div>

                            <div className="pt-4 flex gap-3">
                                <button
                                    onClick={() => setIsOptimizeModalOpen(false)}
                                    className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-50 rounded-xl transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={() => { setIsOptimizeModalOpen(false); handleOptimize(); }}
                                    className="flex-1 py-3 bg-purple-600 text-white font-bold rounded-xl shadow-lg hover:bg-purple-700 transition-colors"
                                >
                                    Start Magic ✨
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <nav className="bg-white border-t border-slate-200 px-6 py-3 flex justify-around items-center pb-safe z-20">
                <button
                    onClick={() => setActiveTab('itinerary')}
                    className={`flex flex-col items-center gap-1 transition-colors ${activeTab === 'itinerary' ? 'text-red-600' : 'text-slate-400 hover:text-slate-600'}`}
                >
                    <Calendar size={24} strokeWidth={activeTab === 'itinerary' ? 2.5 : 2} />
                    <span className="text-[10px] font-bold uppercase tracking-wide">Itinerary</span>
                </button>
                <div className="w-px h-8 bg-slate-100"></div>
                <button
                    onClick={() => setActiveTab('voting')}
                    className={`flex flex-col items-center gap-1 transition-colors ${activeTab === 'voting' ? 'text-red-600' : 'text-slate-400 hover:text-slate-600'}`}
                >
                    <div className="relative">
                        <ThumbsUp size={24} strokeWidth={activeTab === 'voting' ? 2.5 : 2} />
                        {polls.length > 0 && <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white"></div>}
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wide">Vote</span>
                </button>
                <div className="w-px h-8 bg-slate-100"></div>
                <button
                    onClick={() => setActiveTab('map')}
                    className={`flex flex-col items-center gap-1 transition-colors ${activeTab === 'map' ? 'text-red-600' : 'text-slate-400 hover:text-slate-600'}`}
                >
                    <MapIcon size={24} strokeWidth={activeTab === 'map' ? 2.5 : 2} />
                    <span className="text-[10px] font-bold uppercase tracking-wide">Map</span>
                </button>
                <button
                    onClick={() => setActiveTab('ai_plan')}
                    className={`flex flex-col items-center gap-1 transition-colors ${activeTab === 'ai_plan' ? 'text-purple-600' : 'text-slate-400 hover:text-slate-600'}`}
                >
                    <Sparkles size={24} strokeWidth={activeTab === 'ai_plan' ? 2.5 : 2} />
                    <span className="text-[10px] font-bold uppercase tracking-wide">AI Plan</span>
                </button>
            </nav>

            {isSettingsOpen && (
                <div className="absolute inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center">
                    <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl p-6 shadow-2xl h-[80vh] sm:h-auto flex flex-col">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                                <FileSpreadsheet className="text-green-600" />
                                Update Itinerary
                            </h3>
                            <button onClick={() => setIsSettingsOpen(false)} className="text-slate-400 hover:text-slate-600">
                                <X size={24} />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto space-y-6">
                            {/* Google Sheets Sync Section */}
                            <div className="bg-green-50 p-4 rounded-xl border border-green-100">
                                <h4 className="text-sm font-bold text-green-800 mb-2 flex items-center gap-2">
                                    <FileSpreadsheet size={16} /> Sync from Google Sheets
                                </h4>
                                <p className="text-xs text-green-700 mb-3">
                                    Paste the "Published to Web" CSV link here.
                                </p>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={sheetUrl}
                                        onChange={(e) => setSheetUrl(e.target.value)}
                                        placeholder="https://docs.google.com/.../pub?output=csv"
                                        className="flex-1 px-3 py-2 text-xs border border-green-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                                    />
                                    <button
                                        onClick={handleSheetSync}
                                        disabled={!sheetUrl.trim()}
                                        className="bg-green-600 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-green-700 disabled:opacity-50"
                                    >
                                        Sync
                                    </button>
                                </div>
                            </div>

                            <div className="border-t border-slate-100 pt-4">
                                <h4 className="text-sm font-bold text-slate-400 mb-2 uppercase tracking-wide">Data Management</h4>
                                <button
                                    onClick={() => {
                                        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(itinerary, null, 2));
                                        const downloadAnchorNode = document.createElement('a');
                                        downloadAnchorNode.setAttribute("href", dataStr);
                                        downloadAnchorNode.setAttribute("download", "japan_trip_backup.json");
                                        document.body.appendChild(downloadAnchorNode);
                                        downloadAnchorNode.click();
                                        downloadAnchorNode.remove();
                                    }}
                                    className="w-full bg-slate-100 text-slate-600 font-bold py-3 rounded-xl hover:bg-slate-200 flex items-center justify-center gap-2 mb-4"
                                >
                                    <Save size={18} /> Download Backup (JSON)
                                </button>

                                <h4 className="text-sm font-bold text-slate-400 mb-2 uppercase tracking-wide">Manual Import</h4>
                                <textarea
                                    value={pasteData}
                                    onChange={(e) => setPasteData(e.target.value)}
                                    placeholder={`Day 1\t10:00\tArrive...`}
                                    className="w-full h-32 p-4 border border-slate-200 rounded-xl font-mono text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none mb-2"
                                />
                                <button
                                    onClick={handleImport}
                                    disabled={!pasteData.trim()}
                                    className="w-full bg-slate-100 text-slate-600 font-bold py-3 rounded-xl hover:bg-slate-200 flex items-center justify-center gap-2"
                                >
                                    <Save size={18} /> Process Manual Data
                                </button>
                                {importStatus && (
                                    <div className={`p-3 rounded-lg text-sm flex items-center gap-2 ${importStatus.type === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                        {importStatus.type === 'loading' && <Loader2 size={16} className="animate-spin" />}
                                        {importStatus.msg}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <Chat isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} itinerary={itinerary} />
        </div>
    );
}

export default Home;
