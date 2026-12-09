import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Trash2, Check, ChevronLeft, ChevronRight, FolderCog, Edit2 } from 'lucide-react';
import { LocationCategoryConfig, KANA_GROUPS, KanaGroup } from '../types';
import { detectKanaGroup } from '../utils/kanaUtils';

export const MAX_LOCATIONS_PER_CATEGORY = 12;

interface LocationCategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: LocationCategoryConfig[];
  initialCategoryId: string;
  allAvailableLocations: string[];
  onChangeCategories: (next: LocationCategoryConfig[]) => void;
  onSelectActiveCategory: (categoryId: string) => void;
  onCreateNewLocationButton?: (name: string) => void;
}

export const LocationCategoryModal: React.FC<LocationCategoryModalProps> = ({
  isOpen,
  onClose,
  categories,
  initialCategoryId,
  allAvailableLocations,
  onChangeCategories,
  onSelectActiveCategory,
  onCreateNewLocationButton,
}) => {
  const [editingCatId, setEditingCatId] = useState<string>(initialCategoryId);
  const [newCategoryName, setNewCategoryName] = useState<string>('');
  const [isRenaming, setIsRenaming] = useState<boolean>(false);
  const [renameValue, setRenameValue] = useState<string>('');
  const [kanaFilter, setKanaFilter] = useState<'ALL' | KanaGroup>('ALL');
  const [newLocationName, setNewLocationName] = useState<string>('');
  const [limitNotice, setLimitNotice] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      const exists = categories.some((c) => c.id === initialCategoryId);
      setEditingCatId(exists ? initialCategoryId : categories[0]?.id || '');
      setIsRenaming(false);
      setNewCategoryName('');
      setNewLocationName('');
      setLimitNotice('');
    }
  }, [isOpen, initialCategoryId, categories]);

  const currentCat = useMemo(
    () => categories.find((c) => c.id === editingCatId) || categories[0],
    [categories, editingCatId]
  );

  // 利用可能な場所一覧（未登録でも現在カテゴリーに入っているものを含めて重複排除）
  const mergedLocations = useMemo(() => {
    const set = new Set<string>(allAvailableLocations);
    categories.forEach((c) => c.locations.forEach((l) => set.add(l)));
    return Array.from(set);
  }, [allAvailableLocations, categories]);

  const filteredLocations = useMemo(() => {
    if (kanaFilter === 'ALL') return mergedLocations;
    return mergedLocations.filter((name) => detectKanaGroup(name) === kanaFilter);
  }, [mergedLocations, kanaFilter]);

  if (!isOpen || !currentCat) return null;

  const currentCount = currentCat.locations.length;
  const isAtLimit = currentCount >= MAX_LOCATIONS_PER_CATEGORY;

  const updateCurrentLocations = (nextLocations: string[]) => {
    onChangeCategories(
      categories.map((c) =>
        c.id === currentCat.id ? { ...c, locations: nextLocations } : c
      )
    );
  };

  const handleToggleLocation = (locName: string) => {
    setLimitNotice('');
    if (currentCat.locations.includes(locName)) {
      updateCurrentLocations(currentCat.locations.filter((l) => l !== locName));
    } else {
      if (currentCat.locations.length >= MAX_LOCATIONS_PER_CATEGORY) {
        setLimitNotice(`1カテゴリーに登録できる場所は最大${MAX_LOCATIONS_PER_CATEGORY}個までです。`);
        return;
      }
      updateCurrentLocations([...currentCat.locations, locName]);
    }
  };

  const handleMoveLocation = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= currentCat.locations.length) return;
    const next = [...currentCat.locations];
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    updateCurrentLocations(next);
  };

  const handleAddCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.name === trimmed)) {
      setLimitNotice(`「${trimmed}」は既に存在します。`);
      return;
    }
    const newCat: LocationCategoryConfig = {
      id: `loc-cat-${Date.now()}`,
      name: trimmed,
      locations: [],
    };
    onChangeCategories([...categories, newCat]);
    setEditingCatId(newCat.id);
    onSelectActiveCategory(newCat.id);
    setNewCategoryName('');
    setLimitNotice('');
  };

  const handleStartRename = () => {
    setRenameValue(currentCat.name);
    setIsRenaming(true);
  };

  const handleConfirmRename = () => {
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    onChangeCategories(
      categories.map((c) => (c.id === currentCat.id ? { ...c, name: trimmed } : c))
    );
    setIsRenaming(false);
  };

  const handleDeleteCategory = () => {
    if (categories.length <= 1) return;
    if (!window.confirm(`カテゴリー「${currentCat.name}」を削除しますか？\n（※場所ボタン自体は削除されません）`)) {
      return;
    }
    const next = categories.filter((c) => c.id !== currentCat.id);
    onChangeCategories(next);
    const nextId = next[0]?.id || '';
    setEditingCatId(nextId);
    onSelectActiveCategory(nextId);
  };

  const handleQuickAddLocation = () => {
    const trimmed = newLocationName.trim();
    if (!trimmed) return;
    setLimitNotice('');

    if (onCreateNewLocationButton && !allAvailableLocations.includes(trimmed)) {
      onCreateNewLocationButton(trimmed);
    }

    if (!currentCat.locations.includes(trimmed)) {
      if (currentCat.locations.length >= MAX_LOCATIONS_PER_CATEGORY) {
        setLimitNotice(`場所ボタンは登録しましたが、カテゴリーは上限(${MAX_LOCATIONS_PER_CATEGORY}個)のため追加されませんでした。`);
      } else {
        updateCurrentLocations([...currentCat.locations, trimmed]);
      }
    }
    setNewLocationName('');
  };

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1150 }}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '94%',
          maxWidth: '480px',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
        }}
      >
        {/* ヘッダー */}
        <div
          className="modal-header"
          style={{
            padding: '12px 14px',
            borderBottom: '2px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FolderCog size={20} color="#2563eb" />
            <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 'bold' }}>
              場所カテゴリー設定（建物種別）
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ padding: '4px 8px', border: 'none', background: 'none', cursor: 'pointer' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* ボディ */}
        <div
          className="modal-body"
          style={{
            padding: '12px 14px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          {/* カテゴリータブ一覧 */}
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 'bold', color: '#475569', marginBottom: '6px' }}>
              編集するカテゴリーを選択（1つの場所を複数カテゴリーに登録可）
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {categories.map((cat) => {
                const isActive = cat.id === currentCat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setEditingCatId(cat.id);
                      onSelectActiveCategory(cat.id);
                      setIsRenaming(false);
                      setLimitNotice('');
                    }}
                    style={{
                      padding: '5px 10px',
                      fontSize: '0.82rem',
                      fontWeight: 'bold',
                      borderRadius: '16px',
                      border: isActive ? '2px solid #2563eb' : '1.5px solid #cbd5e1',
                      backgroundColor: isActive ? '#2563eb' : '#ffffff',
                      color: isActive ? '#ffffff' : '#334155',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <span>{cat.name}</span>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        padding: '0 5px',
                        borderRadius: '8px',
                        backgroundColor: isActive ? 'rgba(255,255,255,0.25)' : '#e2e8f0',
                        color: isActive ? '#ffffff' : '#475569',
                      }}
                    >
                      {cat.locations.length}/{MAX_LOCATIONS_PER_CATEGORY}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* カテゴリー追加 */}
            <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
              <input
                type="text"
                placeholder="新しいカテゴリー名（例: 店舗, マンション）"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddCategory();
                }}
                style={{
                  flex: 1,
                  height: '34px',
                  padding: '0 10px',
                  fontSize: '0.85rem',
                  border: '1.5px solid #cbd5e1',
                  borderRadius: '6px',
                }}
              />
              <button
                type="button"
                onClick={handleAddCategory}
                disabled={!newCategoryName.trim()}
                style={{
                  padding: '0 10px',
                  height: '34px',
                  fontSize: '0.82rem',
                  backgroundColor: '#eff6ff',
                  borderColor: '#2563eb',
                  color: '#1d4ed8',
                }}
              >
                <Plus size={15} />
                追加
              </button>
            </div>
          </div>

          {/* 選択中カテゴリーのヘッダー（名称変更・削除） */}
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1.5px solid #cbd5e1',
              borderRadius: '8px',
              padding: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              {isRenaming ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1 }}>
                  <input
                    type="text"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleConfirmRename();
                    }}
                    style={{
                      flex: 1,
                      height: '30px',
                      padding: '0 8px',
                      fontSize: '0.85rem',
                      border: '1.5px solid #2563eb',
                      borderRadius: '6px',
                    }}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={handleConfirmRename}
                    style={{ padding: '4px 8px', fontSize: '0.78rem', backgroundColor: '#2563eb', color: '#fff', borderColor: '#2563eb' }}
                  >
                    決定
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsRenaming(false)}
                    style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                  >
                    戻す
                  </button>
                </div>
              ) : (
                <>
                  <div style={{ fontWeight: 'bold', fontSize: '0.92rem', color: '#0f172a' }}>
                    「{currentCat.name}」の割当済み場所（{currentCount} / {MAX_LOCATIONS_PER_CATEGORY}）
                  </div>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button
                      type="button"
                      onClick={handleStartRename}
                      title="カテゴリー名を変更"
                      style={{ padding: '3px 7px', fontSize: '0.74rem' }}
                    >
                      <Edit2 size={13} />
                      名称変更
                    </button>
                    {categories.length > 1 && (
                      <button
                        type="button"
                        onClick={handleDeleteCategory}
                        title="このカテゴリーを削除"
                        style={{
                          padding: '3px 7px',
                          fontSize: '0.74rem',
                          color: '#dc2626',
                          borderColor: '#fca5a5',
                          backgroundColor: '#fff5f5',
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* 割当済み場所リスト（時計回り配置順） */}
            {currentCat.locations.length === 0 ? (
              <div style={{ fontSize: '0.8rem', color: '#64748b', padding: '6px 0' }}>
                まだ場所が割り当てられていません。下の一覧からタップして追加してください。
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {currentCat.locations.map((loc, idx) => (
                  <div
                    key={loc}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '2px',
                      padding: '3px 6px',
                      borderRadius: '6px',
                      backgroundColor: '#eff6ff',
                      border: '1.5px solid #93c5fd',
                      fontSize: '0.8rem',
                      fontWeight: 'bold',
                      color: '#1e40af',
                    }}
                  >
                    <span style={{ fontSize: '0.7rem', color: '#64748b', marginRight: '2px' }}>{idx + 1}.</span>
                    <span>{loc}</span>
                    <button
                      type="button"
                      onClick={() => handleMoveLocation(idx, -1)}
                      disabled={idx === 0}
                      title="前に移動"
                      style={{ padding: '1px', border: 'none', background: 'none', color: '#3b82f6' }}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveLocation(idx, 1)}
                      disabled={idx === currentCat.locations.length - 1}
                      title="後ろに移動"
                      style={{ padding: '1px', border: 'none', background: 'none', color: '#3b82f6' }}
                    >
                      <ChevronRight size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleLocation(loc)}
                      title="割当解除"
                      style={{ padding: '1px', border: 'none', background: 'none', color: '#dc2626' }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {limitNotice && (
            <div
              style={{
                fontSize: '0.8rem',
                color: '#b91c1c',
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '6px',
                padding: '6px 10px',
              }}
            >
              {limitNotice}
            </div>
          )}

          {/* 場所ボタン一覧からの一括割当 */}
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#334155', marginBottom: '6px' }}>
              場所をタップして「{currentCat.name}」へ割当 / 解除
            </div>

            {/* 五十音フィルタ */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px', marginBottom: '8px' }}>
              <button
                type="button"
                onClick={() => setKanaFilter('ALL')}
                style={{
                  padding: '2px 7px',
                  fontSize: '0.74rem',
                  borderRadius: '4px',
                  border: kanaFilter === 'ALL' ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                  backgroundColor: kanaFilter === 'ALL' ? '#2563eb' : '#ffffff',
                  color: kanaFilter === 'ALL' ? '#ffffff' : '#334155',
                }}
              >
                全て
              </button>
              {KANA_GROUPS.map((kana) => (
                <button
                  key={kana}
                  type="button"
                  onClick={() => setKanaFilter(kana)}
                  style={{
                    padding: '2px 6px',
                    fontSize: '0.74rem',
                    borderRadius: '4px',
                    border: kanaFilter === kana ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                    backgroundColor: kanaFilter === kana ? '#2563eb' : '#ffffff',
                    color: kanaFilter === kana ? '#ffffff' : '#334155',
                  }}
                >
                  {kana}
                </button>
              ))}
            </div>

            {/* 場所ボタン選択グリッド */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '6px',
                maxHeight: '180px',
                overflowY: 'auto',
                padding: '2px',
              }}
            >
              {filteredLocations.map((loc) => {
                const isAssigned = currentCat.locations.includes(loc);
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => handleToggleLocation(loc)}
                    disabled={!isAssigned && isAtLimit}
                    style={{
                      padding: '7px 6px',
                      fontSize: '0.82rem',
                      fontWeight: 'bold',
                      borderRadius: '6px',
                      border: isAssigned ? '2px solid #2563eb' : '1.5px solid #cbd5e1',
                      backgroundColor: isAssigned ? '#2563eb' : '#ffffff',
                      color: isAssigned ? '#ffffff' : '#1e293b',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '4px',
                      wordBreak: 'break-all',
                    }}
                  >
                    {isAssigned && <Check size={14} />}
                    <span>{loc}</span>
                  </button>
                );
              })}
              {filteredLocations.length === 0 && (
                <div style={{ gridColumn: '1 / -1', textAlign: 'center', fontSize: '0.8rem', color: '#94a3b8', padding: '12px 0' }}>
                  該当する場所ボタンがありません
                </div>
              )}
            </div>

            {/* その場で新しい場所ボタンを登録して割当 */}
            {onCreateNewLocationButton && (
              <div style={{ display: 'flex', gap: '6px', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #e2e8f0' }}>
                <input
                  type="text"
                  placeholder="新しい場所を追加（例: 洋室, LDK, WC）"
                  value={newLocationName}
                  onChange={(e) => setNewLocationName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleQuickAddLocation();
                  }}
                  style={{
                    flex: 1,
                    height: '34px',
                    padding: '0 10px',
                    fontSize: '0.84rem',
                    border: '1.5px solid #cbd5e1',
                    borderRadius: '6px',
                  }}
                />
                <button
                  type="button"
                  onClick={handleQuickAddLocation}
                  disabled={!newLocationName.trim()}
                  style={{
                    padding: '0 10px',
                    height: '34px',
                    fontSize: '0.8rem',
                    backgroundColor: '#f0fdf4',
                    borderColor: '#16a34a',
                    color: '#15803d',
                  }}
                >
                  <Plus size={15} />
                  登録＆割当
                </button>
              </div>
            )}
          </div>
        </div>

        {/* フッター */}
        <div
          className="modal-footer"
          style={{
            padding: '10px 14px',
            borderTop: '2px solid var(--border-color)',
            backgroundColor: '#f8fafc',
          }}
        >
          <button type="button" className="selected" onClick={onClose} style={{ width: '100%' }}>
            <Check size={16} />
            完了
          </button>
        </div>
      </div>
    </div>
  );
};

