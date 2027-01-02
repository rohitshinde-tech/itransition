import { Circle, MousePointer2, Pencil, Square, Trash2 } from 'lucide-react';

const TOOLS = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: MousePointer2, hint: 'Select & move shapes' },
  { id: 'pencil', label: 'Pencil', shortcut: 'P', icon: Pencil, hint: 'Freehand drawing' },
  { id: 'rectangle', label: 'Rectangle', shortcut: 'R', icon: Square, hint: 'Draw a rectangle' },
  { id: 'circle', label: 'Circle', shortcut: 'C', icon: Circle, hint: 'Draw a circle or oval' },
];

const COLOR_SWATCHES = [
  '#0f172a',
  '#4f46e5',
  '#2563eb',
  '#059669',
  '#eab308',
  '#ea580c',
  '#dc2626',
  '#9333ea',
];

const BRUSH_PRESETS = [2, 4, 8, 14];

export function Toolbar({
  activeTool,
  onSelectTool,
  color,
  onColorChange,
  brushSize,
  onBrushSizeChange,
  selectedElement,
  currentUserId,
  onModifySelected,
  onDeleteSelected,
  disabled,
}) {
  const activeToolMeta = TOOLS.find((t) => t.id === activeTool) || TOOLS[1];
  const canDeleteSelected = selectedElement && selectedElement.ownerId === currentUserId;

  const handleColorPick = (nextColor) => {
    onColorChange(nextColor);
    if (
      activeTool === 'select' &&
      selectedElement &&
      selectedElement.color?.toLowerCase() !== nextColor.toLowerCase()
    ) {
      onModifySelected?.({ color: nextColor });
    }
  };

  const handleBrushPreset = (size) => {
    onBrushSizeChange(size);
    if (
      activeTool === 'select' &&
      selectedElement &&
      Number(selectedElement.brushSize) !== Number(size)
    ) {
      onModifySelected?.({ brushSize: size });
    }
  };

  return (
    <div className="shrink-0 bg-white border-b border-slate-200 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 z-20">
      {/* Drawing Tools */}
      <div className="flex items-center gap-1" role="toolbar" aria-label="Drawing tools">
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelectTool(tool.id)}
              title={`${tool.hint} (${tool.shortcut})`}
              aria-pressed={isActive}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-xs shadow-indigo-600/25'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{tool.label}</span>
            </button>
          );
        })}

        {selectedElement && (
          <>
            <div className="h-5 w-px bg-slate-200 mx-1" />
            <button
              type="button"
              disabled={disabled || !canDeleteSelected}
              onClick={onDeleteSelected}
              title={
                canDeleteSelected
                  ? 'Delete selected element (Delete)'
                  : `Owned by ${selectedElement.ownerName} — you can only delete your own elements`
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 hover:border-red-200 disabled:opacity-40 disabled:text-slate-400 disabled:hover:bg-white disabled:hover:border-slate-200 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Delete</span>
            </button>
          </>
        )}
      </div>

      {/* Color & Brush Controls */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* Color picker */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-500 hidden lg:inline mr-0.5">
            Color
          </span>
          <div className="flex items-center gap-1">
            {COLOR_SWATCHES.map((swatch) => {
              const selected = color.toLowerCase() === swatch.toLowerCase();
              return (
                <button
                  key={swatch}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleColorPick(swatch)}
                  title={`Color ${swatch}`}
                  aria-label={`Select color ${swatch}`}
                  className={`h-5 w-5 rounded-full transition-transform cursor-pointer disabled:opacity-50 ${
                    selected
                      ? 'ring-2 ring-indigo-500 ring-offset-2 scale-105'
                      : 'ring-1 ring-black/10 hover:scale-110'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              );
            })}

            <label
              className="relative h-6 w-6 rounded-full border border-slate-300 bg-white flex items-center justify-center cursor-pointer ml-1 overflow-hidden shadow-xs hover:border-slate-400"
              title="Pick custom color"
            >
              <input
                type="color"
                value={color}
                disabled={disabled}
                onChange={(e) => onColorChange(e.target.value)}
                onBlur={(e) => {
                  const nextColor = e.target.value;
                  if (
                    activeTool === 'select' &&
                    selectedElement &&
                    selectedElement.color?.toLowerCase() !== nextColor.toLowerCase()
                  ) {
                    onModifySelected?.({ color: nextColor });
                  }
                }}
                className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                aria-label="Custom color picker"
              />
              <span
                className="h-4 w-4 rounded-full border border-black/10"
                style={{ backgroundColor: color }}
              />
            </label>
          </div>
        </div>

        <div className="h-5 w-px bg-slate-200 hidden sm:block" />

        {/* Brush size selector */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-slate-500 hidden lg:inline">Brush</span>

          <div className="hidden sm:flex items-center gap-1">
            {BRUSH_PRESETS.map((size) => {
              const selected = Math.round(brushSize) === size;
              return (
                <button
                  key={size}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleBrushPreset(size)}
                  title={`${size}px brush`}
                  className={`h-6 w-6 rounded-md flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                    selected
                      ? 'bg-indigo-50 ring-1 ring-indigo-300'
                      : 'hover:bg-slate-100'
                  }`}
                >
                  <span
                    className="rounded-full"
                    style={{
                      width: `${Math.max(3, Math.min(size, 14))}px`,
                      height: `${Math.max(3, Math.min(size, 14))}px`,
                      backgroundColor: selected ? '#4f46e5' : '#475569',
                    }}
                  />
                </button>
              );
            })}
          </div>

          <input
            type="range"
            min={1}
            max={28}
            step={1}
            value={brushSize}
            disabled={disabled}
            onChange={(e) => onBrushSizeChange(Number(e.target.value))}
            onPointerUp={(e) => {
              const size = Number(e.target.value);
              if (
                activeTool === 'select' &&
                selectedElement &&
                Number(selectedElement.brushSize) !== size
              ) {
                onModifySelected?.({ brushSize: size });
              }
            }}
            onKeyUp={(e) => {
              const size = Number(e.target.value);
              if (
                activeTool === 'select' &&
                selectedElement &&
                Number(selectedElement.brushSize) !== size
              ) {
                onModifySelected?.({ brushSize: size });
              }
            }}
            className="w-20 accent-indigo-600 cursor-pointer disabled:opacity-50"
            aria-label="Brush size"
          />

          <span className="text-[11px] font-medium tabular-nums text-slate-600 w-7 text-right">
            {brushSize}px
          </span>
        </div>

        <div className="h-5 w-px bg-slate-200 hidden xl:block" />

        {/* Current tool indicator */}
        <div className="hidden xl:flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
          <span className="text-slate-400">Tool:</span>
          <span className="text-slate-800">{activeToolMeta.label}</span>
        </div>
      </div>
    </div>
  );
}
