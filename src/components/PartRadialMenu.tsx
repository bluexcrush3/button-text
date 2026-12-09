import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Box, ArrowLeftRight, Check } from 'lucide-react';

export interface RadialMenuItem {
  key: string;
  label: string;
  isSelected: boolean;
  onSelect: () => void;
}

interface PartRadialMenuProps {
  items: RadialMenuItem[];
  emptyMessage?: string;
  placeholderLabel?: string;
  triggerIcon?: React.ReactNode;
  triggerTitle?: string;
  overrideSelectionLabel?: string;
  onEmptyClick?: () => void;
  onSwapItems?: (fromIndex: number, toIndex: number) => void;
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function createDonutSectorPath(
  cx: number,
  cy: number,
  rOut: number,
  rIn: number,
  centerDeg: number,
  sectorAngle: number,
  gapDeg: number
): string {
  // 1項目のみのときは2つの半円弧でドーナツリングを構成
  if (sectorAngle >= 360) {
    return [
      `M ${cx} ${cy - rOut}`,
      `A ${rOut} ${rOut} 0 1 1 ${cx} ${cy + rOut}`,
      `A ${rOut} ${rOut} 0 1 1 ${cx} ${cy - rOut}`,
      `M ${cx} ${cy - rIn}`,
      `A ${rIn} ${rIn} 0 1 0 ${cx} ${cy + rIn}`,
      `A ${rIn} ${rIn} 0 1 0 ${cx} ${cy - rIn}`,
      'Z',
    ].join(' ');
  }

  const spanDeg = Math.max(2, sectorAngle - gapDeg);
  const halfSpan = spanDeg / 2;
  const startDeg = centerDeg - halfSpan;
  const endDeg = centerDeg + halfSpan;
  const largeArcFlag = spanDeg > 180 ? 1 : 0;

  const p1 = polarToCartesian(cx, cy, rOut, startDeg);
  const p2 = polarToCartesian(cx, cy, rOut, endDeg);
  const p3 = polarToCartesian(cx, cy, rIn, endDeg);
  const p4 = polarToCartesian(cx, cy, rIn, startDeg);

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 ${largeArcFlag} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 ${largeArcFlag} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function getSectorIndexFromPoint(
  clientX: number,
  clientY: number,
  centerX: number,
  centerY: number,
  rIn: number,
  count: number
): number | null {
  if (count <= 0) return null;
  const dx = clientX - centerX;
  const dy = clientY - centerY;
  const dist = Math.hypot(dx, dy);

  // 中央空洞内は未選択（キャンセル領域）
  if (dist < rIn - 6) return null;

  if (count === 1) return 0;

  const sectorAngle = 360 / count;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const shifted = (((deg + 90 + sectorAngle / 2) % 360) + 360) % 360;
  return Math.floor(shifted / sectorAngle) % count;
}

function getRadialGeometry(count: number) {
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 400;
  let desiredSize = 264;
  let rIn = 46;
  let gapDeg = 2.4;

  if (count >= 13) {
    desiredSize = 328;
    rIn = 50;
    gapDeg = 1.2;
  } else if (count >= 9) {
    desiredSize = 296;
    rIn = 48;
    gapDeg = 1.8;
  } else if (count <= 4) {
    desiredSize = 256;
    rIn = 46;
    gapDeg = 2.8;
  }

  const svgSize = Math.min(desiredSize, Math.max(220, viewportWidth - 20));
  const cx = svgSize / 2;
  const cy = svgSize / 2;
  const rOut = svgSize / 2 - 10;
  const scaledRIn = Math.min(rIn, rOut * 0.42);
  const rLabel = (rOut + scaledRIn) / 2;

  return { svgSize, cx, cy, rOut, rIn: scaledRIn, rLabel, gapDeg };
}

function getSectorLabelLines(label: string, count: number): { lines: string[]; fontSize: number } {
  const len = label.length;
  // 項目数が多い or 文字が長い場合は2行折り返し + フォント縮小
  let lines: string[] = [label];
  if (len >= 5 || (count >= 10 && len >= 4)) {
    const mid = Math.ceil(len / 2);
    lines = [label.slice(0, mid), label.slice(mid)];
  }

  const maxLineLen = Math.max(...lines.map((l) => l.length));
  let fontSize = 15;

  if (count >= 14) {
    fontSize = maxLineLen >= 3 ? 9.5 : 11;
  } else if (count >= 11) {
    fontSize = maxLineLen >= 3 ? 10.5 : 12;
  } else if (count >= 9) {
    fontSize = maxLineLen >= 3 ? 11.5 : 13;
  } else if (count >= 7) {
    fontSize = maxLineLen >= 4 ? 11 : maxLineLen >= 3 ? 12.5 : 14;
  } else {
    fontSize = maxLineLen >= 4 ? 12 : maxLineLen >= 3 ? 13.5 : 15.5;
  }

  return { lines, fontSize };
}

function getTriggerLabelFontSize(text: string): string {
  const len = text.length;
  if (len <= 2) return '1.08rem';
  if (len === 3) return '0.88rem';
  if (len === 4) return '0.78rem';
  return '0.68rem';
}

export const PartRadialMenu: React.FC<PartRadialMenuProps> = ({
  items,
  emptyMessage = '部位ボタンが登録されていません。下エリアから追加してください。',
  placeholderLabel = '部位',
  triggerIcon,
  triggerTitle = 'タップまたは長押しスライドで部位を選択',
  overrideSelectionLabel,
  onEmptyClick,
  onSwapItems,
}) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [menuCenter, setMenuCenter] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [isSwapMode, setIsSwapMode] = useState(false);
  const [swapSourceIndex, setSwapSourceIndex] = useState<number | null>(null);
  const [recentlySwappedIndices, setRecentlySwappedIndices] = useState<[number, number] | null>(null);

  const isDraggingRef = useRef(false);
  const pressStartRef = useRef<{ x: number; y: number; time: number; centerX: number; centerY: number } | null>(null);
  const movedOutOfCenterRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const tapOpenedAtRef = useRef<number>(0);
  const swapFlashTimerRef = useRef<number | null>(null);

  const count = items.length;
  const geom = getRadialGeometry(count);
  const sectorAngle = count > 0 ? 360 / count : 360;

  const selectedItems = items.filter((it) => it.isSelected);
  const triggerLabel =
    selectedItems.length === 1
      ? selectedItems[0].label
      : selectedItems.length > 1
        ? `${selectedItems[0].label}+${selectedItems.length - 1}`
        : (overrideSelectionLabel || '');
  const hasSelection = Boolean(triggerLabel);

  const applySelection = useCallback(
    (idx: number) => {
      const target = items[idx];
      if (!target) return;
      target.onSelect();
    },
    [items]
  );

  const computeMenuCenter = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const rect = el.getBoundingClientRect();
    const rawX = rect.left + rect.width / 2;
    const rawY = rect.top + rect.height / 2;
    const margin = geom.svgSize / 2 + 10;
    const clampedX = Math.max(margin, Math.min(window.innerWidth - margin, rawX));
    const clampedY = Math.max(margin, Math.min(window.innerHeight - margin, rawY));
    return { x: clampedX, y: clampedY };
  }, [geom.svgSize]);

  const clearSwapFlashTimer = useCallback(() => {
    if (swapFlashTimerRef.current !== null) {
      window.clearTimeout(swapFlashTimerRef.current);
      swapFlashTimerRef.current = null;
    }
  }, []);

  const closeMenu = useCallback(() => {
    setIsOpen(false);
    setHoveredIndex(null);
    setIsSwapMode(false);
    setSwapSourceIndex(null);
    setRecentlySwappedIndices(null);
    clearSwapFlashTimer();
    isDraggingRef.current = false;
    pressStartRef.current = null;
    movedOutOfCenterRef.current = false;
  }, [clearSwapFlashTimer]);

  useEffect(() => {
    return () => {
      clearSwapFlashTimer();
    };
  }, [clearSwapFlashTimer]);

  const handleBackdropClose = () => {
    if (Date.now() - tapOpenedAtRef.current < 250) return;
    closeMenu();
  };

  const handleTriggerPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (count === 0) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();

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
      const idx = getSectorIndexFromPoint(e.clientX, e.clientY, centerX, centerY, geom.rIn, count);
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
      const idx = getSectorIndexFromPoint(e.clientX, e.clientY, centerX, centerY, geom.rIn, count);

      isDraggingRef.current = false;
      pressStartRef.current = null;

      if (idx !== null) {
        applySelection(idx);
        closeMenu();
      } else if (!movedOutOfCenterRef.current && moveDist < 16 && elapsed < 350) {
        tapOpenedAtRef.current = Date.now();
        setHoveredIndex(null);
      } else {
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
  }, [isOpen, applySelection, closeMenu, geom.rIn, count]);

  const handleSectorClick = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSwapMode && onSwapItems) {
      if (swapSourceIndex === null) {
        setSwapSourceIndex(idx);
        setRecentlySwappedIndices(null);
        clearSwapFlashTimer();
      } else if (swapSourceIndex === idx) {
        setSwapSourceIndex(null);
      } else {
        const fromIdx = swapSourceIndex;
        onSwapItems(fromIdx, idx);
        setSwapSourceIndex(null);
        setRecentlySwappedIndices([fromIdx, idx]);
        clearSwapFlashTimer();
        swapFlashTimerRef.current = window.setTimeout(() => {
          setRecentlySwappedIndices(null);
          swapFlashTimerRef.current = null;
        }, 550);
      }
      return;
    }
    applySelection(idx);
    closeMenu();
  };

  const handleCenterHoleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSwapMode) {
      if (swapSourceIndex !== null) {
        setSwapSourceIndex(null);
      } else {
        setIsSwapMode(false);
        setRecentlySwappedIndices(null);
        clearSwapFlashTimer();
      }
      return;
    }
    handleBackdropClose();
  };

  const canSwap = Boolean(onSwapItems) && count >= 2;
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 400;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 700;
  const swapBarTopEdge = menuCenter.y - geom.svgSize / 2;
  const placeSwapBarAbove = swapBarTopEdge >= 54;
  const rawSwapBarTop = placeSwapBarAbove ? swapBarTopEdge - 46 : menuCenter.y + geom.svgSize / 2 + 10;
  const swapBarTop = Math.max(8, Math.min(viewportHeight - 46, rawSwapBarTop));
  const swapBarLeft = Math.max(
    Math.min(148, viewportWidth / 2),
    Math.min(viewportWidth - Math.min(148, viewportWidth / 2), menuCenter.x)
  );

  if (count === 0) {
    if (onEmptyClick) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '4px 0',
          }}
        >
          <button
            type="button"
            onClick={onEmptyClick}
            title="タップして場所カテゴリーを設定"
            style={{
              width: '66px',
              height: '66px',
              borderRadius: '50%',
              padding: '4px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
              backgroundColor: hasSelection ? '#2563eb' : '#f8fafc',
              color: hasSelection ? '#ffffff' : '#64748b',
              border: hasSelection ? '2.5px solid #1d4ed8' : '2px dashed #94a3b8',
              cursor: 'pointer',
            }}
          >
            {hasSelection ? (
              <span
                style={{
                  fontSize: getTriggerLabelFontSize(triggerLabel),
                  fontWeight: 'bold',
                  lineHeight: 1.15,
                  wordBreak: 'break-all',
                  textAlign: 'center',
                }}
              >
                {triggerLabel}
              </span>
            ) : (
              <>
                {triggerIcon ?? <Box size={20} />}
                <span style={{ fontSize: '0.64rem', fontWeight: 'bold', lineHeight: 1 }}>未割当</span>
              </>
            )}
          </button>
        </div>
      );
    }
    return (
      <p style={{ fontSize: '0.85rem', color: '#888', margin: 0, padding: '8px 0', textAlign: 'center' }}>
        {emptyMessage}
      </p>
    );
  }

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
        title={triggerTitle}
        style={{
          width: '66px',
          height: '66px',
          borderRadius: '50%',
          padding: '4px',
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
          <span
            style={{
              fontSize: getTriggerLabelFontSize(triggerLabel),
              fontWeight: 'bold',
              lineHeight: 1.15,
              wordBreak: 'break-all',
              textAlign: 'center',
            }}
          >
            {triggerLabel}
          </span>
        ) : (
          <>
            {triggerIcon ?? <Box size={22} />}
            <span style={{ fontSize: '0.68rem', fontWeight: 'bold', lineHeight: 1 }}>{placeholderLabel}</span>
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
            {/* 並び替え（2タップ入れ替え）操作バー */}
            {canSwap && (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'fixed',
                  left: `${swapBarLeft}px`,
                  top: `${swapBarTop}px`,
                  transform: 'translateX(-50%)',
                  zIndex: 1210,
                  maxWidth: 'calc(100vw - 20px)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {isSwapMode ? (
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '5px 8px 5px 12px',
                      borderRadius: '999px',
                      backgroundColor: '#fffbeb',
                      border: '2px solid #f59e0b',
                      boxShadow: '0 4px 14px rgba(15, 23, 42, 0.24)',
                      color: '#92400e',
                      fontSize: '0.78rem',
                      fontWeight: 'bold',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <ArrowLeftRight size={14} color="#d97706" style={{ flexShrink: 0 }} />
                    <span>
                      {swapSourceIndex !== null
                        ? `「${items[swapSourceIndex]?.label ?? ''}」の入替先をタップ`
                        : recentlySwappedIndices
                          ? '入れ替えました（続けて変更可）'
                          : '並替中：1つ目をタップ'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsSwapMode(false);
                        setSwapSourceIndex(null);
                        setRecentlySwappedIndices(null);
                        clearSwapFlashTimer();
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        border: 'none',
                        backgroundColor: '#0f172a',
                        color: '#ffffff',
                        fontSize: '0.74rem',
                        fontWeight: 'bold',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <Check size={12} />
                      完了
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsSwapMode(true);
                      setSwapSourceIndex(null);
                      setRecentlySwappedIndices(null);
                      setHoveredIndex(null);
                      clearSwapFlashTimer();
                    }}
                    title="2つタップして並び順を入れ替え"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '6px 14px',
                      borderRadius: '999px',
                      backgroundColor: '#ffffff',
                      color: '#1e293b',
                      border: '1.5px solid #94a3b8',
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.2)',
                      fontSize: '0.8rem',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <ArrowLeftRight size={14} />
                    並び替え
                  </button>
                )}
              </div>
            )}

            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                left: `${menuCenter.x - geom.svgSize / 2}px`,
                top: `${menuCenter.y - geom.svgSize / 2}px`,
                width: `${geom.svgSize}px`,
                height: `${geom.svgSize}px`,
                pointerEvents: 'none',
              }}
            >
              <svg
                width={geom.svgSize}
                height={geom.svgSize}
                viewBox={`0 0 ${geom.svgSize} ${geom.svgSize}`}
                style={{
                  overflow: 'visible',
                  filter: 'drop-shadow(0 6px 16px rgba(15, 23, 42, 0.24))',
                }}
              >
                {items.map((item, idx) => {
                  const centerDeg = -90 + idx * sectorAngle;
                  const isHovered = idx === hoveredIndex;
                  const pathD = createDonutSectorPath(
                    geom.cx,
                    geom.cy,
                    geom.rOut,
                    geom.rIn,
                    centerDeg,
                    sectorAngle,
                    geom.gapDeg
                  );
                  const labelPos = polarToCartesian(geom.cx, geom.cy, geom.rLabel, centerDeg);
                  const { lines, fontSize } = getSectorLabelLines(item.label, count);

                  let fill = '#ffffff';
                  let stroke = '#cbd5e1';
                  let strokeWidth = 1.5;
                  let textColor = '#1e293b';

                  if (isSwapMode) {
                    const isSwapSource = idx === swapSourceIndex;
                    const isRecentlySwapped =
                      recentlySwappedIndices !== null &&
                      (recentlySwappedIndices[0] === idx || recentlySwappedIndices[1] === idx);

                    if (isSwapSource) {
                      fill = '#f59e0b';
                      stroke = '#b45309';
                      strokeWidth = 2.5;
                      textColor = '#ffffff';
                    } else if (isRecentlySwapped) {
                      fill = '#10b981';
                      stroke = '#047857';
                      strokeWidth = 2;
                      textColor = '#ffffff';
                    } else if (isHovered) {
                      fill = '#fef3c7';
                      stroke = '#d97706';
                      strokeWidth = 2;
                      textColor = '#92400e';
                    } else {
                      fill = '#fffbeb';
                      stroke = '#f59e0b';
                      strokeWidth = 1.5;
                      textColor = '#1e293b';
                    }
                  } else if (isHovered) {
                    fill = '#1d4ed8';
                    stroke = '#1e40af';
                    strokeWidth = 2;
                    textColor = '#ffffff';
                  } else if (item.isSelected) {
                    fill = '#2563eb';
                    stroke = '#1d4ed8';
                    strokeWidth = 2;
                    textColor = '#ffffff';
                  }

                  return (
                    <g
                      key={item.key}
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
                        strokeWidth={strokeWidth}
                        fillRule={count === 1 ? 'evenodd' : undefined}
                        style={{
                          transition: 'fill 0.12s ease, stroke 0.12s ease',
                        }}
                      />
                      <text
                        x={labelPos.x}
                        y={labelPos.y}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={textColor}
                        fontSize={fontSize}
                        fontWeight="700"
                        style={{
                          pointerEvents: 'none',
                          userSelect: 'none',
                        }}
                      >
                        {lines.length === 1 ? (
                          lines[0]
                        ) : (
                          lines.map((line, lIdx) => (
                            <tspan
                              key={lIdx}
                              x={labelPos.x}
                              dy={lIdx === 0 ? `${-fontSize * 0.55}` : `${fontSize * 1.15}`}
                            >
                              {line}
                            </tspan>
                          ))
                        )}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* 中央空洞エリア（通常時は閉じる、並替時は選択解除/並替終了） */}
              <div
                onClick={handleCenterHoleClick}
                style={{
                  position: 'absolute',
                  left: `${geom.cx - geom.rIn + 4}px`,
                  top: `${geom.cy - geom.rIn + 4}px`,
                  width: `${(geom.rIn - 4) * 2}px`,
                  height: `${(geom.rIn - 4) * 2}px`,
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

