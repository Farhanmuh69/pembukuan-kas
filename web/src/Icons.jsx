const P = {
  cloudDone: <path d="M17.5 19H7a4 4 0 0 1-.8-7.92A5.5 5.5 0 0 1 16.9 9.5a3.5 3.5 0 0 1 .6 9.5ZM9.5 13.5l2 2 4-4" />,
  cloudOff: <><path d="M2 2l20 20" /><path d="M5.78 5.78A5.5 5.5 0 0 0 6.2 11.08 4 4 0 0 0 7 19h10.5c.73 0 1.41-.2 2-.55" /><path d="M10.18 5.18A5.5 5.5 0 0 1 16.9 9.5a3.5 3.5 0 0 1 3.41 4.41" /></>,
  smartphone: <><rect x="6" y="2" width="12" height="20" rx="2" /><line x1="12" y1="18" x2="12.01" y2="18" /></>,
  alert: <><circle cx="12" cy="12" r="9" /><line x1="12" y1="8" x2="12" y2="12.5" /><line x1="12" y1="16" x2="12.01" y2="16" /></>,
  cash: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></>,
  qr: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M20 20h-3M14 20h.01M17 17h4" /></>,
  bike: <><circle cx="6.5" cy="17" r="3" /><circle cx="17.5" cy="17" r="3" /><path d="M6.5 17 10 10h4l3.5 7M9 10h3M14 7h2.5l1 3" /></>,
  pos: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M7 10V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v5" /><line x1="8" y1="14" x2="8.01" y2="14" /><line x1="12" y1="14" x2="12.01" y2="14" /><line x1="16" y1="14" x2="16.01" y2="14" /><line x1="8" y1="17.5" x2="16" y2="17.5" /></>,
  receipt: <><path d="M6 3h12v18l-2.5-1.6L13 21l-1-1-1 1-2.5-1.6L6 21V3z" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="9" y1="12" x2="15" y2="12" /><line x1="9" y1="16" x2="12" y2="16" /></>,
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  box: <><path d="M21 8.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8.5" /><path d="M2 4h20v4.5H2z" /><line x1="10" y1="13" x2="14" y2="13" /></>,
  store: <><path d="M3 9l1.5-5h15L21 9" /><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8" /><path d="M10 21v-5h4v5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  addBranch: <><path d="M3 21h12M5 21V7l5-3 5 3v14" /><path d="M9 12h2M9 16h2" /><path d="M19 8v6M16 11h6" /></>,
  addUser: <><circle cx="9" cy="8" r="4" /><path d="M2 20a7 7 0 0 1 14 0" /><path d="M19 8v6M16 11h6" /></>,
  addProduct: <><circle cx="10" cy="13" r="6" /><circle cx="10" cy="13" r="2" /><path d="M19 4v6M16 7h6" /></>,
  wallet: <><path d="M20 7H5a2 2 0 0 1 0-4h13v4" /><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" /><path d="M21 11h-4a2 2 0 0 0 0 4h4v-4z" /></>,
  download: <><path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M4 20h16" /></>,
  refresh: <><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" /><path d="M21 3v5h-5" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><line x1="21" y1="12" x2="9" y2="12" /></>,
  donut: <><circle cx="12" cy="12" r="9" stroke-width="2.4" /><circle cx="12" cy="12" r="3" stroke-width="2" /><path d="M8.5 6.5h.01M15.5 7h.01M17.5 13h.01M8 16.5h.01" stroke-width="2.4" /></>,
  panel: <><rect x="3" y="4" width="18" height="16" rx="2" /><line x1="9" y1="4" x2="9" y2="20" /></>,
  key: <><circle cx="7.5" cy="15.5" r="4.5" /><path d="M10.8 12.2 21 2" /><path d="M17 6l3 3" /><path d="M14.5 8.5 17 11" /></>,
};

export function Icon({ name, size = 20, className = '' }) {
  return (
    <svg
      class={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {P[name]}
    </svg>
  );
}
