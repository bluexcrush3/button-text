import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Compass } from 'lucide-react';
import { formatDirections } from '../utils/textGenerator';

interface RadialDirectionItem {
  label: string;
  directions: string[];
  centerDeg: number; // 0 = 東(右), -90 = 北(上)
}

const RADIAL_ITEMS: RadialDirectionItem[] = [
  { label: '北', directions: ['北'], centerDeg: -90 },
  { label: '北東', directions: ['北', '東'], centerDeg: -45 },
  { label: '東', directions: ['東'], centerDeg: 0 },
  { label: '南東', directions: ['南', '東'], centerDeg: 45 },
  { label: '南', directions: ['南'], centerDeg: 90 },
  { label: '南西', directions: ['南', '西'], centerDeg: 135 },
  { label: '西', directions: ['西'], centerDeg: 180 },
  { label: '北西', directions: ['北', '西'], centerDeg: 225 },
];

const SVG_SIZE = 264;
const CX = SVG_SIZE / 2;
const CY = SVG_SIZE / 2;
const R_OUT = 122;
const R_IN = 46;
const R_LABEL = (R_OUT + R_IN) / 2;
const GAP_DEG = 2.4;

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function createDonutSectorPath(centerDeg: number): string {
  const halfSpan = 22.5 - GAP_DEG / 2;
  const startDeg = centerDeg - halfSpan;
  const endDeg = centerDeg + halfSpan;

  const p1 = polarToCartesian(CX, CY, R_OUT, startDeg);
  const p2 = polarToCartesian(CX, CY, R_OUT, endDeg);
  const p3 = polarToCartesian(CX, CY, R_IN, endDeg);
  const p4 = polarToCartesian(CX, CY, R_IN, startDeg);

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${R_OUT} ${R_OUT} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${R_IN} ${R_IN} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function getSectorIndexFromPoint(
  clientX: number,
  clientY: number,
  centerX: number,
  centerY: number
): number | null {
  const dx = clientX - centerX;
  const dy = clientY - centerY;
  const dist = Math.hypot(dx, dy);

  // 中央空洞内は未選択（キャンセル領域）
  if (dist < R_IN - 6) return null;

  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const shifted = (((deg + 90 + 22.5) % 360) + 360) % 360;
  return Math.floor(shifted / 45) % 8;
}

interface DirectionRadialMenuProps {
  selectedDirections: string[];
  onSelectDirections: (directions: string[]) => void;
}

export const DirectionRadialMenu: React.FC<DirectionRadialMenuProps> = ({
  selectedDirections,
  onSelectDirections,
}) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [menuCenter, setMenuCenter] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const isDraggingRef = useRef(false);
  const pressStartRef = useRef<{ x: number; y: number; time: number; centerX: number; centerY: number } | null>(null);
  const movedOutOfCenterRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const tapOpenedAtRef = useRef<number>(0);

  const selectedLabel = formatDirections(selectedDirections);
  const selectedIndex = RADIAL_ITEMS.findIndex((item) => item.label === selectedLabel);

  const applySelection = useCallback(
    (idx: number) => {
      const target = RADIAL_ITEMS[idx];
      if (!target) return;
      // すでに選択中の方位を再選択した場合は選択解除
      if (target.label === selectedLabel) {
        onSelectDirections([]);
      } else {
        onSelectDirections([...target.directions]);
      }
    },
    [selectedLabel, onSelectDirections]
  );

  const computeMenuCenter = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const rect = el.getBoundingClientRect();
    const rawX = rect.left + rect.width / 2;
    const rawY = rect.top + rect.height / 2;
    const margin = SVG_SIZE / 2 + 10;
    const clampedX = Math.max(margin, Math.min(window.innerWidth - margin, rawX));
    const clampedY = Math.max(margin, Math.min(window.innerHeight - margin, rawY));
    return { x: clampedX, y: clampedY };
  }, []);

  const closeMenu = useCallback(() => {
    setIsOpen(false);
    setHoveredIndex(null);
    isDraggingRef.current = false;
    pressStartRef.current = null;
    movedOutOfCenterRef.current = false;
  }, []);

  // ポインター押下（長押しスライド＆タップ展開両対応）
  const handleTriggerPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();

    // すでにタップ展開中ならトグルで閉じる
    if (isOpen && !isDraggingRef.current) {
      closeMenu();
      suppressNextClickRef.current = true;
      return;
    }

    const center = computeMenuCenter();
    setMenuCenter(center);
    setIsOpen(true);
    setHoveredIndex(null);

    isDraggingRef.current = true;
    movedOutOfCenterRef.current = false;
    pressStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: Date.now(),
      centerX: center.x,
      centerY: center.y,
    };
  };

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current || !pressStartRef.current) return;
      const { centerX, centerY } = pressStartRef.current;
      const idx = getSectorIndexFromPoint(e.clientX, e.clientY, centerX, centerY);
      if (idx !== null) {
        movedOutOfCenterRef.current = true;
      }
      setHoveredIndex(idx);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!isDraggingRef.current || !pressStartRef.current) return;
      const { x, y, time, centerX, centerY } = pressStartRef.current;
      const moveDist = Math.hypot(e.clientX - x, e.clientY - y);
      const elapsed = Date.now() - time;
      const idx = getSectorIndexFromPoint(e.clientX, e.clientY, centerX, centerY);

      isDraggingRef.current = false;
      pressStartRef.current = null;

      if (idx !== null) {
        // 扇形上で離した場合は確定して閉じる
        applySelection(idx);
        closeMenu();
      } else if (!movedOutOfCenterRef.current && moveDist < 16 && elapsed < 350) {
        // 短いタップだった場合はメニューを開いたまま維持（タップ選択モード）
        tapOpenedAtRef.current = Date.now();
        setHoveredIndex(null);
      } else {
        // 中央空洞に戻して離した or 長押しキャンセル → 閉じる
        closeMenu();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMenu();
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', closeMenu);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', closeMenu);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, applySelection, closeMenu]);

  const handleBackdropClose = () => {
    // タップ展開直後の合成clickイベントによる誤クローズを防止
    if (Date.now() - tapOpenedAtRef.current < 250) return;
    closeMenu();
  };

  const handleSectorClick = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    applySelection(idx);
    closeMenu();
  };

  const hasSelection = Boolean(selectedLabel);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '4px 0',
        position: 'relative',
      }}
    >
      {/* 中央の円形ラジアルメニュー起動ボタン */}
      <button
        ref={triggerRef}
        type="button"
        onPointerDown={handleTriggerPointerDown}
        onClick={(e) => {
          if (suppressNextClickRef.current) {
            suppressNextClickRef.current = false;
            e.preventDefault();
          }
        }}
        title="タップまたは長押しスライドで方位を選択"
        style={{
          width: '66px',
          height: '66px',
          borderRadius: '50%',
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '2px',
          backgroundColor: hasSelection ? '#2563eb' : '#ffffff',
          color: hasSelection ? '#ffffff' : '#1e293b',
          border: hasSelection ? '2.5px solid #1d4ed8' : '2px solid var(--border-color)',
          boxShadow: isOpen
            ? '0 0 0 4px rgba(37, 99, 235, 0.25)'
            : '0 2px 6px rgba(0, 0, 0, 0.1)',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          cursor: 'pointer',
          transition: 'background-color 0.15s ease, box-shadow 0.15s ease',
        }}
      >
        {hasSelection ? (
          <span style={{ fontSize: '1.15rem', fontWeight: 'bold', lineHeight: 1.1 }}>
            {selectedLabel}
          </span>
        ) : (
          <>
            <Compass size={22} />
            <span style={{ fontSize: '0.68rem', fontWeight: 'bold', lineHeight: 1 }}>方位</span>
          </>
        )}
      </button>

      {/* ラジアルメニュー本体（Portal で画面最前面に展開） */}
      {isOpen &&
        createPortal(
          <div
            onClick={handleBackdropClose}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1200,
              backgroundColor: 'rgba(15, 23, 42, 0.22)',
              touchAction: 'none',
              userSelect: 'none',
              WebkitUserSelect: 'none',
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                left: `${menuCenter.x - SVG_SIZE / 2}px`,
                top: `${menuCenter.y - SVG_SIZE / 2}px`,
                width: `${SVG_SIZE}px`,
                height: `${SVG_SIZE}px`,
                pointerEvents: 'none',
              }}
            >
              <svg
                width={SVG_SIZE}
                height={SVG_SIZE}
                viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
                style={{
                  overflow: 'visible',
                  filter: 'drop-shadow(0 6px 16px rgba(15, 23, 42, 0.24))',
                }}
              >
                {RADIAL_ITEMS.map((item, idx) => {
                  const isSelected = idx === selectedIndex;
                  const isHovered = idx === hoveredIndex;
                  const pathD = createDonutSectorPath(item.centerDeg);
                  const labelPos = polarToCartesian(CX, CY, R_LABEL, item.centerDeg);

                  let fill = '#ffffff';
                  let stroke = '#cbd5e1';
                  let textColor = '#1e293b';

                  if (isHovered) {
                    fill = '#1d4ed8';
                    stroke = '#1e40af';
                    textColor = '#ffffff';
                  } else if (isSelected) {
                    fill = '#2563eb';
                    stroke = '#1d4ed8';
                    textColor = '#ffffff';
                  }

                  return (
                    <g
                      key={item.label}
                      onMouseEnter={() => {
                        if (!isDraggingRef.current) setHoveredIndex(idx);
                      }}
                      onMouseLeave={() => {
                        if (!isDraggingRef.current) setHoveredIndex(null);
                      }}
                      onClick={(e) => handleSectorClick(idx, e)}
                      style={{
                        cursor: 'pointer',
                        pointerEvents: 'auto',
                      }}
                    >
                      <path
                        d={pathD}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isHovered || isSelected ? 2 : 1.5}
                        style={{
                          transition: 'fill 0.1s ease, stroke 0.1s ease',
                        }}
                      />
                      <text
                        x={labelPos.x}
                        y={labelPos.y}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={textColor}
                        fontSize={item.label.length >= 2 ? '14' : '16'}
                        fontWeight="700"
                        style={{
                          pointerEvents: 'none',
                          userSelect: 'none',
                        }}
                      >
                        {item.label}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* 中央空洞エリア（タップで閉じる） */}
              <div
                onClick={handleBackdropClose}
                style={{
                  position: 'absolute',
                  left: `${CX - R_IN + 4}px`,
                  top: `${CY - R_IN + 4}px`,
                  width: `${(R_IN - 4) * 2}px`,
                  height: `${(R_IN - 4) * 2}px`,
                  borderRadius: '50%',
                  pointerEvents: 'auto',
                  cursor: 'pointer',
                }}
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
