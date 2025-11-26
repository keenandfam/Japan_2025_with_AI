// Version 2.2 - Export Ready
import React, { useState, useEffect, useRef } from 'react';
import { 
  Calendar, 
  MapPin, 
  Clock, 
  ThumbsUp, 
  User, 
  Sun, 
  Moon, 
  CheckCircle, 
  Plus, 
  Coffee, 
  Utensils, 
  Camera,
  Tent,
  Vote,
  Sparkles,
  MessageCircle,
  X,
  Send,
  Loader2,
  Bot,
  Settings,
  FileSpreadsheet,
  Save,
  AlertCircle,
  Train
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  onAuthStateChanged, 
  signInAnonymously, 
  signInWithCustomToken 
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  onSnapshot, 
  setDoc, 
  addDoc,
  updateDoc, 
  arrayUnion, 
  arrayRemove,
  getDoc,
  serverTimestamp
} from 'firebase/firestore';

// --- Configuration & Constants ---

// Default Japan Itinerary (Used if DB is empty)
const DEFAULT_JAPAN_ITINERARY = [
  {
    day: "Day 1 - Tokyo Arrival",
    date: "Mon, Apr 1",
    activities: [
      { time: "15:00", title: "Land at Narita / Haneda", icon: <Tent className="w-4 h-4" />, type: "logistics" },
      { time: "17:00", title: "Check-in: Shinjuku Hotel", location: "Shinjuku", icon: <Tent className="w-4 h-4" />, type: "logistics" },
      { time: "19:00", title: "Welcome Ramen", location: "Ichiran", icon: <Utensils className="w-4 h-4" />, type: "food" },
    ]
  },
  {
    day: "Day 2 - City Lights",
    date: "Tue, Apr 2",
    activities: [
      { time: "09:00", title: "Shibuya Crossing & Hachiko", icon: <Camera className="w-4 h-4" />, type: "activity" },
      { time: "13:00", title: "Sushi Lunch", icon: <Utensils className="w-4 h-4" />, type: "food" },
      { time: "18:00", title: "Karaoke Night?", icon: <Vote className="w-4 h-4 text-purple-500" />, type: "vote_required" },
    ]
  },
  {
    day: "Day 3 - Old & New",
    date: "Wed, Apr 3",
    activities: [
      { time: "10:00", title: "TeamLab Planets", icon: <Sparkles className="w-4 h-4" />, type: "activity" },
      { time: "14:00", title: "Bullet Train to Kyoto", icon: <Train className="w-4 h-4" />, type: "logistics" },
    ]
  }
];

const INITIAL_POLLS = [
  {
    id: "dinner_day_2",
    question: "First Night Dinner in Tokyo?",
    options: [
      { id: "opt1", text: "Conveyor Belt Sushi", votes: [] },
      { id: "opt2", text: "Izakaya (Pub Food)", votes: [] },
      { id: "opt3", text: "Convenience Store Feast", votes: [] }
    ]
  },
  {
    id: "activity_day_3",
    question: "Disney Day?",
    options: [
      { id: "optA", text: "Yes, DisneySea!", votes: [] },
      { id: "optB", text: "Yes, Disneyland!", votes: [] },
      { id: "optC", text: "No, prefer exploring city", votes: [] }
    ]
  }
];

// --- Firebase Setup ---
// !IMPORTANT: Replace these with your actual Firebase config if running locally!
const firebaseConfig = typeof __firebase_config !== 'undefined' 
  ? JSON.parse(__firebase_config) 
  : { 
      // Paste your Firebase Config object here
      apiKey: "YOUR_API_KEY",
      authDomain: "YOUR_PROJECT.firebaseapp.com",
      projectId: "YOUR_PROJECT_ID",
      storageBucket: "YOUR_PROJECT.appspot.com",
      messagingSenderId: "SENDER_ID",
      appId: "APP_ID" 
    };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'keenan-japan-trip';

// --- Gemini API Integration ---
const callGemini = async (prompt, systemInstruction = '') => {
  const apiKey = ""; // Set your Gemini API Key here if running locally
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          systemInstruction: { parts: [{ text: systemInstruction }] },
          generationConfig: {
            responseMimeType: "application/json"
          }
        }),
      }
    );

    if (!response.ok) throw new Error('Gemini API call failed');
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? JSON.parse(text) : null;
  } catch (error) {
    console.error("Gemini Error:", error);
    return null;
  }
};

const callGeminiChat = async (prompt, itineraryContext) => {
  const apiKey = ""; // Set your Gemini API Key here if running locally
  try {
    const systemPrompt = `You are a helpful Holiday Concierge for the Keenan Family Trip to Japan. 
    The current itinerary is: ${JSON.stringify(itineraryContext)}. 
    Return a JSON object with a single key 'response' containing your plain text answer. Keep it fun, Japan-focused, and helpful.`;
    
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          systemInstruction: { parts: [{ text: systemPrompt }] },
          generationConfig: { responseMimeType: "application/json" }
        }),
      }
    );
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? JSON.parse(text).response : "I'm having trouble connecting to the Japan mainframe!";
  } catch (e) { return "Oops, something went wrong."; }
};

// --- Main Component ---

export default function HolidayApp() {
  const [user, setUser] = useState(null);
  const [username, setUsername] = useState(""); 
  const [savedName, setSavedName] = useState(""); 
  const [activeTab, setActiveTab] = useState("itinerary");
  
  // Data State
  const [itinerary, setItinerary] = useState([]);
  const [polls, setPolls] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Feature State
  const [isPollModalOpen, setIsPollModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [pollTopic, setPollTopic] = useState("");
  const [isGeneratingPoll, setIsGeneratingPoll] = useState(false);
  const [newPollQuestion, setNewPollQuestion] = useState("");
  const [newPollOptions, setNewPollOptions] = useState(["", "", ""]);
  
  // Spreadsheet Import State
  const [pasteData, setPasteData] = useState("");
  const [importStatus, setImportStatus] = useState(null);

  // Chat State
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    { role: 'model', text: "Konnichiwa! I'm your Japan Trip Concierge. Ask me about the schedule or for sushi recommendations!" }
  ]);
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const chatEndRef = useRef(null);

  // 1. Auth Initialization
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Auth failed:", err);
      }
    };
    initAuth();
    onAuthStateChanged(auth, (u) => {
      if (u) {
        setUser(u);
        const storedName = localStorage.getItem(`holiday_user_name_${appId}`);
        if (storedName) setSavedName(storedName);
      }
    });
  }, []);

  // 2. Data Sync
  useEffect(() => {
    if (!user) return;

    // Listen to Polls
    const pollsUnsub = onSnapshot(collection(db, 'artifacts', appId, 'public', 'data', 'polls'), (snap) => {
      const loadedPolls = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      if (loadedPolls.length === 0 && !loading) seedPolls();
      else setPolls(loadedPolls);
    });

    // Listen to Itinerary
    const itineraryRef = doc(db, 'artifacts', appId, 'public', 'data', 'itinerary', 'main');
    const itinUnsub = onSnapshot(itineraryRef, (docSnap) => {
      if (docSnap.exists()) {
        setItinerary(docSnap.data().days || []);
      } else {
        // Initialize default if empty
        setItinerary(DEFAULT_JAPAN_ITINERARY);
      }
      setLoading(false);
    });

    return () => { pollsUnsub(); itinUnsub(); };
  }, [user]);

  // Scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isChatOpen]);

  const seedPolls = async () => {
    try {
      for (const poll of INITIAL_POLLS) {
        await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'polls', poll.id), poll);
      }
    } catch (err) {}
  };

  // --- Spreadsheet Import Logic ---

  const handleImport = async () => {
    if (!pasteData.trim()) return;
    
    setImportStatus({ type: 'loading', msg: 'Parsing data...' });

    try {
      // Simple parser for copy-pasted spreadsheet data (Tab separated)
      // Expecting format: Date | Time | Activity | Location
      const rows = pasteData.split(/\n/);
      const newItinerary = [];
      let currentDay = null;

      rows.forEach(row => {
        const cols = row.split(/\t/);
        // Heuristic: If it has a date-like string in col 0, it's a new day or an entry
        // We'll try to be smart. If user pastes: "Day 1", "10:00", "Activity"
        
        const col0 = cols[0]?.trim();
        const col1 = cols[1]?.trim();
        const col2 = cols[2]?.trim();
        
        // This is a basic parser. In a real app we might ask Gemini to parse this!
        // For now, let's assume if col0 looks like a Date/Day, we start a new group.
        // OR we can just ask the user to format strictly.
        
        // Let's use a "Bucket" strategy. If a date is provided, use it. If not, use previous.
        if (col0 && (col0.includes('Day') || col0.includes('Mon') || col0.includes('Tue') || col0.includes('/'))) {
           currentDay = {
             day: col0,
             date: col0, // Can refine this
             activities: []
           };
           newItinerary.push(currentDay);
        }

        if (col1 && col2 && currentDay) {
           // Guess type based on keywords
           let type = 'activity';
           const lowerTitle = col2.toLowerCase();
           if (lowerTitle.includes('flight') || lowerTitle.includes('train') || lowerTitle.includes('hotel')) type = 'logistics';
           if (lowerTitle.includes('dinner') || lowerTitle.includes('lunch') || lowerTitle.includes('breakfast')) type = 'food';
           if (lowerTitle.includes('vote') || lowerTitle.includes('?')) type = 'vote_required';

           currentDay.activities.push({
             time: col1,
             title: col2,
             location: cols[3]?.trim() || "",
             type: type,
             // We can't save react components in DB easily, so we'll store string type and render icon dynamically
             iconType: type
           });
        }
      });

      if (newItinerary.length === 0) {
        // Fallback: Try to send to Gemini to parse unstructured text
        const systemPrompt = "Parse this schedule text into JSON. Return object with 'days' array. Each day has 'day' (string), 'date' (string), and 'activities' array. Each activity has 'time', 'title', 'location', 'type' (food, logistics, activity, vote_required).";
        const result = await callGemini(`Parse this schedule:\n${pasteData}`, systemPrompt);
        
        if (result && result.days) {
          await saveItinerary(result.days);
          setImportStatus({ type: 'success', msg: 'AI successfully parsed your schedule!' });
        } else {
          throw new Error("Could not parse structure");
        }
      } else {
        await saveItinerary(newItinerary);
        setImportStatus({ type: 'success', msg: 'Schedule updated manually!' });
      }
      
      setTimeout(() => {
        setIsSettingsOpen(false);
        setImportStatus(null);
        setPasteData("");
      }, 1500);

    } catch (err) {
      console.error(err);
      setImportStatus({ type: 'error', msg: 'Could not understand format. Try using AI Parse.' });
    }
  };

  const saveItinerary = async (days) => {
    const itineraryRef = doc(db, 'artifacts', appId, 'public', 'data', 'itinerary', 'main');
    await setDoc(itineraryRef, { days, updatedAt: serverTimestamp() });
  };

  const renderIcon = (type) => {
    switch(type) {
      case 'food': return <Utensils className="w-4 h-4" />;
      case 'logistics': return <Tent className="w-4 h-4" />;
      case 'social': return <Coffee className="w-4 h-4" />;
      case 'vote_required': return <Vote className="w-4 h-4 text-purple-500" />;
      default: return <Camera className="w-4 h-4" />;
    }
  };

  // --- Handlers ---

  const handleNameSubmit = (e) => {
    e.preventDefault();
    if (!username.trim()) return;
    setSavedName(username);
    localStorage.setItem(`holiday_user_name_${appId}`, username);
  };

  const handleVote = async (pollId, optionId, currentVotes) => {
    if (!savedName) return alert("Please enter your name first!");
    const pollRef = doc(db, 'artifacts', appId, 'public', 'data', 'polls', pollId);
    const hasVotedForOption = currentVotes.includes(savedName);

    try {
      const currentPoll = polls.find(p => p.id === pollId);
      if (!currentPoll) return;
      const newOptions = currentPoll.options.map(opt => {
        if (opt.id === optionId) {
          return hasVotedForOption 
            ? { ...opt, votes: opt.votes.filter(name => name !== savedName) }
            : { ...opt, votes: [...opt.votes, savedName] };
        }
        return opt;
      });
      await updateDoc(pollRef, { options: newOptions });
    } catch (err) { console.error("Voting failed:", err); }
  };

  const generatePoll = async () => {
    if (!pollTopic.trim()) return;
    setIsGeneratingPoll(true);
    const systemPrompt = "You are a fun party planner. Generate a single JSON object with a 'question' string and an 'options' array of 3 strings based on the user's topic.";
    const result = await callGemini(`Create a fun poll about: ${pollTopic}`, systemPrompt);
    if (result) {
      setNewPollQuestion(result.question || "");
      if (Array.isArray(result.options)) setNewPollOptions(result.options.slice(0, 3));
    }
    setIsGeneratingPoll(false);
  };

  const createPoll = async () => {
    if (!newPollQuestion.trim()) return alert("Please fill in question");
    try {
      const pollsCollection = collection(db, 'artifacts', appId, 'public', 'data', 'polls');
      await addDoc(pollsCollection, {
        question: newPollQuestion,
        options: newPollOptions.map((text, i) => ({ id: `opt_${Date.now()}_${i}`, text, votes: [] })),
        createdAt: serverTimestamp()
      });
      setIsPollModalOpen(false);
      setPollTopic("");
      setNewPollQuestion("");
      setNewPollOptions(["", "", ""]);
    } catch (err) { alert("Failed to create poll"); }
  };

  const handleChatSubmit = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const userMsg = { role: 'user', text: chatInput };
    setChatMessages(prev => [...prev, userMsg]);
    setChatInput("");
    setIsChatLoading(true);
    const reply = await callGeminiChat(userMsg.text, itinerary);
    setChatMessages(prev => [...prev, { role: 'model', text: reply }]);
    setIsChatLoading(false);
  };

  // --- Render Helpers ---
  const getVoteCount = (options) => options.reduce((acc, curr) => acc + curr.votes.length, 0);

  // --- Views ---

  if (!user) return <div className="flex items-center justify-center h-screen text-slate-500">Loading Holiday Hub...</div>;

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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800 max-w-md mx-auto shadow-2xl overflow-hidden relative">
      
      {/* Header */}
      <header className="bg-white px-6 pt-12 pb-6 shadow-sm z-10 border-b border-slate-100 flex justify-between items-center sticky top-0">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="text-2xl">🇯🇵</span> Keenan Japan
          </h1>
          <p className="text-xs text-slate-500 font-medium">Konnichiwa, {savedName}!</p>
        </div>
        <div className="flex gap-2">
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

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto pb-24 scrollbar-hide">
        
        {/* Itinerary Tab */}
        {activeTab === 'itinerary' && (
          <div className="p-4 space-y-6">
            {itinerary.map((day, idx) => (
              <div key={idx} className="relative pl-4 animate-in slide-in-from-bottom-2 duration-500" style={{animationDelay: `${idx * 100}ms`}}>
                <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-red-200 rounded-full ml-1.5"></div>
                <div className="mb-4 relative">
                  <div className="absolute -left-6 bg-red-500 border-4 border-white w-4 h-4 rounded-full shadow-sm mt-1.5 z-10"></div>
                  <h2 className="text-lg font-bold text-slate-800">{day.day}</h2>
                  <p className="text-slate-400 text-xs font-medium uppercase tracking-wide mb-3">{day.date}</p>
                  
                  <div className="space-y-3">
                    {day.activities.map((act, i) => (
                      <div key={i} className={`
                        p-3 rounded-xl border shadow-sm flex items-start gap-3 transition-transform active:scale-[0.98]
                        ${act.type === 'vote_required' ? 'bg-purple-50 border-purple-100' : 'bg-white border-slate-100'}
                      `}>
                        <div className={`
                          p-2 rounded-lg shrink-0
                          ${act.type === 'vote_required' ? 'bg-purple-100 text-purple-600' : 'bg-red-50 text-red-500'}
                        `}>
                          {act.iconType ? renderIcon(act.iconType) : act.icon}
                        </div>
                        <div className="flex-1">
                          <div className="flex justify-between items-start">
                            <h3 className={`font-semibold ${act.type === 'vote_required' ? 'text-purple-700' : 'text-slate-700'}`}>
                              {act.title}
                            </h3>
                            <span className="text-xs font-mono text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded">{act.time}</span>
                          </div>
                          {act.location && (
                            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                              <MapPin size={10} /> {act.location}
                            </p>
                          )}
                          {act.type === 'vote_required' && (
                            <button 
                              onClick={() => setActiveTab('voting')}
                              className="mt-2 text-xs font-bold text-purple-600 bg-purple-100 px-3 py-1.5 rounded-full hover:bg-purple-200 transition-colors"
                            >
                              Go to Polls →
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
            
            <div className="text-center pt-8 pb-4">
              <p className="text-xs text-slate-400">Arigato gozaimasu! End of Trip.</p>
              <div className="w-1 h-8 bg-gradient-to-b from-red-200 to-transparent mx-auto mt-2"></div>
            </div>
          </div>
        )}

        {/* Voting Tab */}
        {activeTab === 'voting' && (
          <div className="p-4 space-y-6">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-xl font-bold text-slate-800">Community Polls</h2>
              <button 
                onClick={() => setIsPollModalOpen(true)}
                className="bg-red-600 text-white px-3 py-2 rounded-lg text-sm font-bold shadow-md hover:bg-red-700 flex items-center gap-1"
              >
                <Plus size={16} /> New Poll
              </button>
            </div>

            {polls.length === 0 && !loading && (
              <div className="text-center py-12 text-slate-400">
                <p>No active polls right now.</p>
              </div>
            )}

            {polls.map((poll) => (
              <div key={poll.id} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
                <h3 className="font-bold text-lg text-slate-800 mb-4">{poll.question}</h3>
                <div className="space-y-3">
                  {poll.options.map((option) => {
                    const isSelected = option.votes.includes(savedName);
                    const totalVotes = getVoteCount(poll.options);
                    const percentage = totalVotes === 0 ? 0 : Math.round((option.votes.length / totalVotes) * 100);
                    
                    return (
                      <button
                        key={option.id}
                        onClick={() => handleVote(poll.id, option.id, option.votes)}
                        className={`
                          w-full relative overflow-hidden rounded-xl border-2 text-left transition-all duration-200 group
                          ${isSelected ? 'border-red-500 bg-red-50' : 'border-slate-100 bg-white hover:border-red-200'}
                        `}
                      >
                        <div 
                          className={`absolute top-0 bottom-0 left-0 transition-all duration-500 ease-out opacity-10
                            ${isSelected ? 'bg-red-500' : 'bg-slate-500'}
                          `}
                          style={{ width: `${percentage}%` }}
                        ></div>

                        <div className="relative p-3 flex items-center justify-between z-10">
                          <div className="flex items-center gap-3">
                            <div className={`
                              w-5 h-5 rounded-full flex items-center justify-center border transition-colors
                              ${isSelected ? 'bg-red-500 border-red-500' : 'border-slate-300 bg-white'}
                            `}>
                              {isSelected && <CheckCircle className="w-3.5 h-3.5 text-white" />}
                            </div>
                            <span className={`font-medium ${isSelected ? 'text-red-700' : 'text-slate-600'}`}>
                              {option.text}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                             {option.votes.length > 0 && (
                              <div className="flex -space-x-1.5">
                                {option.votes.slice(0, 3).map((v, i) => (
                                  <div key={i} className="w-6 h-6 rounded-full bg-red-100 border-2 border-white flex items-center justify-center text-[8px] font-bold text-red-600 uppercase" title={v}>
                                    {v.charAt(0)}
                                  </div>
                                ))}
                                {option.votes.length > 3 && (
                                  <div className="w-6 h-6 rounded-full bg-slate-100 border-2 border-white flex items-center justify-center text-[8px] font-bold text-slate-500">
                                    +{option.votes.length - 3}
                                  </div>
                                )}
                              </div>
                            )}
                            <span className="text-xs font-bold text-slate-400 w-8 text-right">{percentage}%</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Navigation */}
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
      </nav>

      {/* --- MODALS --- */}

      {/* Import / Settings Modal */}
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

            <div className="flex-1 overflow-y-auto space-y-4">
              <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 text-sm text-blue-800">
                <p className="font-bold mb-1">How to import from Google Sheets:</p>
                <ol className="list-decimal list-inside space-y-1 opacity-90">
                  <li>Highlight your spreadsheet cells</li>
                  <li>Copy (Ctrl+C / Cmd+C)</li>
                  <li>Paste into the box below</li>
                  <li>Hit "Process & Save"</li>
                </ol>
              </div>

              <textarea
                value={pasteData}
                onChange={(e) => setPasteData(e.target.value)}
                placeholder={`Day 1\t10:00\tArrive\nDay 1\t12:00\tLunch...`}
                className="w-full h-48 p-4 border border-slate-200 rounded-xl font-mono text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />

              {importStatus && (
                 <div className={`p-3 rounded-lg text-sm flex items-center gap-2 ${
                   importStatus.type === 'success' ? 'bg-green-100 text-green-700' : 
                   importStatus.type === 'loading' ? 'bg-blue-100 text-blue-700' : 'bg-red-100 text-red-700'
                 }`}>
                   {importStatus.type === 'loading' && <Loader2 size={16} className="animate-spin" />}
                   {importStatus.msg}
                 </div>
              )}

              <button 
                onClick={handleImport}
                disabled={!pasteData.trim() || (importStatus && importStatus.type === 'loading')}
                className="w-full bg-green-600 text-white font-bold py-3 rounded-xl shadow-lg hover:bg-green-700 flex items-center justify-center gap-2"
              >
                <Save size={18} /> Process & Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Poll Modal */}
      {isPollModalOpen && (
        <div className="absolute inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl p-6 shadow-2xl animate-in slide-in-from-bottom-10">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-slate-800">Create New Poll</h3>
              <button onClick={() => setIsPollModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={24} />
              </button>
            </div>

            <div className="bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-100 p-4 rounded-xl mb-6">
              <label className="text-xs font-bold text-purple-600 uppercase tracking-wide mb-2 block flex items-center gap-1">
                <Sparkles size={12} /> AI Magic Generator
              </label>
              <div className="flex gap-2">
                <input 
                  type="text"
                  value={pollTopic}
                  onChange={(e) => setPollTopic(e.target.value)}
                  placeholder="e.g., Dinner for Friday"
                  className="flex-1 px-3 py-2 bg-white border border-purple-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-300"
                />
                <button 
                  onClick={generatePoll}
                  disabled={isGeneratingPoll || !pollTopic.trim()}
                  className="bg-purple-600 text-white px-4 py-2 rounded-lg font-bold text-sm hover:bg-purple-700 disabled:opacity-50 transition-colors"
                >
                  {isGeneratingPoll ? <Loader2 size={16} className="animate-spin" /> : "Generate"}
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Question</label>
                <input 
                  type="text" 
                  value={newPollQuestion}
                  onChange={(e) => setNewPollQuestion(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-red-500 focus:outline-none"
                  placeholder="What should we do?"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">Options</label>
                {newPollOptions.map((opt, idx) => (
                  <input 
                    key={idx}
                    type="text" 
                    value={opt}
                    onChange={(e) => {
                      const newOpts = [...newPollOptions];
                      newOpts[idx] = e.target.value;
                      setNewPollOptions(newOpts);
                    }}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-red-500 focus:outline-none"
                    placeholder={`Option ${idx + 1}`}
                  />
                ))}
              </div>
              <button 
                onClick={createPoll}
                className="w-full bg-red-600 text-white font-bold py-3 rounded-xl shadow-lg hover:bg-red-700 mt-4"
              >
                Post Poll
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Holiday Concierge Chat Overlay */}
      {isChatOpen && (
        <div className="absolute inset-0 z-50 bg-white flex flex-col animate-in slide-in-from-right">
          <div className="bg-red-600 text-white p-4 flex justify-between items-center shadow-md">
            <div className="flex items-center gap-2">
              <div className="bg-white/20 p-2 rounded-full">
                <Bot size={20} />
              </div>
              <div>
                <h3 className="font-bold">Keenan Concierge</h3>
                <p className="text-xs text-red-100">Powered by Gemini AI ✨</p>
              </div>
            </div>
            <button onClick={() => setIsChatOpen(false)} className="text-white/80 hover:text-white">
              <X size={24} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
            {chatMessages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`
                  max-w-[80%] p-3 rounded-2xl text-sm leading-relaxed shadow-sm
                  ${msg.role === 'user' 
                    ? 'bg-red-600 text-white rounded-br-none' 
                    : 'bg-white text-slate-800 rounded-bl-none border border-slate-100'}
                `}>
                  {msg.text}
                </div>
              </div>
            ))}
            {isChatLoading && (
              <div className="flex justify-start">
                <div className="bg-white p-3 rounded-2xl rounded-bl-none shadow-sm border border-slate-100 flex gap-1">
                  <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce"></div>
                  <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce delay-75"></div>
                  <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce delay-150"></div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleChatSubmit} className="p-4 bg-white border-t border-slate-100 flex gap-2">
            <input 
              type="text" 
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about the schedule..."
              className="flex-1 px-4 py-3 bg-slate-100 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            <button 
              type="submit"
              disabled={!chatInput.trim() || isChatLoading}
              className="bg-red-600 text-white p-3 rounded-full hover:bg-red-700 disabled:opacity-50 shadow-sm"
            >
              <Send size={18} />
            </button>
          </form>
        </div>
      )}

    </div>
  );
}
