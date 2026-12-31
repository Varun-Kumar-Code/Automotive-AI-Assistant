import { useState } from "react";

/**
 * Plays a looping muted background video from /bg-video.mp4.
 * If no video file is present yet, gracefully displays an animated
 * midnight-sky cloud live wallpaper so the glassmorphism shines immediately.
 */
export function LiveBackground() {
  const [videoAvailable, setVideoAvailable] = useState(true);

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#132247]">
      {/* Animated ambient wallpaper fallback (also visible behind transparent/loading video) */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0e1a3a] via-[#1a2e5c] to-[#28437a]" />
      <div className="live-orb-a absolute -top-24 -left-24 h-[520px] w-[520px] rounded-full bg-sky-500/20 blur-[110px]" />
      <div className="live-orb-b absolute -right-24 top-1/4 h-[460px] w-[460px] rounded-full bg-indigo-400/20 blur-[110px]" />

      {/* Soft drifting cloud banks at the bottom matching the reference wallpaper */}
      <div className="live-cloud absolute -bottom-24 left-[-10%] right-[-10%] h-72 rounded-[100%] bg-slate-200/35 blur-3xl" />
      <div className="live-cloud absolute -bottom-28 left-[18%] h-64 w-[55%] rounded-[100%] bg-white/40 blur-2xl" />
      <div className="live-orb-a absolute -bottom-20 right-[-8%] h-60 w-[45%] rounded-[100%] bg-sky-100/30 blur-3xl" />

      {videoAvailable && (
        <video
          autoPlay
          loop
          muted
          playsInline
          onError={() => setVideoAvailable(false)}
          className="absolute inset-0 h-full w-full object-cover opacity-90"
          src="/bg-video.mp4"
        />
      )}

      {/* Subtle tint for high contrast under the frosted glass shell */}
      <div className="absolute inset-0 bg-[#0b1736]/20" />
    </div>
  );
}
