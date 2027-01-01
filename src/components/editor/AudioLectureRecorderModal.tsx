"use client";
import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Play, Pause, Bookmark, Trash2, Download, X } from "lucide-react";
import {
  createManagedObjectUrl,
  revokeBlobUrlsByScope,
  revokeManagedObjectUrl,
} from "@/lib/perf/memoryManager";

const AUDIO_BLOB_SCOPE = "audio-lecture-recorder";

interface AudioMarker {
  id: string;
  timeSec: number;
  label: string;
}

interface SavedRecording {
  id: string;
  title: string;
  url: string;
  durationSec: number;
  createdAt: string;
  markers: AudioMarker[];
}

interface AudioLectureRecorderModalProps {
  open: boolean;
  onClose: () => void;
}

function fmtTime(sec: number) {
  const m = Math.floor(sec / 60).toString().padStart(2, "0");
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export function AudioLectureRecorderModal({ open, onClose }: AudioLectureRecorderModalProps) {
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [markerInput, setMarkerInput] = useState("");
  const [currentMarkers, setCurrentMarkers] = useState<AudioMarker[]>([]);
  const [recordings, setRecordings] = useState<SavedRecording[]>([]);
  const [statusMsg, setStatusMsg] = useState("");
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (activeStreamRef.current) {
        activeStreamRef.current.getTracks().forEach((tr) => tr.stop());
        activeStreamRef.current = null;
      }
      revokeBlobUrlsByScope(AUDIO_BLOB_SCOPE);
    };
  }, []);

  useEffect(() => {
    if (!recording || paused) return;
    const t = setInterval(() => setElapsed((prev) => prev + 1), 1000);
    return () => clearInterval(t);
  }, [recording, paused]);

  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      activeStreamRef.current = stream;
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const url = createManagedObjectUrl(blob, AUDIO_BLOB_SCOPE);
        chunksRef.current = [];
        setRecordings((prev) => [
          {
            id: String(Date.now()),
            title: `محاضرة صوتية #${prev.length + 1}`,
            url,
            durationSec: elapsed,
            createdAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            markers: currentMarkers,
          },
          ...prev,
        ]);
        stream.getTracks().forEach((tr) => tr.stop());
        if (activeStreamRef.current === stream) {
          activeStreamRef.current = null;
        }
      };
      mediaRecRef.current = mr;
      mr.start();
      setElapsed(0);
      setCurrentMarkers([]);
      setRecording(true);
      setPaused(false);
      setStatusMsg("جاري تسجيل المحاضرة...");
    } catch {
      setStatusMsg("تعذّر الوصول للميكروفون — يرجى السماح بإذن الصوت.");
    }
  };

  const stopRec = () => {
    if (mediaRecRef.current && recording) {
      mediaRecRef.current.stop();
      setRecording(false);
      setPaused(false);
      setStatusMsg("تم حفظ التسجيل الصوتي وعلاماته الزمنية!");
    }
  };

  const addMarker = () => {
    const label = markerInput.trim() || `نقطة مهمة عند ${fmtTime(elapsed)}`;
    setCurrentMarkers((prev) => [...prev, { id: String(Date.now()), timeSec: elapsed, label }]);
    setMarkerInput("");
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[120] bg-black/75 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-3xl bg-[#0e111a] border border-white/15 p-5 text-white shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Mic className="w-6 h-6 text-rose-400" />
            <div>
              <h3 className="font-bold text-base">مسجل المحاضرات الصوتي المتزامن</h3>
              <p className="text-xs text-slate-400">سجّل المحاضرة وأضف علامات زمنية للقفز السريع</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/5 hover:bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="rounded-2xl bg-black/50 border border-white/10 p-4 flex flex-col items-center gap-3">
          <div className={`text-3xl font-mono font-black tracking-wider ${recording ? "text-rose-400" : "text-white"}`}>{fmtTime(elapsed)}</div>
          <div className="flex items-center gap-2.5">
            {!recording ? (
              <button type="button" onClick={startRec} className="px-4 py-2 rounded-2xl text-xs font-bold bg-rose-600 hover:bg-rose-500 flex items-center gap-1.5"><Mic className="w-4 h-4" /> بدء التسجيل</button>
            ) : (
              <>
                <button type="button" onClick={() => { if (!mediaRecRef.current) return; if (paused) { mediaRecRef.current.resume(); setPaused(false); } else { mediaRecRef.current.pause(); setPaused(true); } }} className="px-3.5 py-2 rounded-2xl text-xs font-bold bg-amber-600 hover:bg-amber-500 flex items-center gap-1.5">{paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />} {paused ? "استئناف" : "إيقاف مؤقت"}</button>
                <button type="button" onClick={stopRec} className="px-4 py-2 rounded-2xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 flex items-center gap-1.5"><Square className="w-4 h-4" /> حفظ وإيقاف</button>
              </>
            )}
          </div>
          {recording && (
            <div className="w-full flex gap-2 pt-2">
              <input type="text" value={markerInput} onChange={(e) => setMarkerInput(e.target.value)} placeholder="عنوان النقطة المهمة..." className="flex-1 px-3 py-1.5 rounded-xl bg-white/5 border border-white/15 text-xs text-white" />
              <button type="button" onClick={addMarker} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-500 flex items-center gap-1"><Bookmark className="w-3.5 h-3.5" /> علامة ({fmtTime(elapsed)})</button>
            </div>
          )}
        </div>
        {statusMsg && <p className="text-xs text-violet-300 text-center">{statusMsg}</p>}
        <audio ref={audioPlayerRef} controls className="w-full h-9" />
        <div className="space-y-2.5">
          {recordings.map((rec) => (
            <div key={rec.id} className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold">{rec.title} ({fmtTime(rec.durationSec)})</div>
                  <div className="text-[11px] text-slate-400">{rec.createdAt}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => { if (audioPlayerRef.current) { audioPlayerRef.current.src = rec.url; audioPlayerRef.current.play(); } }} className="px-2.5 py-1 rounded-lg bg-violet-600 text-xs font-bold">تشغيل</button>
                  <a href={rec.url} download={`${rec.title}.webm`} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"><Download className="w-3.5 h-3.5" /></a>
                  <button
                    type="button"
                    onClick={() => {
                      revokeManagedObjectUrl(rec.url);
                      if (audioPlayerRef.current && audioPlayerRef.current.src === rec.url) {
                        audioPlayerRef.current.pause();
                        audioPlayerRef.current.removeAttribute("src");
                        audioPlayerRef.current.load();
                      }
                      setRecordings((prev) => prev.filter((x) => x.id !== rec.id));
                    }}
                    className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {rec.markers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {rec.markers.map((mk) => (
                    <button key={mk.id} type="button" onClick={() => { if (audioPlayerRef.current) { audioPlayerRef.current.src = rec.url; audioPlayerRef.current.currentTime = mk.timeSec; audioPlayerRef.current.play(); } }} className="px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-200 text-[11px] font-bold">📌 {fmtTime(mk.timeSec)} - {mk.label}</button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
