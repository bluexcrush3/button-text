import React from 'react';
import { TabData, LineSelection, SurveyType, CustomButtonConfig } from '../types';
import { generateLineText, CustomButtonsInput } from '../utils/textGenerator';
import { getTabNameInfo } from '../utils/tabUtils';
import { Settings, Trash2, Plus, ChevronLeft, ChevronRight, Eye, Copy, X, Columns2 } from 'lucide-react';
import { VoiceDamageWButton } from './VoiceDamageWButton';
import { VoiceInclinationButton } from './VoiceInclinationButton';

interface HeaderProps {
  tabs: TabData[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onAddTabClick: () => void;
  onOpenBasicInfo: () => void;
  onDeleteAllClick: () => void;
  onPrevLine: () => void;
  onNextLine: () => void;
  onOpenAllText: () => void;
  onCopyPrevLine: () => void;
  onCopySameRoom: () => void;
  onInsertLine: () => void;
  onDeleteLine: () => void;
  canPrev: boolean;
  canCopyPrev: boolean;
  customButtons?: CustomButtonsInput;
  currentSelection?: LineSelection;
  onChangeSelection?: (newSelection: LineSelection) => void;
  isLandscapeMode?: boolean;
  onToggleLandscapeMode?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  tabs,
  activeTabId,
  onSelectTab,
  onAddTabClick,
  onOpenBasicInfo,
  onDeleteAllClick,
  onPrevLine,
  onNextLine,
  onOpenAllText,
  onCopyPrevLine,
  onCopySameRoom,
  onInsertLine,
  onDeleteLine,
  canPrev,
  canCopyPrev,
  customButtons = [],
  currentSelection,
  onChangeSelection,
  isLandscapeMode = false,
  onToggleLandscapeMode,
}) => {
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  const currentLine = activeTab?.lines[activeTab.currentLineIndex];
  const currentLineText = currentLine ? generateLineText(currentLine.selection, customButtons) : '';

  const prevLineIndex = (activeTab?.currentLineIndex || 0) - 1;
  const prevLine = prevLineIndex >= 0 ? activeTab?.lines[prevLineIndex] : null;
  const prevLineText = prevLine ? generateLineText(prevLine.selection, customButtons) : '';

  const totalLines = activeTab?.lines.length || 1;
  const currentLineNum = (activeTab?.currentLineIndex || 0) + 1;
  const currentMode = currentSelection?.mode || activeTab?.basicInfo.surveyType || '外部';

  const tabListRef = React.useRef<HTMLDivElement>(null);
  const prevTabCountRef = React.useRef<number>(tabs.length);

  React.useEffect(() => {
    if (tabs.length > prevTabCountRef.current && tabListRef.current) {
      const el = tabListRef.current;
      requestAnimationFrame(() => {
        el.scrollLeft = el.scrollWidth;
      });
    }
    prevTabCountRef.current = tabs.length;
  }, [tabs.length]);

  return (
    <header className="sticky-header">
      {/* 1行目: タブエリア (左右スクロール) & 基本情報 & 全削除ボタン */}
      <div className="header-row-1">
        <div className="tab-list-container" ref={tabListRef}>
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            const tabInfo = getTabNameInfo(tab, tabs);
            const surveyType = tab.basicInfo.surveyType || '外部';
            const typeClass =
              surveyType === '内部'
                ? 'type-internal'
                : surveyType === '傾斜'
                  ? 'type-inclination'
                  : 'type-external';
            return (
              <button
                key={tab.id}
                className={`tab-item ${typeClass} ${isActive ? 'active' : ''} ${tabInfo.projectNumber ? 'has-project-no' : ''}`}
                onClick={() => onSelectTab(tab.id)}
                title={`${tabInfo.fullText} (${surveyType})`}
              >
                {tabInfo.projectNumber && (
                  <span className="tab-project-no">{tabInfo.projectNumber}</span>
                )}
                <span className="tab-main-title">{tabInfo.mainTitle}</span>
              </button>
            );
          })}
        </div>

        <div className="header-actions-right">
          <button
            type="button"
            className="add-tab-btn"
            onClick={onAddTabClick}
            title="タブを追加"
          >
            <Plus size={18} />
          </button>
          <button
            type="button"
            className="btn-info"
            onClick={onOpenBasicInfo}
            title="基本情報設定"
          >
            <Settings size={18} />
          </button>
          <button
            type="button"
            className="btn-danger btn-delete-all"
            onClick={onDeleteAllClick}
            title="対象タブ削除・全情報削除"
          >
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      {/* 2行目・3行目: テキスト表示エリア ＆ 右側「×」現在の行削除ボタン */}
      <div className="header-row-text" style={{ display: 'flex', alignItems: 'stretch', gap: '6px' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
          {prevLine && (
            <div
              className="generated-text-box"
              style={{
                width: '100%',
                opacity: 0.45,
                color: '#888',
                backgroundColor: '#f5f5f5',
                pointerEvents: 'none',
                userSelect: 'none',
                fontStyle: 'italic',
              }}
              title={`前のページ: ${prevLineText || '（未入力）'}`}
            >
              {prevLineText || <span style={{ color: '#bbb', fontWeight: 'normal' }}>（未入力）</span>}
            </div>
          )}
          <div className="generated-text-box" style={{ width: '100%' }}>
            {currentLineText || <span style={{ color: '#aaa', fontWeight: 'normal' }}>（ボタンを選択してください）</span>}
          </div>
        </div>

        {/* 右側: 「×」現在の行削除ボタン */}
        <button
          type="button"
          className="btn-delete-line"
          onClick={onDeleteLine}
          title="現在の行（ページ）を削除"
          style={{
            backgroundColor: '#fff5f5',
            borderColor: '#dc3545',
            color: '#dc3545',
            padding: '0 8px',
            alignSelf: 'stretch',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '6px',
            flexShrink: 0,
            borderWidth: '2px',
            borderStyle: 'solid',
            cursor: 'pointer',
          }}
        >
          <X size={18} />
        </button>
      </div>

      {/* 3行目・4行目: ナビゲーション＆ショートカット（横持ちモード時は1行に統合して省スペース化） */}
      <div className="header-controls-wrapper">
        {/* 前へ / 次へ / 確認ボタン & 現在地表示 */}
        <div className="header-row-navigation">
          <button
            type="button"
            className="nav-btn"
            onClick={onPrevLine}
            disabled={!canPrev}
            style={{ flex: 1 }}
          >
            <ChevronLeft size={18} />
            前へ
          </button>

          <div className="line-indicator">
            行 {currentLineNum} / {totalLines}
          </div>

          <button
            type="button"
            className="nav-btn"
            onClick={onNextLine}
            style={{ flex: 1 }}
          >
            次へ
            <ChevronRight size={18} />
          </button>

          <button
            type="button"
            className="nav-btn selected confirm-btn"
            onClick={onOpenAllText}
          >
            <Eye size={16} />
            確認
          </button>
        </div>

        {/* 基本情報サマリー ＆ 「横持ち」「部屋同じ」「音声」「＋」「前回と同じ」ボタン */}
        {activeTab && (
          <div className="header-row-3">
            {/* ボタン配置用エリア（レイアウト維持のためコンテナを残す） */}
            <div className="status-badges-group">
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
              {/* 「横持ち」モード切替ボタン（「部屋同じ」の左隣） */}
              {onToggleLandscapeMode && (
                <button
                  type="button"
                  className="btn-copy-prev"
                  onClick={onToggleLandscapeMode}
                  title={isLandscapeMode ? '縦持ちレイアウトに戻す' : '横持ち2カラムレイアウトに切り替える'}
                  style={
                    isLandscapeMode
                      ? {
                          backgroundColor: '#eff6ff',
                          borderColor: '#2563eb',
                          color: '#1d4ed8',
                        }
                      : undefined
                  }
                >
                  <Columns2 size={13} />
                  横持ち
                </button>
              )}

              {/* 「部屋同じ」ボタン（方位以外を前回からコピー、横持ちモード時はメインバー左端へ移動） */}
              {!isLandscapeMode && (
                <button
                  type="button"
                  className="btn-copy-prev"
                  onClick={onCopySameRoom}
                  disabled={!canCopyPrev}
                  title="1つ前の行のボタン選択（方位以外）をコピー"
                >
                  <Copy size={13} />
                  部屋同じ
                </button>
              )}

              {/* 一括音声入力ボタン（傾斜モードなら傾音声、それ以外はW音声） */}
              {currentSelection && onChangeSelection && (
                currentMode === '傾斜' ? (
                  <VoiceInclinationButton
                    selection={currentSelection}
                    onChangeSelection={onChangeSelection}
                  />
                ) : (
                  <VoiceDamageWButton
                    selection={currentSelection}
                    onChangeSelection={onChangeSelection}
                  />
                )
              )}

              {/* 「＋」行挿入ボタン */}
              <button
                type="button"
                className="btn-copy-prev"
                onClick={onInsertLine}
                title="現在の行の直後に行（ページ）を挿入"
                style={{ backgroundColor: '#eef6ff', borderColor: '#0d6efd', padding: '3px 6px' }}
              >
                <Plus size={16} />
              </button>

              {/* 「前回と同じ」ボタン（横持ちモード時はメインバー左端へ移動） */}
              {!isLandscapeMode && (
                <button
                  type="button"
                  className="btn-copy-prev"
                  onClick={onCopyPrevLine}
                  disabled={!canCopyPrev}
                  title="1つ前の行のボタン選択をそのままコピー"
                >
                  <Copy size={13} />
                  前回と同じ
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
