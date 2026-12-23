import {
  Hand,
  FileText,
  Scissors,
  Flame,
  Droplets,
  Wind,
  Mountain,
  Zap,
  Moon,
  Sun,
  Snowflake,
  Sparkles,
  Bug,
  Shield,
  Swords,
  Gem,
  Star,
  Crown,
  Skull,
  Anchor,
  Feather,
} from 'lucide-react';

/**
 * Picks a fitting Lucide icon based on common move names.
 * Falls back to Swords for custom names.
 */
export function getMoveIcon(moveName = '') {
  const name = moveName.trim().toLowerCase();

  if (name.includes('rock') || name.includes('stone') || name.includes('earth') || name.includes('quake') || name.includes('meteor')) return Mountain;
  if (name.includes('paper') || name.includes('scroll') || name.includes('sheet')) return FileText;
  if (name.includes('scissor') || name.includes('blade') || name.includes('shear')) return Scissors;
  if (name.includes('fire') || name.includes('flame') || name.includes('magma') || name.includes('phoenix')) return Flame;
  if (name.includes('water') || name.includes('tide') || name.includes('wave') || name.includes('sponge')) return Droplets;
  if (name.includes('air') || name.includes('wind') || name.includes('gale') || name.includes('storm')) return Wind;
  if (name.includes('light') || name.includes('solar') || name.includes('sun')) return Sun;
  if (name.includes('shadow') || name.includes('lunar') || name.includes('moon') || name.includes('void')) return Moon;
  if (name.includes('lightning') || name.includes('spark') || name.includes('plasma') || name.includes('thunder')) return Zap;
  if (name.includes('ice') || name.includes('frost') || name.includes('snow')) return Snowflake;
  if (name.includes('lizard') || name.includes('venom') || name.includes('viper') || name.includes('bug')) return Bug;
  if (name.includes('spock') || name.includes('hand')) return Hand;
  if (name.includes('shield') || name.includes('aegis') || name.includes('guard')) return Shield;
  if (name.includes('crystal') || name.includes('prism') || name.includes('gem')) return Gem;
  if (name.includes('nova') || name.includes('star')) return Star;
  if (name.includes('titan') || name.includes('crown') || name.includes('dragon')) return Crown;
  if (name.includes('ghost') || name.includes('skull')) return Skull;
  if (name.includes('metal') || name.includes('iron') || name.includes('anchor')) return Anchor;
  if (name.includes('eagle') || name.includes('feather')) return Feather;
  if (name.includes('magic') || name.includes('echo')) return Sparkles;

  return Swords;
}

export default function MoveButton({
  move,
  index,
  onClick,
  disabled = false,
  selected = false,
  variant = 'default', // 'default' | 'player' | 'computer' | 'win' | 'lose'
  compact = false,
}) {
  const Icon = getMoveIcon(move);

  const variantClasses = {
    default:
      'border-slate-800 bg-slate-900/90 hover:border-indigo-500/70 hover:bg-slate-800/90 text-slate-100',
    player: 'border-indigo-500 bg-indigo-500/15 text-indigo-100',
    computer: 'border-slate-600 bg-slate-800/80 text-slate-100',
    win: 'border-emerald-500/70 bg-emerald-500/15 text-emerald-100',
    lose: 'border-rose-500/60 bg-rose-500/15 text-rose-100',
  };

  const iconBgClasses = {
    default: 'bg-slate-800 text-indigo-400 group-hover:bg-indigo-500/20 group-hover:text-indigo-300',
    player: 'bg-indigo-500/25 text-indigo-300',
    computer: 'bg-slate-700 text-slate-200',
    win: 'bg-emerald-500/25 text-emerald-300',
    lose: 'bg-rose-500/25 text-rose-300',
  };

  const baseClass = `group relative flex flex-col items-center justify-center rounded-2xl border transition-colors ${
    compact ? 'p-4 gap-2' : 'p-5 gap-3'
  } ${variantClasses[variant] || variantClasses.default} ${
    selected ? 'ring-2 ring-indigo-500/60' : ''
  } ${
    disabled
      ? 'cursor-default opacity-90'
      : 'cursor-pointer active:scale-[0.98]'
  }`;

  const content = (
    <>
      {typeof index === 'number' && (
        <span className="absolute top-2.5 left-2.5 text-[11px] font-mono text-slate-500">
          #{index + 1}
        </span>
      )}
      <div
        className={`flex items-center justify-center rounded-xl transition-colors ${
          compact ? 'w-11 h-11' : 'w-14 h-14'
        } ${iconBgClasses[variant] || iconBgClasses.default}`}
      >
        <Icon className={compact ? 'w-5 h-5' : 'w-7 h-7'} />
      </div>
      <span className={`font-semibold tracking-tight text-center break-words max-w-full ${compact ? 'text-sm' : 'text-base'}`}>
        {move}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={() => onClick(move)}
        disabled={disabled}
        className={baseClass}
      >
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
