import React, { useState, useEffect } from 'react';
import { MapPin, Utensils, Tent, Coffee, Vote, Camera, Train, Sparkles, ExternalLink, Map, Edit2, Trash2, Plus, Save, X } from 'lucide-react';

export interface Activity {
    time: string;
    title: string;
    location?: string;
    type: string;
    iconType?: string;
    icon?: React.ReactNode;
    description?: string;
    options?: {
        text: string;
        votes: string[];
    }[];
}

export interface DaySchedule {
    day: string;
    date: string;
    activities: Activity[];
}

interface ItineraryProps {
    itinerary: DaySchedule[];
    onVoteRequest: () => void;
    onOptionVote?: (dayIndex: number, activityIndex: number, optionIndex: number) => void;
    onItineraryChange?: (newItinerary: DaySchedule[]) => void;
    currentUserName?: string;
    isOptimizedView?: boolean;
    isEditable?: boolean;
}

const renderIcon = (type: string) => {
    switch (type) {
        case 'food': return <Utensils className="w-4 h-4" />;
        case 'logistics': return <Tent className="w-4 h-4" />;
        case 'social': return <Coffee className="w-4 h-4" />;
        case 'vote_required': return <Vote className="w-4 h-4 text-purple-500" />;
        case 'activity': return <Camera className="w-4 h-4" />;
        default: return <Sparkles className="w-4 h-4" />;
    }
};

const extractLinks = (text: string) => {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const match = text.match(urlRegex);
    const cleanText = text.replace(urlRegex, '').trim();

    if (!match) return { text: text, link: null, type: null };

    const link = match[0];
    let type = 'link';
    if (link.includes('booking.com')) type = 'booking';
    if (link.includes('klook.com')) type = 'klook';
    if (link.includes('tabelog.com')) type = 'tabelog';

    return { text: cleanText || "View Details", link, type };
};

export default function Itinerary({ itinerary, onVoteRequest, onOptionVote, onItineraryChange, currentUserName, isEditable = false }: ItineraryProps) {
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editForm, setEditForm] = useState<Activity | null>(null);

    const handleEditStart = (dayIdx: number, actIdx: number, activity: Activity) => {
        setEditingId(`${dayIdx}-${actIdx}`);
        setEditForm({ ...activity });
    };

    const handleSave = (dayIdx: number, actIdx: number) => {
        if (!editForm || !onItineraryChange) return;
        const newItinerary = [...itinerary];
        newItinerary[dayIdx].activities[actIdx] = editForm;
        onItineraryChange(newItinerary);
        setEditingId(null);
        setEditForm(null);
    };

    const handleDelete = (dayIdx: number, actIdx: number) => {
        if (!onItineraryChange || !confirm("Delete this activity?")) return;
        const newItinerary = [...itinerary];
        newItinerary[dayIdx].activities.splice(actIdx, 1);
        onItineraryChange(newItinerary);
    };

    const handleAddActivity = (dayIdx: number) => {
        if (!onItineraryChange) return;
        const newItinerary = [...itinerary];
        newItinerary[dayIdx].activities.push({
            time: "12:00",
            title: "New Activity",
            type: "activity",
            location: ""
        });
        onItineraryChange(newItinerary);
        // Automatically start editing the new item
        const newIdx = newItinerary[dayIdx].activities.length - 1;
        setEditingId(`${dayIdx}-${newIdx}`);
        setEditForm(newItinerary[dayIdx].activities[newIdx]);
    };

    return (
        <div className="p-4 space-y-6">
            {itinerary.map((day, dayIdx) => (
                <div key={dayIdx} className="relative pl-4 animate-in slide-in-from-bottom-2 duration-500" style={{ animationDelay: `${dayIdx * 100}ms` }}>
                    <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-red-200 rounded-full ml-1.5"></div>
                    <div className="mb-4 relative">
                        <div className="absolute -left-6 bg-red-500 border-4 border-white w-4 h-4 rounded-full shadow-sm mt-1.5 z-10"></div>
                        <h2 className="text-lg font-bold text-slate-800">{day.day}</h2>
                        <p className="text-slate-400 text-xs font-medium uppercase tracking-wide mb-3">{day.date}</p>

                        <div className="space-y-3">
                            {day.activities.map((act, actIdx) => {
                                const isEditing = editingId === `${dayIdx}-${actIdx}`;

                                if (isEditing && editForm) {
                                    return (
                                        <div key={actIdx} className="p-3 rounded-xl border-2 border-purple-400 bg-white shadow-lg space-y-3">
                                            <div className="flex gap-2">
                                                <input
                                                    type="time"
                                                    value={editForm.time}
                                                    onChange={e => setEditForm({ ...editForm, time: e.target.value })}
                                                    className="w-20 p-2 bg-slate-50 rounded-lg text-xs font-mono border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                                />
                                                <select
                                                    value={editForm.type}
                                                    onChange={e => setEditForm({ ...editForm, type: e.target.value })}
                                                    className="p-2 bg-slate-50 rounded-lg text-xs border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                                >
                                                    <option value="activity">Activity</option>
                                                    <option value="food">Food</option>
                                                    <option value="logistics">Logistics</option>
                                                    <option value="vote_required">Vote</option>
                                                </select>
                                            </div>
                                            <input
                                                type="text"
                                                value={editForm.title}
                                                onChange={e => setEditForm({ ...editForm, title: e.target.value })}
                                                placeholder="Activity Title"
                                                className="w-full p-2 bg-slate-50 rounded-lg text-sm font-bold border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                            />
                                            <div className="flex items-center gap-2">
                                                <MapPin size={14} className="text-slate-400" />
                                                <input
                                                    type="text"
                                                    value={editForm.location || ""}
                                                    onChange={e => setEditForm({ ...editForm, location: e.target.value })}
                                                    placeholder="Location (e.g. Shinjuku)"
                                                    className="flex-1 p-2 bg-slate-50 rounded-lg text-xs border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                                />
                                            </div>
                                            <div className="flex justify-end gap-2 pt-2">
                                                <button onClick={() => setEditingId(null)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg">
                                                    <X size={16} />
                                                </button>
                                                <button onClick={() => handleSave(dayIdx, actIdx)} className="p-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700">
                                                    <Save size={16} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                }

                                return (
                                    <div key={actIdx} className={`
                                        group relative p-3 rounded-xl border shadow-sm flex items-start gap-3 transition-transform active:scale-[0.98]
                                        ${act.type === 'vote_required' ? 'bg-purple-50 border-purple-100' : 'bg-white border-slate-100'}
                                    `}>
                                        <div className={`
                                            p-2 rounded-lg shrink-0
                                            ${act.type === 'vote_required' ? 'bg-purple-100 text-purple-600' : 'bg-red-50 text-red-500'}
                                        `}>
                                            {act.iconType ? renderIcon(act.iconType) : renderIcon(act.type)}
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex justify-between items-start">
                                                <h3 className={`font-semibold ${act.type === 'vote_required' ? 'text-purple-700' : 'text-slate-700'}`}>
                                                    {extractLinks(act.title).text}
                                                </h3>
                                                <span className="text-xs font-mono text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded">{act.time}</span>
                                            </div>

                                            {/* Smart Link Button */}
                                            {extractLinks(act.title).link && (
                                                <a
                                                    href={extractLinks(act.title).link!}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 mt-1 px-2 py-1 rounded-md text-[10px] font-bold bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                                                >
                                                    <ExternalLink size={10} />
                                                    {extractLinks(act.title).type === 'booking' && 'Booking.com'}
                                                    {extractLinks(act.title).type === 'klook' && 'Klook'}
                                                    {extractLinks(act.title).type === 'tabelog' && 'Tabelog'}
                                                    {extractLinks(act.title).type === 'link' && 'View Link'}
                                                </a>
                                            )}

                                            {act.location && (
                                                <div className="flex items-center gap-2 mt-1">
                                                    <p className="text-xs text-slate-500 flex items-center gap-1">
                                                        <MapPin size={10} /> {act.location}
                                                    </p>
                                                    <a
                                                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(act.title + " " + act.location)}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-[10px] text-slate-400 hover:text-red-500 flex items-center gap-0.5 transition-colors"
                                                        title="Open in Maps"
                                                    >
                                                        <Map size={10} /> Map
                                                    </a>
                                                </div>
                                            )}

                                            {/* Description / Travel Details */}
                                            {act.description && (() => {
                                                const mapLinkMatch = act.description.match(/https:\/\/www\.google\.com\/maps\/dir\/[^\s]+/);
                                                const mapLink = mapLinkMatch ? mapLinkMatch[0] : null;
                                                const cleanDescription = act.description.replace(mapLink || '', '').trim();

                                                return (
                                                    <div className="mt-2 text-xs text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100">
                                                        <div className="whitespace-pre-line mb-2">{cleanDescription}</div>
                                                        {mapLink && (
                                                            <a
                                                                href={mapLink}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-medium bg-blue-50 px-2 py-1 rounded border border-blue-100 transition-colors"
                                                            >
                                                                <Map size={14} />
                                                                View Route on Google Maps
                                                            </a>
                                                        )}
                                                    </div>
                                                );
                                            })()}

                                            {act.options && (
                                                <div className="mt-3 space-y-2">
                                                    {act.options.map((opt, optIdx) => {
                                                        const isVoted = currentUserName && (opt.votes || []).includes(currentUserName);
                                                        return (
                                                            <button
                                                                key={optIdx}
                                                                onClick={() => onOptionVote?.(dayIdx, actIdx, optIdx)}
                                                                className={`w-full text-left p-2 rounded-lg text-xs border flex items-center justify-between transition-all
                                                                    ${isVoted
                                                                        ? 'bg-purple-100 border-purple-300 text-purple-800'
                                                                        : 'bg-white border-slate-200 text-slate-600 hover:border-purple-200'
                                                                    }
                                                                `}
                                                            >
                                                                <span className="font-medium">{opt.text}</span>
                                                                <div className="flex items-center gap-1">
                                                                    {(opt.votes || []).length > 0 && (
                                                                        <span className="bg-white/50 px-1.5 rounded text-[10px] font-bold">
                                                                            {opt.votes.length}
                                                                        </span>
                                                                    )}
                                                                    {isVoted && <Vote size={12} />}
                                                                </div>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>

                                        {/* Edit Controls (Only visible if isEditable is true) */}
                                        {isEditable && (
                                            <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1 bg-white/80 backdrop-blur-sm rounded-lg p-1 shadow-sm">
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); handleEditStart(dayIdx, actIdx, act); }}
                                                    className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md"
                                                >
                                                    <Edit2 size={14} />
                                                </button>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); handleDelete(dayIdx, actIdx); }}
                                                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}

                            {isEditable && (
                                <button
                                    onClick={() => handleAddActivity(dayIdx)}
                                    className="w-full py-2 border-2 border-dashed border-slate-200 rounded-xl text-slate-400 text-xs font-bold hover:border-purple-300 hover:text-purple-500 hover:bg-purple-50 transition-all flex items-center justify-center gap-2"
                                >
                                    <Plus size={14} /> Add Activity
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            ))}

            <div className="text-center pt-8 pb-4">
                <p className="text-xs text-slate-400">Arigato gozaimasu! End of Trip.</p>
                <div className="w-1 h-8 bg-gradient-to-b from-red-200 to-transparent mx-auto mt-2"></div>
            </div>
        </div>
    );
}
