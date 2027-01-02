type IconProps = { size?: number; strokeWidth?: number; className?: string };

const base = (size: number, strokeWidth: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className,
  "aria-hidden": true,
});

export const ClockIcon = ({ size = 14, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <circle cx="12" cy="12" r="9" />
    <polyline points="12 7 12 12 15 14" />
  </svg>
);

export const PeopleIcon = ({ size = 14, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0113 0" />
    <path d="M16 4.5a3.5 3.5 0 010 7" />
    <path d="M17.5 13.5a6 6 0 014 6.5" />
  </svg>
);

export const PlusIcon = ({ size = 18, strokeWidth = 2.5, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

export const CheckIcon = ({ size = 18, strokeWidth = 3, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <polyline points="4 12.5 9.5 18 20 6.5" />
  </svg>
);

export const CloseIcon = ({ size = 18, strokeWidth = 2.5, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const ShuffleIcon = ({ size = 18, strokeWidth = 2, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M3 7h3.5c5 0 6 10 11 10H21" />
    <path d="M3 17h3.5c1.6 0 2.8-1 3.8-2.4M13.7 9.4C14.7 8 15.9 7 17.5 7H21" />
    <polyline points="18 4 21 7 18 10" />
    <polyline points="18 14 21 17 18 20" />
  </svg>
);

export const SearchIcon = ({ size = 18, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <circle cx="11" cy="11" r="7" />
    <line x1="20" y1="20" x2="16.5" y2="16.5" />
  </svg>
);

export const BasketIcon = ({ size = 18, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M3 10h18l-1.6 9.2a2 2 0 01-2 1.8H6.6a2 2 0 01-2-1.8L3 10z" />
    <path d="M8 10l3-6M16 10l-3-6" />
    <line x1="9.5" y1="14" x2="9.5" y2="17" />
    <line x1="14.5" y1="14" x2="14.5" y2="17" />
  </svg>
);

export const CameraIcon = ({ size = 18, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M4 8h3l2-3h6l2 3h3a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" />
    <circle cx="12" cy="13.5" r="3.5" />
  </svg>
);

export const LinkIcon = ({ size = 16, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
  </svg>
);

export const TrashIcon = ({ size = 16, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
    <path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" />
  </svg>
);

export const SparkIcon = ({ size = 18, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
    <path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
  </svg>
);

export const PotIcon = ({ size = 40, strokeWidth = 2, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M4 10h16v6a4 4 0 01-4 4H8a4 4 0 01-4-4v-6z" />
    <path d="M2 10h20" />
    <path d="M9 6c0-1.5 1-1.5 1-3M14 6c0-1.5 1-1.5 1-3" />
  </svg>
);

export const BackIcon = ({ size = 18, strokeWidth = 2.5, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="11 6 5 12 11 18" />
  </svg>
);

export const CalendarPlusIcon = ({ size = 18, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <rect x="3" y="5" width="18" height="16" rx="3" />
    <path d="M3 10h18M8 3v4M16 3v4" />
    <path d="M12 13v5M9.5 15.5h5" />
  </svg>
);

export const CalendarCheckIcon = ({ size = 18, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <rect x="3" y="5" width="18" height="16" rx="3" />
    <path d="M3 10h18M8 3v4M16 3v4" />
    <polyline points="9 15.5 11.2 17.5 15.5 13" />
  </svg>
);

export const FlameIcon = ({ size = 18, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <path d="M12 3c1 3 4 4.5 4 8.5a4 4 0 01-8 0c0-1.5.5-2.5 1.5-3.5 0 1.5.5 2.5 1.5 3 0-3 .5-5.5 1-8z" />
    <path d="M7.5 9.5C6 11 5 12.8 5 15a7 7 0 0014 0c0-2.2-1-4-2.5-5.5" />
  </svg>
);

export const TimerIcon = ({ size = 16, strokeWidth = 2.25, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <circle cx="12" cy="13.5" r="7.5" />
    <path d="M12 9.5v4l2.5 1.5M9.5 2.5h5M12 2.5V6" />
  </svg>
);

export const PauseIcon = ({ size = 16, strokeWidth = 2.5, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <line x1="9" y1="6" x2="9" y2="18" />
    <line x1="15" y1="6" x2="15" y2="18" />
  </svg>
);

export const PlayIcon = ({ size = 16, strokeWidth = 2.5, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <polygon points="7 5 19 12 7 19" />
  </svg>
);

export const ChevronRightIcon = ({ size = 18, strokeWidth = 2.5, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <polyline points="9 6 15 12 9 18" />
  </svg>
);

export const ChevronLeftIcon = ({ size = 18, strokeWidth = 2.5, className }: IconProps) => (
  <svg {...base(size, strokeWidth, className)}>
    <polyline points="15 6 9 12 15 18" />
  </svg>
);
