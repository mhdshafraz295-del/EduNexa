import React, { useEffect, useRef, useState } from 'react';

const EMOJI_CATEGORIES = [
  {
    key: 'smileys',
    label: '😀',
    title: 'Smileys',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣',
      '😊', '😇', '🙂', '😉', '😍', '🥰', '😘', '😋',
      '😎', '🤩', '🥳', '🤔', '🤨', '😮', '😢', '😭',
      '😤', '😡', '🤯', '😴', '🤒', '🤗', '🤭', '🫡',
    ],
  },
  {
    key: 'hands',
    label: '👍',
    title: 'Hands',
    emojis: [
      '👍', '👎', '👏', '🙌', '🙏', '🤝', '💪', '✌️',
      '🤞', '👌', '🤙', '👋', '✋', '🫶', '☝️', '✍️',
    ],
  },
  {
    key: 'hearts',
    label: '❤️',
    title: 'Hearts',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍',
      '💖', '💯', '✨', '🌟', '⭐', '🎉', '🎊', '🏆',
    ],
  },
  {
    key: 'study',
    label: '📚',
    title: 'Study & Fire',
    emojis: [
      '📚', '📖', '📝', '✏️', '🎓', '🏫', '💻', '📱',
      '🔬', '🧮', '📊', '📌', '📅', '⏰', '✅', '❌',
      '🔥', '⚡', '🚀', '💡', '🎯', '🏅', '🥇', '📣',
    ],
  },
];

/**
 * Lightweight, mobile-safe Emoji Picker Popover rendered above chat composers.
 * Uses onMouseDown preventDefault so clicking an emoji never steals focus or closes the keyboard.
 */
export default function EmojiPickerPopover({ open, onSelect, onClose }) {
  const [activeCategory, setActiveCategory] = useState('smileys');
  const popoverRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        onClose && onClose();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open, onClose]);

  if (!open) return null;

  const current = EMOJI_CATEGORIES.find((c) => c.key === activeCategory) || EMOJI_CATEGORIES[0];

  return (
    <div
      ref={popoverRef}
      onMouseDown={(e) => e.preventDefault()}
      className="absolute bottom-full left-2 mb-2 z-40 w-[272px] sm:w-[300px] max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden"
    >
      {/* Category Tabs */}
      <div className="flex items-center justify-between px-2 py-1.5 border-b border-slate-100 bg-slate-50/80">
        <div className="flex items-center gap-1">
          {EMOJI_CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setActiveCategory(cat.key)}
              title={cat.title}
              className={`w-8 h-7 rounded-lg text-sm flex items-center justify-center transition-colors cursor-pointer ${
                activeCategory === cat.key ? 'bg-white shadow-2xs ring-1 ring-slate-200' : 'hover:bg-slate-200/60'
              }`}
            >
              <span className="emoji-glyph">{cat.label}</span>
            </button>
          ))}
        </div>
        <span className="text-[10px] font-semibold text-slate-400 pr-1">{current.title}</span>
      </div>

      {/* Emoji Grid */}
      <div className="p-2 grid grid-cols-8 gap-1 max-h-44 overflow-y-auto overscroll-contain">
        {current.emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onSelect && onSelect(emoji)}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 active:scale-90 text-lg flex items-center justify-center transition-transform cursor-pointer"
          >
            <span className="emoji-glyph">{emoji}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
