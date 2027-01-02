export function Logo({ size = 'md' }) {
  const iconSize = size === 'lg' ? 'h-10 w-10 rounded-xl' : 'h-8 w-8 rounded-lg';
  const svgSize = size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';
  const textSize = size === 'lg' ? 'text-2xl' : 'text-base';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconSize} bg-indigo-600 text-white flex items-center justify-center shadow-sm shadow-indigo-600/20`}
      >
        <svg
          className={svgSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 19l7-7 3 3-7 7-3-3z" />
          <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
          <path d="M2 2l7.586 7.586" />
          <circle cx="11" cy="11" r="2" />
        </svg>
      </div>
      <span className={`${textSize} font-semibold tracking-tight text-slate-900`}>
        Sketch<span className="text-indigo-600">Sync</span>
      </span>
    </div>
  );
}
