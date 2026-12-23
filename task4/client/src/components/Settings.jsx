import { useState } from 'react';
import {
  Plus,
  Trash2,
  GripVertical,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Save,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  DEFAULT_MOVES,
  validateMoves,
  buildRuleTable,
  generateRandomMoveName,
} from '../utils/gameRules.js';

export default function Settings({ moves, onSaveMoves }) {
  const [draftMoves, setDraftMoves] = useState(() => [...moves]);
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  const validation = validateMoves(draftMoves);
  const previewRules = validation.valid ? buildRuleTable(validation.moves) : [];

  const handleAddMove = () => {
    const newName = generateRandomMoveName(draftMoves);
    setDraftMoves((prev) => [...prev, newName]);
  };

  const handleRenameMove = (index, value) => {
    setDraftMoves((prev) => prev.map((m, i) => (i === index ? value : m)));
  };

  const handleDeleteMove = (index) => {
    setDraftMoves((prev) => prev.filter((_, i) => i !== index));
  };

  const reorderMove = (fromIndex, toIndex) => {
    if (
      fromIndex === null ||
      toIndex === null ||
      fromIndex === toIndex ||
      toIndex < 0 ||
      toIndex >= draftMoves.length
    ) {
      return;
    }

    setDraftMoves((prev) => {
      const updated = [...prev];
      const [movedItem] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, movedItem);
      return updated;
    });
  };

  const handleDragStart = (event, index) => {
    setDraggedIndex(index);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
  };

  const handleDragOver = (event, index) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (event, targetIndex) => {
    event.preventDefault();
    const fromIndex =
      draggedIndex !== null
        ? draggedIndex
        : Number.parseInt(event.dataTransfer.getData('text/plain'), 10);

    if (!Number.isNaN(fromIndex)) {
      reorderMove(fromIndex, targetIndex);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleResetDefault = () => {
    setDraftMoves([...DEFAULT_MOVES]);
  };

  const handleSave = () => {
    if (!validation.valid) return;
    onSaveMoves(validation.moves);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-100">
              Customize Moves &amp; Rules
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Drag and drop moves to reorder them. Move order determines who beats whom in circular order.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddMove}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-100 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 text-indigo-400" />
              Add Move
            </button>
            <button
              type="button"
              onClick={handleResetDefault}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Default
            </button>
          </div>
        </div>

        {/* Live validation status */}
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm mb-5 ${
            validation.valid
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {validation.valid ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          )}
          <span>
            {validation.valid
              ? `Valid configuration (${validation.moves.length} moves): each move beats the previous ${validation.beatsCount} in circular order.`
              : validation.error}
          </span>
        </div>

        {/* Draggable move list */}
        <div className="space-y-2.5">
          {draftMoves.map((move, index) => {
            const isDragging = draggedIndex === index;
            const isDragOver = dragOverIndex === index && draggedIndex !== index;

            return (
              <div
                key={index}
                draggable
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDragLeave={() => setDragOverIndex(null)}
                onDrop={(e) => handleDrop(e, index)}
                onDragEnd={handleDragEnd}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
                  isDragOver
                    ? 'border-indigo-500 bg-indigo-500/10'
                    : 'border-slate-800 bg-slate-950/70'
                } ${isDragging ? 'opacity-50' : 'opacity-100'}`}
              >
                <span
                  title="Drag to reorder"
                  className="cursor-grab active:cursor-grabbing text-slate-500 hover:text-slate-300 p-1"
                >
                  <GripVertical className="w-4 h-4" />
                </span>

                <span className="w-7 text-xs font-mono text-slate-500 shrink-0">
                  #{index + 1}
                </span>

                <input
                  type="text"
                  value={move}
                  maxLength={30}
                  onChange={(e) => handleRenameMove(index, e.target.value)}
                  placeholder="Move name"
                  aria-label={`Move ${index + 1} name`}
                  className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />

                {/* Accessible / touch reorder controls */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => reorderMove(index, index - 1)}
                    disabled={index === 0}
                    title="Move up"
                    aria-label={`Move ${move} up`}
                    className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => reorderMove(index, index + 1)}
                    disabled={index === draftMoves.length - 1}
                    title="Move down"
                    aria-label={`Move ${move} down`}
                    className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteMove(index)}
                    title="Delete move"
                    aria-label={`Delete ${move}`}
                    className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-rose-300 hover:border-rose-500/40 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Save footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-6 pt-5 border-t border-slate-800">
          <p className="text-xs text-slate-400">
            Count: <strong className="text-slate-200">{draftMoves.length}</strong>{' '}
            ({draftMoves.length % 2 === 0 ? 'even — invalid' : draftMoves.length < 3 ? 'too few' : 'odd — valid'})
          </p>

          <button
            type="button"
            onClick={handleSave}
            disabled={!validation.valid}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed px-5 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save &amp; Play
          </button>
        </div>
      </section>

      {/* Dynamic Rule Preview */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
        <h3 className="text-sm font-semibold text-slate-100 mb-1">
          Live Rule Preview
        </h3>
        <p className="text-xs text-slate-400 mb-4">
          Each move beats the previous floor(N / 2) moves in circular order and loses to the remaining floor(N / 2).
        </p>

        {validation.valid ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {previewRules.map((entry) => (
              <div
                key={`${entry.index}-${entry.move}`}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs"
              >
                <div className="font-semibold text-slate-100 mb-2">
                  <span className="font-mono text-slate-500 mr-1.5">#{entry.index + 1}</span>
                  {entry.move}
                </div>
                <p className="text-emerald-400">
                  Beats:{' '}
                  <span className="text-slate-200">{entry.beats.join(', ')}</span>
                </p>
                <p className="text-rose-400 mt-1">
                  Loses to:{' '}
                  <span className="text-slate-200">{entry.losesTo.join(', ')}</span>
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            Fix the configuration above to preview circular rules.
          </p>
        )}
      </section>
    </div>
  );
}
