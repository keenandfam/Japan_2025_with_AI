import React, { useState, useRef, useEffect } from 'react';
import { Send, X, Bot, User, Sparkles, Loader2 } from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DaySchedule } from './Itinerary';

interface ChatProps {
    isOpen: boolean;
    onClose: () => void;
    itinerary: DaySchedule[];
    appId?: string;
    onItineraryUpdate?: (dayIndex: number, newActivities: any[]) => void;
}

export default function Chat({ isOpen, onClose, itinerary, appId, onItineraryUpdate }: ChatProps) {
    const [chatMessages, setChatMessages] = useState([
        { role: 'model', text: "Konnichiwa! I'm your Japan Trip Concierge. Ask me about the schedule or for sushi recommendations!" }
    ]);
    const [chatInput, setChatInput] = useState("");
    const [isChatLoading, setIsChatLoading] = useState(false);
    const chatEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [chatMessages, isOpen]);

    const handleChatSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!chatInput.trim()) return;
        const userMsg = { role: 'user', text: chatInput };
        setChatMessages(prev => [...prev, userMsg]);
        setChatInput("");
        setIsChatLoading(true);

        try {
            const response = await fetch('/api/gemini', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prompt: chatInput, itineraryContext: itinerary })
            });

            const data = await response.json();
            let aiText = data.text;

            // Check for JSON command
            try {
                const jsonMatch = aiText.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    const command = JSON.parse(jsonMatch[0]);
                    if (command.type === 'UPDATE_ITINERARY' && onItineraryUpdate) {
                        onItineraryUpdate(command.dayIndex, command.activities);
                        aiText = aiText.replace(jsonMatch[0], '').trim() || "I've updated the plan for you!";
                    }
                }
            } catch (e) {
                console.error("Failed to parse AI command", e);
            }

            setChatMessages(prev => [...prev, { role: 'model', text: aiText || "I'm having trouble connecting to the Japan mainframe!" }]);
        } catch (e) {
            setChatMessages(prev => [...prev, { role: 'model', text: "Oops, something went wrong." }]);
        }

        setIsChatLoading(false);
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center pointer-events-auto">
            <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl shadow-2xl h-[80vh] sm:h-[600px] flex flex-col animate-in slide-in-from-bottom-10">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-red-50 rounded-t-2xl">
                    <div className="flex items-center gap-2">
                        <div className="bg-red-100 p-2 rounded-full">
                            <Bot className="text-red-600" size={20} />
                        </div>
                        <div>
                            <h3 className="font-bold text-slate-800">Japan Concierge</h3>
                            <p className="text-xs text-slate-500">Powered by Gemini</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
                        <X size={24} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
                    {chatMessages.map((msg, idx) => (
                        <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`
                                max-w-[80%] p-3 rounded-2xl text-sm
                                ${msg.role === 'user'
                                    ? 'bg-red-600 text-white rounded-br-none'
                                    : 'bg-white text-slate-700 shadow-sm border border-slate-100 rounded-bl-none'}
                            `}>
                                {msg.text}
                            </div>
                        </div>
                    ))}
                    {isChatLoading && (
                        <div className="flex justify-start">
                            <div className="bg-white p-3 rounded-2xl rounded-bl-none shadow-sm border border-slate-100">
                                <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                            </div>
                        </div>
                    )}
                    <div ref={chatEndRef} />
                </div>

                <form onSubmit={handleChatSubmit} className="p-4 bg-white border-t border-slate-100">
                    <div className="relative">
                        <input
                            type="text"
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder="Ask about sushi or schedules..."
                            className="w-full pl-4 pr-12 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white transition-all"
                        />
                        <button
                            type="submit"
                            disabled={!chatInput.trim() || isChatLoading}
                            className="absolute right-2 top-2 p-1.5 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
                        >
                            <Send size={18} />
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
