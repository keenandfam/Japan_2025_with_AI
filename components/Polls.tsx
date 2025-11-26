import React, { useState } from 'react';
import { Plus, CheckCircle, Loader2, Sparkles, X } from 'lucide-react';
import { doc, updateDoc, collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface PollOption {
    id: string;
    text: string;
    votes: string[];
}

export interface Poll {
    id: string;
    question: string;
    options: PollOption[];
}

interface PollsProps {
    polls: Poll[];
    savedName: string;
    appId: string;
}

export default function Polls({ polls, savedName, appId }: PollsProps) {
    const [isPollModalOpen, setIsPollModalOpen] = useState(false);
    const [pollTopic, setPollTopic] = useState("");
    const [isGeneratingPoll, setIsGeneratingPoll] = useState(false);
    const [newPollQuestion, setNewPollQuestion] = useState("");
    const [newPollOptions, setNewPollOptions] = useState(["", "", ""]);

    const getVoteCount = (options: PollOption[]) => options.reduce((acc, curr) => acc + curr.votes.length, 0);

    const handleVote = async (pollId: string, optionId: string, currentVotes: string[]) => {
        if (!savedName) return alert("Please enter your name first!");
        if (!db) return alert("Database not connected (Missing API Keys)");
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
        try {
            const response = await fetch('/api/gemini', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt: `Create a fun poll about: ${pollTopic}`,
                    systemInstruction: "You are a fun party planner. Generate a single JSON object with a 'question' string and an 'options' array of 3 strings based on the user's topic."
                })
            });
            const result = await response.json();
            if (result) {
                setNewPollQuestion(result.question || "");
                if (Array.isArray(result.options)) setNewPollOptions(result.options.slice(0, 3));
            }
        } catch (e) {
            console.error(e);
        }
        setIsGeneratingPoll(false);
    };

    const createPoll = async () => {
        if (!newPollQuestion.trim()) return alert("Please fill in question");
        if (!db) return alert("Database not connected (Missing API Keys)");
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

    return (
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

            {polls.length === 0 && (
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

            {/* Create Poll Modal */}
            {isPollModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center">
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
        </div>
    );
}
