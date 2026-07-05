import React from "react";

export function RiskoraLogo({ size = 44 }) {
  const id = React.useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      xmlns="http://www.w3.org/2000/svg"
      data-testid="riskora-logo"
      aria-label="Riskora logo"
    >
      <defs>
        <linearGradient id={`grad-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#A78BFA" />
          <stop offset="60%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#6D28D9" />
        </linearGradient>
        <linearGradient id={`glow-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F5F3FF" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#DDD6FE" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      <g transform="translate(24 24) rotate(45) translate(-14 -14)">
        <rect x="0" y="0" width="28" height="28" rx="7" fill={`url(#grad-${id})`} />
        <rect x="0" y="0" width="28" height="28" rx="7" fill="none" stroke="#EDE9FE" strokeOpacity="0.35" />
      </g>
      <path
        d="M18 15h8.5c3.2 0 5.5 2.1 5.5 5.1 0 2.4-1.4 4.2-3.6 4.9L32.5 32H28.6l-3.7-6.4H21V32h-3V15zm3 2.8v5.1h5.1c1.7 0 2.8-1 2.8-2.55 0-1.55-1.1-2.55-2.8-2.55H21z"
        fill={`url(#glow-${id})`}
      />
      <circle cx="32.5" cy="14.5" r="2.2" fill="#F5F3FF" />
      <circle cx="32.5" cy="14.5" r="2.2" fill="#C4B5FD" fillOpacity="0.4" />
    </svg>
  );
}

export function Brand({ size = "md", showTagline = true, testidPrefix = "brand" }) {
  const sizes = {
    sm: { logo: 32, name: "text-xl", tag: "text-[10px]" },
    md: { logo: 44, name: "text-3xl", tag: "text-xs" },
    lg: { logo: 56, name: "text-4xl sm:text-5xl", tag: "text-sm" },
  };
  const s = sizes[size] || sizes.md;
  return (
    <div className="flex items-center gap-3" data-testid={`${testidPrefix}-wrap`}>
      <RiskoraLogo size={s.logo} />
      <div className="flex flex-col leading-none">
        <span
          className={`font-brand font-bold text-white ${s.name}`}
          data-testid={`${testidPrefix}-name`}
        >
          Riskora
        </span>
        {showTagline && (
          <span
            className={`font-tagline text-violet-300/80 mt-1 ${s.tag}`}
            data-testid={`${testidPrefix}-tagline`}
          >
            Secure Every Agreement.
          </span>
        )}
      </div>
    </div>
  );
}
