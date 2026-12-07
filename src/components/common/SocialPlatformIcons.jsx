// src/components/common/SocialPlatformIcons.jsx
// Crisp recognizable brand logos for social mission tasks (Facebook, TikTok, YouTube, Instagram, Link).
import React from 'react';
import { ExternalLink } from 'lucide-react';

export function SocialPlatformIcon({ platform = 'link', size = 40, className = '' }) {
  const clean = String(platform || 'link').toLowerCase();

  if (clean === 'facebook') {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl bg-[#1877F2] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] shrink-0 ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[58%] h-[58%] fill-white">
          <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.87.24-1.46 1.5-1.46h1.6V4.45c-.28-.04-1.22-.12-2.32-.12-2.3 0-3.88 1.4-3.88 3.98v2.19H7.8v3h2.6V21h3.1z" />
        </svg>
      </div>
    );
  }

  if (clean === 'tiktok') {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl bg-[#111111] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] shrink-0 ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]">
          <path
            d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z"
            fill="#25F4EE"
            transform="translate(-0.7, -0.7)"
          />
          <path
            d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z"
            fill="#FE2C55"
            transform="translate(0.7, 0.7)"
          />
          <path
            d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z"
            fill="#FFFFFF"
          />
        </svg>
      </div>
    );
  }

  if (clean === 'youtube') {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl bg-[#FF0000] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] shrink-0 ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[58%] h-[58%] fill-white">
          <path d="M9.5 16.5v-9l8 4.5-8 4.5z" />
        </svg>
      </div>
    );
  }

  if (clean === 'instagram') {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] shrink-0 ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[56%] h-[56%] stroke-white fill-none" strokeWidth="2.2">
          <rect x="4" y="4" width="16" height="16" rx="4.5" />
          <circle cx="12" cy="12" r="3.6" />
          <circle cx="16.8" cy="7.2" r="1" fill="white" stroke="none" />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center justify-center rounded-2xl bg-[#FFE8C2] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] shrink-0 text-[#3D352E] ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <ExternalLink className="w-5 h-5" />
    </div>
  );
}

export default SocialPlatformIcon;
