import { useEffect, useRef, useState } from 'react';

const PEEK = 148; // px: handle + tabs + a line of content
// stops: peek, half, tall (reviewing a new place: room for the form, pin still visible), full

/**
 * A phone-style sheet over the map. Drag the handle (or tap it) to move
 * between peek, half and full height. `snap`/`setSnap` are controlled so the
 * page can open it when something is selected.
 */
export function BottomSheet({ snap, setSnap, header, children, onHeight }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [dragHeight, setDragHeight] = useState(null);
  const [parentH, setParentH] = useState(600);

  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const ro = new ResizeObserver(() => setParentH(parent.clientHeight));
    ro.observe(parent);
    return () => ro.disconnect();
  }, []);

  const heights = { peek: PEEK, half: Math.round(parentH * 0.5), tall: Math.round(parentH * 0.7), full: parentH - 40 };
  const height = dragHeight ?? heights[snap];

  useEffect(() => {
    if (dragHeight == null) onHeight?.(heights[snap]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, parentH, dragHeight]);

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    drag.current = { y: e.clientY, h: height, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const dy = drag.current.y - e.clientY;
    if (Math.abs(dy) > 4) drag.current.moved = true;
    if (drag.current.moved) setDragHeight(Math.max(PEEK - 40, Math.min(heights.full, drag.current.h + dy)));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      setSnap(snap === 'peek' ? 'half' : snap === 'full' ? 'peek' : 'full');
    } else if (dragHeight != null) {
      // snap to the nearest stop, nudged in the direction of the drag
      const nearest = Object.entries(heights).sort(
        ([, a], [, b]) => Math.abs(a - dragHeight) - Math.abs(b - dragHeight)
      )[0][0];
      setSnap(nearest);
    }
    setDragHeight(null);
  };

  return (
    <div
      ref={ref}
      className={`absolute inset-x-0 bottom-0 z-[500] flex flex-col rounded-t-3xl bg-white shadow-[0_-8px_30px_rgb(0_0_0/0.12)] ring-1 ring-gray-900/5 dark:bg-gray-800 dark:ring-white/10 ${
        dragHeight == null ? 'transition-[height] duration-300 ease-out motion-reduce:transition-none' : ''
      }`}
      style={{ height }}
    >
      <div
        className="shrink-0 touch-none select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <button
          type="button"
          aria-label={snap === 'full' ? 'Collapse panel' : 'Expand panel'}
          // pointer taps are handled above; this is for the keyboard (detail 0)
          onClick={(e) => e.detail === 0 && setSnap(snap === 'full' ? 'peek' : 'full')}
          className="flex w-full justify-center pb-1 pt-2.5"
        >
          <span className="h-1.5 w-10 rounded-full bg-gray-300 dark:bg-gray-600" />
        </button>
      </div>
      {header}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
    </div>
  );
}
