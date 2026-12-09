import React, { useState, useRef, useMemo, useEffect } from 'react';
import { LineSelection, SurveyType, DamageItem, CustomButtonConfig, CustomButtonCategory, VoiceInputItem, LocationCategoryConfig } from '../types';
import { MapPin, Compass, Box, AlertCircle, Plus, Minus, RotateCcw, FileText, GripVertical, Mic, Layers, ChevronDown, ChevronUp, StickyNote, Settings } from 'lucide-react';
import { VoiceInputModal } from './VoiceInputModal';
import { OpenFailureModal } from './OpenFailureModal';
import { SituationHouseModal } from './SituationHouseModal';
import { DirectionRadialMenu } from './DirectionRadialMenu';
import { PartRadialMenu, RadialMenuItem } from './PartRadialMenu';
import { LocationCategoryModal, MAX_LOCATIONS_PER_CATEGORY } from './LocationCategoryModal';
import { detectKanaGroup, KANA_GROUPS, KanaGroup } from '../utils/kanaUtils';

interface MainAreaProps {
  surveyType: SurveyType;
  selection: LineSelection;
  onChangeSelection: (newSelection: LineSelection) => void;
  onClearCurrentLine: () => void;
  internalCustomButtons: CustomButtonConfig[];
  externalCustomButtons: CustomButtonConfig[];
  inclinationCustomButtons: CustomButtonConfig[];
  onChangeInternalCustomButtons: (newButtons: CustomButtonConfig[]) => void;
  onChangeExternalCustomButtons: (newButtons: CustomButtonConfig[]) => void;
  onChangeInclinationCustomButtons: (newButtons: CustomButtonConfig[]) => void;
  directionInputMode?: 'buttons' | 'radial';
}

const DEFAULT_LOCATION_OPTIONS = ['建物', '外構', '土間', '塀', '植込', '擁壁'];
const DEFAULT_DIRECTION_OPTIONS = ['北', '西', '南', '東'];
const DEFAULT_PART_OPTIONS = ['壁', '腰', '軒', '屋根'];
const DEFAULT_DAMAGE_OPTIONS = ['現況', '亀裂', '隙間', 'HC', '欠落', '目地切', '剥離', '割れ', 'ズレ', '開閉不良', '全景'];
const DEFAULT_INTERNAL_SITUATION_OPTIONS = ['現況', '開閉不良', '全景'];

const STORAGE_KEY_LOCATION_ORDER = 'btn_text_gen_location_order_v2';
const STORAGE_KEY_DIRECTION_ORDER = 'btn_text_gen_direction_order_v2';
const STORAGE_KEY_PART_ORDER = 'btn_text_gen_part_order_v2';
const STORAGE_KEY_DAMAGE_ORDER = 'btn_text_gen_damage_order_v2';
const STORAGE_KEY_INTERNAL_SITUATION_ORDER = 'btn_text_gen_internal_situation_order_v2';
const STORAGE_KEY_LOCATION_CATEGORIES = 'btn_text_gen_location_categories_v1';
const STORAGE_KEY_ACTIVE_LOCATION_CATEGORY = 'btn_text_gen_active_location_category_v1';

const DEFAULT_LOCATION_CATEGORY_PRESETS: { id: string; name: string; keywords: string[] }[] = [
  {
    id: 'cat-house',
    name: '家屋',
    keywords: ['和室', '洋室', 'LDK', 'DK', '台所', 'キッチン', '居間', 'リビング', '寝室', '子供', '書斎', '玄関', '廊下', '階段', 'WC', 'トイレ', '洗面', '脱衣', '浴室', '風呂', '押入', '納戸', 'クロゼット', 'クローゼット', '勝手口', 'ベランダ', 'バルコニー', '仏間', '縁側'],
  },
  {
    id: 'cat-store',
    name: '店舗・事務所',
    keywords: ['店舗', '事務所', '事務室', '会議室', '受付', '待合', '休憩', '更衣', '厨房', 'ホール', '売場', '客席', 'WC', 'トイレ', '玄関', '廊下', '階段'],
  },
  {
    id: 'cat-common',
    name: '共用部',
    keywords: ['共用', 'エントランス', '階段', '廊下', 'EV', 'エレベーター', '駐輪', '駐車', 'ゴミ', '屋上', 'バルコニー', 'ベランダ', '踊場'],
  },
  {
    id: 'cat-warehouse',
    name: '倉庫・その他',
    keywords: ['倉庫', '車庫', 'ガレージ', '物置', '工場', '作業場', '機械室', '土間', '建物'],
  },
];

const createInitialLocationCategories = (availableLocations: string[]): LocationCategoryConfig[] => {
  return DEFAULT_LOCATION_CATEGORY_PRESETS.map((preset) => {
    const matched = availableLocations
      .filter((loc) => preset.keywords.some((kw) => loc.includes(kw)))
      .slice(0, MAX_LOCATIONS_PER_CATEGORY);
    return {
      id: preset.id,
      name: preset.name,
      locations: matched,
    };
  });
};

const loadOrderedList = (key: string, defaults: string[]): string[] => {
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed: string[] = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const validItems: string[] = [];
        parsed.forEach((item) => {
          if (typeof item === 'string' && item.trim() && !validItems.includes(item)) {
            validItems.push(item);
          }
        });
        defaults.forEach((item) => {
          if (!validItems.includes(item)) validItems.push(item);
        });
        return validItems;
      }
    }
  } catch (e) {
    // ignore
  }
  return defaults;
};

const getAdaptiveButtonTextStyle = (text: string, baseFontSizeStyle?: string | number): React.CSSProperties => {
  const len = text ? text.length : 0;
  let baseRem = 0.95;
  if (typeof baseFontSizeStyle === 'string') {
    const parsed = parseFloat(baseFontSizeStyle);
    if (!isNaN(parsed)) baseRem = parsed;
  } else if (typeof baseFontSizeStyle === 'number') {
    baseRem = baseFontSizeStyle;
  }

  if (len >= 7) {
    return {
      fontSize: `${Math.min(baseRem, 0.65)}rem`,
      lineHeight: 1.1,
      wordBreak: 'break-all',
      whiteSpace: 'normal',
      padding: '1px 2px',
      overflow: 'hidden',
    };
  } else if (len === 6) {
    return {
      fontSize: `${Math.min(baseRem, 0.72)}rem`,
      lineHeight: 1.1,
      wordBreak: 'break-all',
      whiteSpace: 'normal',
      padding: '1px 2px',
      overflow: 'hidden',
    };
  } else if (len === 5) {
    return {
      fontSize: `${Math.min(baseRem, 0.78)}rem`,
      lineHeight: 1.15,
      wordBreak: 'break-all',
      whiteSpace: 'normal',
      padding: '2px 2px',
      overflow: 'hidden',
    };
  } else if (len === 4) {
    return {
      fontSize: `${Math.min(baseRem, 0.86)}rem`,
      lineHeight: 1.2,
      whiteSpace: 'nowrap',
      padding: '2px 2px',
      overflow: 'hidden',
    };
  }
  return {
    fontSize: `${baseRem}rem`,
    lineHeight: 1.2,
    whiteSpace: 'nowrap',
    padding: '4px 2px',
    overflow: 'hidden',
  };
};

export const MainArea: React.FC<MainAreaProps> = ({
  surveyType,
  selection,
  onChangeSelection,
  onClearCurrentLine,
  internalCustomButtons,
  externalCustomButtons,
  inclinationCustomButtons,
  onChangeInternalCustomButtons,
  onChangeExternalCustomButtons,
  onChangeInclinationCustomButtons,
  directionInputMode = 'buttons',
}) => {
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isOpenFailureModalOpen, setIsOpenFailureModalOpen] = useState(false);
  const [openFailureTargetIndex, setOpenFailureTargetIndex] = useState<number | null>(null);
  const [isSituationHouseModalOpen, setIsSituationHouseModalOpen] = useState(false);
  const [isLocationCategoryModalOpen, setIsLocationCategoryModalOpen] = useState(false);

  // 内部・傾斜で利用可能な全場所ボタン名一覧（カスタム場所＋デフォルト場所、重複排除）
  const allInternalAvailableLocations = useMemo(() => {
    const names: string[] = [];
    const seen = new Set<string>();
    const add = (n: string) => {
      const trimmed = n.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        names.push(trimmed);
      }
    };
    internalCustomButtons
      .filter((b) => b.category === '場所' && !b.isVoice && b.name !== '音声入力')
      .forEach((b) => add(b.name));
    inclinationCustomButtons
      .filter((b) => b.category === '場所' && !b.isVoice && b.name !== '音声入力')
      .forEach((b) => add(b.name));
    externalCustomButtons
      .filter((b) => b.category === '場所' && !b.isVoice && b.name !== '音声入力')
      .forEach((b) => add(b.name));
    DEFAULT_LOCATION_OPTIONS.forEach((n) => add(n));
    return names;
  }, [internalCustomButtons, inclinationCustomButtons, externalCustomButtons]);

  // 建物種別ベースの場所カテゴリー（タグ方式・1カテゴリー最大12個）
  const [locationCategories, setLocationCategories] = useState<LocationCategoryConfig[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LOCATION_CATEGORIES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      // ignore
    }
    return createInitialLocationCategories(allInternalAvailableLocations);
  });

  const [activeLocationCategoryId, setActiveLocationCategoryId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ACTIVE_LOCATION_CATEGORY);
      if (saved) return saved;
    } catch (e) {
      // ignore
    }
    return 'cat-house';
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LOCATION_CATEGORIES, JSON.stringify(locationCategories));
    } catch (e) {
      // ignore
    }
  }, [locationCategories]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ACTIVE_LOCATION_CATEGORY, activeLocationCategoryId);
    } catch (e) {
      // ignore
    }
  }, [activeLocationCategoryId]);

  const activeLocationCategory =
    locationCategories.find((c) => c.id === activeLocationCategoryId) || locationCategories[0];

  // カテゴリー設定モーダルから新しい場所ボタンを追加したとき、内部カスタムボタンへ自動登録
  const handleCreateLocationFromCategoryModal = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const alreadyInInternal = internalCustomButtons.some(
      (b) => b.name === trimmed && b.category === '場所'
    );
    if (!alreadyInInternal) {
      const newBtn: CustomButtonConfig = {
        id: `btn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        category: '場所',
        kanaGroup: detectKanaGroup(trimmed),
      };
      onChangeInternalCustomButtons([...internalCustomButtons, newBtn]);
    }
  };
  const activeLocation =
    selection.location.selectedLocation ?? (selection.location.isBuilding ? '建物' : null);
  const isFloorDisabled = activeLocation === '塀' || activeLocation === '土間';

  // ② 場所グループハンドラー（1つのみ選択・ラジオボタン）
  const handleLocationToggle = (locName: string) => {
    const nextLoc = activeLocation === locName ? null : locName;

    // カスタム「場所」ボタンの選択名一覧（カスタムボタン設定から取得）
    const customLocationNames = new Set(
      [...internalCustomButtons, ...externalCustomButtons, ...inclinationCustomButtons]
        .filter((b) => b.category === '場所' && !b.isVoice && b.name !== '音声入力')
        .map((b) => b.name)
    );

    // カスタム場所の選択を除去（ラジオ動作）
    const clearCustomLocation = (selections: string[]) =>
      selections.filter(
        (item) =>
          !customLocationNames.has(item) &&
          ![...customLocationNames].some((cn) => item.startsWith(cn) && /[①-⑳]$/.test(item))
      );

    onChangeSelection({
      ...selection,
      location: {
        ...selection.location,
        selectedLocation: nextLoc,
        isBuilding: nextLoc === '建物',
      },
      internalSelections: clearCustomLocation(selection.internalSelections || []),
      externalSelections: clearCustomLocation(selection.externalSelections || []),
      inclinationSelections: clearCustomLocation(selection.inclinationSelections || []),
    });
  };

  const handleFloor1Set = (rawVal: number) => {
    if (isFloorDisabled) return;
    const newVal = Math.max(0, rawVal);
    const isInc = (selection.mode || '外部') === '傾斜';
    const nextFloor2 = isInc ? 0 : Math.max(selection.location.floor2, newVal);
    onChangeSelection({
      ...selection,
      location: {
        ...selection.location,
        floor1: newVal,
        floor2: nextFloor2,
      },
    });
  };

  const handleFloor2Set = (rawVal: number) => {
    if (isFloorDisabled) return;
    const newVal = Math.max(0, rawVal);
    const nextFloor1 = Math.min(selection.location.floor1, newVal);
    onChangeSelection({
      ...selection,
      location: {
        ...selection.location,
        floor1: nextFloor1,
        floor2: newVal,
      },
    });
  };

  const handleFloor1Change = (delta: number) => {
    handleFloor1Set(selection.location.floor1 + delta);
  };

  const handleFloor2Change = (delta: number) => {
    handleFloor2Set(selection.location.floor2 + delta);
  };

  // ② 方向グループハンドラー（最大2つ選択、対向する「北・南」「西・東」は後から選択した方のみ有効）
  const handleDirectionToggle = (dir: string) => {
    const current = selection.directions;
    let next: string[];

    if (current.includes(dir)) {
      next = current.filter((d) => d !== dir);
    } else {
      // 対向する方位（北⇔南、西⇔東）がある場合、対向する方を解除して後から選択した方を有効にする
      const oppositeMap: Record<string, string> = {
        '北': '南',
        '南': '北',
        '西': '東',
        '東': '西',
      };
      const oppositeDir = oppositeMap[dir];
      const filtered = oppositeDir ? current.filter((d) => d !== oppositeDir) : current;

      if (filtered.length >= 2) {
        next = [filtered[filtered.length - 1], dir];
      } else {
        next = [...filtered, dir];
      }
    }

    onChangeSelection({
      ...selection,
      directions: next,
    });
  };

  // 外部モードの場所ラジアルメニュー用の並び済み生データ
  const getOrderedExternalLocationEntries = (): { key: string; name: string; isCustom: boolean }[] => {
    const customLocBtns = displayedCustomButtons.filter(
      (b) => b.category === '場所' && !b.isVoice && b.name !== '音声入力'
    );

    const available: { key: string; name: string; isCustom: boolean }[] = [
      ...DEFAULT_LOCATION_OPTIONS.map((name) => ({
        key: `default:場所:${name}`,
        name,
        isCustom: false,
      })),
      ...customLocBtns
        .filter((b) => !DEFAULT_LOCATION_OPTIONS.includes(b.name))
        .map((b) => ({
          key: `custom:${b.id}`,
          name: b.name,
          isCustom: true,
        })),
    ];

    const ordered: { key: string; name: string; isCustom: boolean }[] = [];
    const usedKeys = new Set<string>();

    locationOptions.forEach((optName) => {
      const match = available.find((it) => it.name === optName && !usedKeys.has(it.key));
      if (match) {
        ordered.push(match);
        usedKeys.add(match.key);
      }
    });

    available.forEach((it) => {
      if (!usedKeys.has(it.key)) {
        ordered.push(it);
        usedKeys.add(it.key);
      }
    });

    return ordered;
  };

  // 外部モードの場所ラジアルメニュー用の項目リストを生成（デフォルト場所 + カスタム場所、並び順反映）
  const buildExternalLocationRadialItems = (): RadialMenuItem[] => {
    const ordered = getOrderedExternalLocationEntries();

    return ordered.map((item) => {
      if (item.isCustom) {
        const selectedIndex = currentCustomSelections.findIndex(
          (sel) => sel === item.name || (sel.startsWith(item.name) && /[①-⑳]$/.test(sel))
        );
        const isSelected = selectedIndex !== -1;
        const displayLabel = isSelected ? currentCustomSelections[selectedIndex] : item.name;
        return {
          key: item.key,
          label: displayLabel,
          isSelected,
          onSelect: () => handleToggleCustomSelection(item.name),
        };
      }
      const customSameIdx = currentCustomSelections.findIndex(
        (sel) => sel === item.name || (sel.startsWith(item.name) && /[①-⑳]$/.test(sel))
      );
      const isCustomSameSelected = customSameIdx !== -1;
      return {
        key: item.key,
        label: item.name,
        isSelected: activeLocation === item.name || isCustomSameSelected,
        onSelect: () => {
          if (isCustomSameSelected && activeLocation !== item.name) {
            handleToggleCustomSelection(item.name);
          } else {
            handleLocationToggle(item.name);
          }
        },
      };
    });
  };

  // 部位ラジアルメニュー用の並び済み生データ
  const getOrderedPartEntries = (): { key: string; name: string; isCustom: boolean }[] => {
    const customPartBtns = displayedCustomButtons.filter(
      (b) => b.category === '部位' && !b.isVoice && b.name !== '音声入力'
    );

    const available: { key: string; name: string; isCustom: boolean }[] = [
      ...DEFAULT_PART_OPTIONS.map((name) => ({
        key: `default:部位:${name}`,
        name,
        isCustom: false,
      })),
      ...customPartBtns
        .filter((b) => !DEFAULT_PART_OPTIONS.includes(b.name))
        .map((b) => ({
          key: `custom:${b.id}`,
          name: b.name,
          isCustom: true,
        })),
    ];

    const ordered: { key: string; name: string; isCustom: boolean }[] = [];
    const usedKeys = new Set<string>();

    partOptions.forEach((optName) => {
      const match = available.find((it) => it.name === optName && !usedKeys.has(it.key));
      if (match) {
        ordered.push(match);
        usedKeys.add(match.key);
      }
    });

    available.forEach((it) => {
      if (!usedKeys.has(it.key)) {
        ordered.push(it);
        usedKeys.add(it.key);
      }
    });

    return ordered;
  };

  // 部位ラジアルメニュー用の項目リストを生成（デフォルト部位 + カスタム部位、並び順反映）
  const buildPartRadialItems = (): RadialMenuItem[] => {
    const ordered = getOrderedPartEntries();

    return ordered.map((item) => {
      if (item.isCustom) {
        const isSelected = currentCustomSelections.some(
          (sel) => sel === item.name || sel.replace(/^[左右上下]/, '') === item.name
        );
        return {
          key: item.key,
          label: item.name,
          isSelected,
          onSelect: () => handleToggleCustomSelection(item.name),
        };
      }
      const isCustomSameNameSelected = currentCustomSelections.some(
        (sel) => sel === item.name || sel.replace(/^[左右上下]/, '') === item.name
      );
      return {
        key: item.key,
        label: item.name,
        isSelected: selection.part === item.name || isCustomSameNameSelected,
        onSelect: () => {
          if (isCustomSameNameSelected && selection.part !== item.name) {
            handleToggleCustomSelection(item.name);
          } else {
            handlePartToggle(item.name);
          }
        },
      };
    });
  };

  // 内部・傾斜モードの場所ラジアルメニュー用項目リスト（選択中の建物種別カテゴリーに紐づく場所のみ）
  const buildCategorizedLocationRadialItems = (): RadialMenuItem[] => {
    const targetLocations = activeLocationCategory?.locations || [];
    const customLocNames = new Set(
      displayedCustomButtons
        .filter((b) => b.category === '場所' && !b.isVoice && b.name !== '音声入力')
        .map((b) => b.name)
    );

    return targetLocations.map((locName) => {
      const isCustomBtn = customLocNames.has(locName);
      const isDefaultBtn = DEFAULT_LOCATION_OPTIONS.includes(locName);

      if (isCustomBtn) {
        const selectedIndex = currentCustomSelections.findIndex(
          (sel) => sel === locName || (sel.startsWith(locName) && /[①-⑳]$/.test(sel))
        );
        const isSelected = selectedIndex !== -1;
        const displayLabel = isSelected ? currentCustomSelections[selectedIndex] : locName;
        return {
          key: `cat-loc:${locName}`,
          label: displayLabel,
          isSelected,
          onSelect: () => handleToggleCustomSelection(locName),
        };
      }

      if (isDefaultBtn) {
        return {
          key: `cat-loc-def:${locName}`,
          label: locName,
          isSelected: activeLocation === locName,
          onSelect: () => handleLocationToggle(locName),
        };
      }

      // カテゴリーには入っているがカスタムボタン未登録の名称の場合もそのままトグル可能にする
      const selectedIndex = currentCustomSelections.findIndex(
        (sel) => sel === locName || (sel.startsWith(locName) && /[①-⑳]$/.test(sel))
      );
      const isSelected = selectedIndex !== -1 || activeLocation === locName;
      return {
        key: `cat-loc-extra:${locName}`,
        label: selectedIndex !== -1 ? currentCustomSelections[selectedIndex] : locName,
        isSelected,
        onSelect: () => handleLocationToggle(locName),
      };
    });
  };

  // 表示中ラジアル項目配列の2要素を入れ替え、非表示の既存並び順も末尾に保持
  const swapInOrderedOptions = (
    currentOrder: string[],
    visibleNames: string[],
    fromIdx: number,
    toIdx: number
  ): string[] => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= visibleNames.length ||
      toIdx >= visibleNames.length
    ) {
      return currentOrder;
    }
    const swappedVisible = [...visibleNames];
    const tmp = swappedVisible[fromIdx];
    swappedVisible[fromIdx] = swappedVisible[toIdx];
    swappedVisible[toIdx] = tmp;
    const visibleSet = new Set(swappedVisible);
    const rest = currentOrder.filter((name) => !visibleSet.has(name));
    return [...swappedVisible, ...rest];
  };

  // ラジアル上での2タップ入れ替え：外部モードの場所
  const handleSwapExternalLocations = (fromIdx: number, toIdx: number) => {
    const visibleNames = getOrderedExternalLocationEntries().map((it) => it.name);
    const next = swapInOrderedOptions(locationOptions, visibleNames, fromIdx, toIdx);
    setLocationOptions(next);
    localStorage.setItem(STORAGE_KEY_LOCATION_ORDER, JSON.stringify(next));
  };

  // ラジアル上での2タップ入れ替え：内部・傾斜モードの場所（アクティブカテゴリー）
  const handleSwapCategorizedLocations = (fromIdx: number, toIdx: number) => {
    if (!activeLocationCategory || fromIdx === toIdx) return;
    const locs = [...activeLocationCategory.locations];
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= locs.length || toIdx >= locs.length) return;
    const tmp = locs[fromIdx];
    locs[fromIdx] = locs[toIdx];
    locs[toIdx] = tmp;
    setLocationCategories((prev) =>
      prev.map((cat) =>
        cat.id === activeLocationCategory.id ? { ...cat, locations: locs } : cat
      )
    );
  };

  // ラジアル上での2タップ入れ替え：部位
  const handleSwapParts = (fromIdx: number, toIdx: number) => {
    const visibleNames = getOrderedPartEntries().map((it) => it.name);
    const next = swapInOrderedOptions(partOptions, visibleNames, fromIdx, toIdx);
    setPartOptions(next);
    localStorage.setItem(STORAGE_KEY_PART_ORDER, JSON.stringify(next));
  };

  // 現在選択中の場所ラベル（別カテゴリーで選択中の場合でも中央円形ボタンに表示するため）
  const getCurrentSelectedLocationLabel = (): string => {
    const customLocNames = new Set(
      [...internalCustomButtons, ...externalCustomButtons, ...inclinationCustomButtons]
        .filter((b) => b.category === '場所' && !b.isVoice && b.name !== '音声入力')
        .map((b) => b.name)
    );
    const selectedCustomLoc = currentCustomSelections.find(
      (sel) =>
        customLocNames.has(sel) ||
        Array.from(customLocNames).some((cn) => sel.startsWith(cn) && /[①-⑳]$/.test(sel))
    );
    if (selectedCustomLoc) return selectedCustomLoc;
    if (activeLocation) return activeLocation;
    return '';
  };

  // ラジアルメニュー用ボタンを横並びにまとめて描画（全モード共通: 場所・方向・部位の3つ、内部・傾斜は上部に建物種別カテゴリー切替チップ付き）
  const renderRadialMenuSection = (isExternalMode: boolean) => (
    <section
      style={{
        border: '2px solid var(--border-color)',
        borderRadius: '8px',
        padding: '10px 12px',
        backgroundColor: '#ffffff',
      }}
    >
      <div
        style={{
          fontWeight: 'bold',
          fontSize: '0.9rem',
          marginBottom: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '6px',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Compass size={17} />
          ②場所・③方向・④部位
        </span>
        <span style={{ fontSize: '0.73rem', color: '#666', fontWeight: 'normal' }}>
          ※タップ / 長押しスライドで選択
        </span>
      </div>

      {/* 内部・傾斜モード用：建物種別カテゴリー切替チップ ＋ 設定ボタン */}
      {!isExternalMode && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '10px',
            paddingBottom: '8px',
            borderBottom: '1px solid #e2e8f0',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              overflowX: 'auto',
              flex: 1,
              paddingBottom: '2px',
            }}
          >
            {locationCategories.map((cat) => {
              const isActive = activeLocationCategory?.id === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveLocationCategoryId(cat.id)}
                  style={{
                    padding: '4px 10px',
                    fontSize: '0.78rem',
                    fontWeight: 'bold',
                    borderRadius: '14px',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    border: isActive ? '2px solid #2563eb' : '1.5px solid #cbd5e1',
                    backgroundColor: isActive ? '#2563eb' : '#f8fafc',
                    color: isActive ? '#ffffff' : '#334155',
                    cursor: 'pointer',
                  }}
                >
                  {cat.name}
                  <span style={{ fontSize: '0.68rem', marginLeft: '3px', opacity: 0.85 }}>
                    ({cat.locations.length})
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setIsLocationCategoryModalOpen(true)}
            title="場所カテゴリーの編集・割当（最大12個）"
            style={{
              padding: '4px 8px',
              fontSize: '0.75rem',
              fontWeight: 'bold',
              borderRadius: '6px',
              border: '1.5px solid #94a3b8',
              backgroundColor: '#ffffff',
              color: '#334155',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
            }}
          >
            <Settings size={13} />
            設定
          </button>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '14px',
          padding: '2px 0',
          touchAction: 'pan-y',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', width: '72px', flexShrink: 0 }}>
          <span
            style={{
              fontSize: '0.76rem',
              fontWeight: 'bold',
              color: '#334155',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '3px',
              whiteSpace: 'nowrap',
              maxWidth: '108px',
            }}
          >
            <MapPin size={13} style={{ flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {isExternalMode ? '② 場所' : `② ${activeLocationCategory?.name || '場所'}`}
            </span>
          </span>
          {isExternalMode ? (
            <PartRadialMenu
              items={buildExternalLocationRadialItems()}
              placeholderLabel="場所"
              triggerIcon={<MapPin size={22} />}
              triggerTitle="タップまたは長押しスライドで場所を選択"
              emptyMessage="場所未登録"
              onSwapItems={handleSwapExternalLocations}
            />
          ) : (
            <PartRadialMenu
              items={buildCategorizedLocationRadialItems()}
              placeholderLabel="場所"
              triggerIcon={<MapPin size={22} />}
              triggerTitle={`タップまたは長押しスライドで「${activeLocationCategory?.name || '場所'}」を選択`}
              overrideSelectionLabel={getCurrentSelectedLocationLabel()}
              onEmptyClick={() => setIsLocationCategoryModalOpen(true)}
              emptyMessage="場所未割当"
              onSwapItems={handleSwapCategorizedLocations}
            />
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', width: '72px', flexShrink: 0 }}>
          <span
            style={{
              fontSize: '0.76rem',
              fontWeight: 'bold',
              color: '#334155',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '3px',
              whiteSpace: 'nowrap',
            }}
          >
            <Compass size={13} style={{ flexShrink: 0 }} />
            ③ 方向
          </span>
          <DirectionRadialMenu
            selectedDirections={selection.directions}
            onSelectDirections={handleDirectionsSet}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', width: '72px', flexShrink: 0 }}>
          <span
            style={{
              fontSize: '0.76rem',
              fontWeight: 'bold',
              color: '#334155',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '3px',
              whiteSpace: 'nowrap',
            }}
          >
            <Box size={13} style={{ flexShrink: 0 }} />
            ④ 部位
          </span>
          <PartRadialMenu
            items={buildPartRadialItems()}
            emptyMessage="部位未登録"
            onSwapItems={handleSwapParts}
          />
        </div>
      </div>
    </section>
  );

  // ラジアルメニュー用：方位配列を直接設定
  const handleDirectionsSet = (dirs: string[]) => {
    onChangeSelection({
      ...selection,
      directions: dirs,
    });
  };

  // ③ 部位グループハンドラー（単一選択）
  const handlePartToggle = (partName: string) => {
    const nextPart = selection.part === partName ? null : partName;
    onChangeSelection({
      ...selection,
      part: nextPart,
    });
  };

  // ④ 損傷グループハンドラー（最大2つ選択）
  const handleDamageToggle = (damageName: string) => {
    const current = selection.damages || [];
    const baseName = damageName.replace(/^[左右上下]/, '');
    const exists = current.find(
      (d) => d.name === damageName || d.name.replace(/^[左右上下]/, '') === baseName
    );

    let next: DamageItem[];
    if (exists) {
      next = current.filter(
        (d) => d.name !== damageName && d.name.replace(/^[左右上下]/, '') !== baseName
      );
    } else {
      const newItem: DamageItem = { name: damageName, valueW: 0, valueL: 0 };
      if (selection.situationButton) {
        // 「現況」「全景」が選択されていたら解除してこの損傷1つのみ選択
        next = [newItem];
      } else if (current.length >= 2) {
        next = [current[1], newItem];
      } else {
        next = [...current, newItem];
      }
    }

    const activeDamageNames = new Set(next.map((d) => d.name.replace(/^[左右上下]/, '')));
    const nextCustomSelections = currentCustomSelections.filter((name) => {
      const customBase = name.replace(/[①-⑳]/g, '').replace(/^[左右上下]/, '');
      const btnConfig = displayedCustomButtons.find((b) => b.name === name || b.name === customBase);
      if (btnConfig?.category === '損傷') {
        return activeDamageNames.has(name) || activeDamageNames.has(customBase);
      }
      return true;
    });
    const nextCustomDamages = currentCustomDamages.filter((d) =>
      activeDamageNames.has(d.name) || activeDamageNames.has(d.name.replace(/^[左右上下]/, ''))
    );

    const nextSituationButton = null;

    if (isModeInternal) {
      onChangeSelection({
        ...selection,
        damages: next,
        internalSelections: nextCustomSelections,
        internalDamages: nextCustomDamages,
        situationButton: nextSituationButton,
      });
    } else if (isModeInclination) {
      onChangeSelection({
        ...selection,
        damages: next,
        inclinationSelections: nextCustomSelections,
        situationButton: nextSituationButton,
      });
    } else {
      onChangeSelection({
        ...selection,
        damages: next,
        externalSelections: nextCustomSelections,
        externalDamages: nextCustomDamages,
        situationButton: nextSituationButton,
      });
    }
  };

  // 損傷が1つのみ選択されている時に「左右」「上下」ボタン押下で同名損傷2を追加
  const handleDamageDirectionPreset = (directionType: '左右' | '上下') => {
    const current = selection.damages || [];
    if (current.length !== 1) return;

    const item1 = current[0];
    const baseName = item1.name.replace(/^[左右上下]/, '');

    const prefix1 = directionType === '左右' ? '右' : '上';
    const prefix2 = directionType === '左右' ? '左' : '下';

    const damage1: DamageItem = { ...item1, name: `${prefix1}${baseName}` };
    const damage2: DamageItem = { name: `${prefix2}${baseName}`, valueW: 0, valueL: 0 };

    const next = [damage1, damage2];

    onChangeSelection({
      ...selection,
      damages: next,
      situationButton: null,
    });
  };

  // 損傷のW数値変更
  const handleDamageValueWChange = (index: number, delta: number) => {
    const current = [...(selection.damages || [])];
    if (!current[index]) return;

    const currentVal = current[index].valueW || 0;
    const newVal = Math.max(0, parseFloat((currentVal + delta).toFixed(1)));
    current[index] = { ...current[index], valueW: newVal };

    onChangeSelection({
      ...selection,
      damages: current,
      situationButton: null,
    });
  };

  const handleDamageValueWInput = (index: number, rawVal: string) => {
    const current = [...(selection.damages || [])];
    if (!current[index]) return;

    const parsed = Math.max(0, parseFloat(rawVal) || 0);
    current[index] = { ...current[index], valueW: parsed };

    onChangeSelection({
      ...selection,
      damages: current,
      situationButton: null,
    });
  };

  // 損傷のL数値変更
  const handleDamageValueLChange = (index: number, delta: number) => {
    const current = [...(selection.damages || [])];
    if (!current[index]) return;

    const currentVal = current[index].valueL || 0;
    const newVal = Math.max(0, parseFloat((currentVal + delta).toFixed(1)));
    current[index] = { ...current[index], valueL: newVal };

    onChangeSelection({
      ...selection,
      damages: current,
      situationButton: null,
    });
  };

  const handleDamageValueLInput = (index: number, rawVal: string) => {
    const current = [...(selection.damages || [])];
    if (!current[index]) return;

    const parsed = Math.max(0, parseFloat(rawVal) || 0);
    current[index] = { ...current[index], valueL: parsed };

    onChangeSelection({
      ...selection,
      damages: current,
      situationButton: null,
    });
  };

  // 損傷の「以下(<)」トグル切り替え
  const handleDamageLessThanToggle = (index: number) => {
    const current = [...(selection.damages || [])];
    if (!current[index]) return;

    const nextLessThan = !current[index].isLessThan;
    const nextW = nextLessThan ? 0.5 : current[index].valueW;

    current[index] = {
      ...current[index],
      isLessThan: nextLessThan,
      valueW: nextW,
    };

    onChangeSelection({
      ...selection,
      damages: current,
      situationButton: null,
    });
  };

  // 損傷の「L有」トグル切り替え
  const handleDamageLHasToggle = (index: number) => {
    const current = [...(selection.damages || [])];
    if (!current[index]) return;

    const currentHasL = current[index].hasL || (current[index].valueL || 0) > 0;
    const nextHasL = !currentHasL;
    current[index] = {
      ...current[index],
      hasL: nextHasL,
      valueL: nextHasL ? current[index].valueL : 0,
    };

    onChangeSelection({
      ...selection,
      damages: current,
      situationButton: null,
    });
  };

  // 損傷の50設定
  const handleDamage50Set = (index: number) => {
    const current = [...(selection.damages || [])];
    if (!current[index]) return;

    const curW = current[index].valueW || 0;
    const nextW = curW === 50 ? 0 : 50;
    const nextPreset = (current[index].preset === '全般' || current[index].preset === '全体') ? null : current[index].preset;
    current[index] = { ...current[index], valueW: nextW, preset: nextPreset };

    onChangeSelection({
      ...selection,
      damages: current,
      situationButton: null,
    });
  };

  // 損傷のプリセット(全体 / 多数)切り替え
  const handleDamagePresetToggle = (index: number, presetType: '全体' | '多数') => {
    const current = [...(selection.damages || [])];
    if (!current[index]) return;

    const isCurrentPreset = current[index].preset === presetType || (presetType === '全体' && current[index].preset === '全般');
    const nextPreset = isCurrentPreset ? null : presetType;
    current[index] = { ...current[index], preset: nextPreset };

    onChangeSelection({
      ...selection,
      damages: current,
      situationButton: null,
    });
  };

  // 開閉不良ボタン押下ハンドラー（独自仕様：ポップアップ表示）
  const handleOpenFailureButtonClick = () => {
    const current = selection.damages || [];
    const existingIndex = current.findIndex(
      (d) => d.name === '開閉不良' || d.name.replace(/^[左右上下]/, '') === '開閉不良'
    );

    if (existingIndex !== -1) {
      setOpenFailureTargetIndex(existingIndex);
      setIsOpenFailureModalOpen(true);
    } else {
      const newItem: DamageItem = { name: '開閉不良', valueW: 0, valueL: 0, preset: null };
      let next: DamageItem[];
      if (selection.situationButton) {
        next = [newItem];
      } else if (current.length >= 2) {
        next = [current[1], newItem];
      } else {
        next = [...current, newItem];
      }

      const activeDamageNames = new Set(next.map((d) => d.name.replace(/^[左右上下]/, '')));
      const nextCustomSelections = currentCustomSelections.filter((name) => {
        const customBase = name.replace(/[①-⑳]/g, '').replace(/^[左右上下]/, '');
        const btnConfig = displayedCustomButtons.find((b) => b.name === name || b.name === customBase);
        if (btnConfig?.category === '損傷') {
          return activeDamageNames.has(name) || activeDamageNames.has(customBase);
        }
        return true;
      });
      const nextCustomDamages = currentCustomDamages.filter((d) =>
        activeDamageNames.has(d.name) || activeDamageNames.has(d.name.replace(/^[左右上下]/, ''))
      );

      if (isModeInternal) {
        onChangeSelection({
          ...selection,
          damages: next,
          internalSelections: nextCustomSelections,
          internalDamages: nextCustomDamages,
          situationButton: null,
        });
      } else {
        onChangeSelection({
          ...selection,
          damages: next,
          externalSelections: nextCustomSelections,
          externalDamages: nextCustomDamages,
          situationButton: null,
        });
      }

      setOpenFailureTargetIndex(next.length - 1);
      setIsOpenFailureModalOpen(true);
    }
  };

  const handleSelectOpenFailurePreset = (preset: string) => {
    const current = [...(selection.damages || [])];
    const targetIdx = openFailureTargetIndex !== null
      ? openFailureTargetIndex
      : current.findIndex((d) => d.name === '開閉不良' || d.name.replace(/^[左右上下]/, '') === '開閉不良');

    if (targetIdx !== -1 && current[targetIdx]) {
      current[targetIdx] = {
        ...current[targetIdx],
        preset,
      };
      onChangeSelection({
        ...selection,
        damages: current,
        situationButton: null,
      });
    }
    setIsOpenFailureModalOpen(false);
  };

  const handleClearOpenFailurePreset = () => {
    const current = [...(selection.damages || [])];
    const targetIdx = openFailureTargetIndex !== null
      ? openFailureTargetIndex
      : current.findIndex((d) => d.name === '開閉不良' || d.name.replace(/^[左右上下]/, '') === '開閉不良');

    if (targetIdx !== -1 && current[targetIdx]) {
      current[targetIdx] = {
        ...current[targetIdx],
        preset: null,
      };
      onChangeSelection({
        ...selection,
        damages: current,
        situationButton: null,
      });
    }
    setIsOpenFailureModalOpen(false);
  };

  const handleRemoveOpenFailureDamage = () => {
    const current = selection.damages || [];
    const targetIdx = openFailureTargetIndex !== null
      ? openFailureTargetIndex
      : current.findIndex((d) => d.name === '開閉不良' || d.name.replace(/^[左右上下]/, '') === '開閉不良');

    if (targetIdx !== -1 && current[targetIdx]) {
      handleDamageToggle(current[targetIdx].name);
    }
    setIsOpenFailureModalOpen(false);
  };

  const currentMode = selection.mode || '外部';
  const isModeInternal = currentMode === '内部';
  const isModeInclination = currentMode === '傾斜';

  const customButtons = isModeInternal
    ? internalCustomButtons
    : isModeInclination
      ? inclinationCustomButtons
      : externalCustomButtons;

  const onChangeCustomButtons = isModeInternal
    ? onChangeInternalCustomButtons
    : isModeInclination
      ? onChangeInclinationCustomButtons
      : onChangeExternalCustomButtons;

  // 傾斜モード表示用: 傾斜カスタムボタン + 外部/内部の「場所」カテゴリボタン（重複排除）
  const displayedCustomButtons = useMemo(() => {
    if (isModeInternal) return internalCustomButtons;
    if (isModeInclination) {
      const incBtns = inclinationCustomButtons || [];
      const locationBtns: CustomButtonConfig[] = [];
      const seenNames = new Set(incBtns.map((b) => b.name));

      [...(internalCustomButtons || []), ...(externalCustomButtons || [])].forEach((b) => {
        if (b.category === '場所' && !seenNames.has(b.name)) {
          seenNames.add(b.name);
          locationBtns.push(b);
        }
      });
      return [...incBtns, ...locationBtns];
    }
    return externalCustomButtons;
  }, [isModeInternal, isModeInclination, internalCustomButtons, externalCustomButtons, inclinationCustomButtons]);

  const currentCustomSelections = isModeInternal
    ? (selection.internalSelections || [])
    : isModeInclination
      ? (selection.inclinationSelections || [])
      : (selection.externalSelections || []);

  const currentCustomDamages = isModeInternal
    ? (selection.internalDamages || [])
    : isModeInclination
      ? (selection.inclinationValues || [])
      : (selection.externalDamages || []);

  // 選択中の場所（固定場所またはカスタム場所の名称）
  const selectedLocationName = useMemo(() => {
    if (activeLocation) return activeLocation;
    const customLocBtns = displayedCustomButtons.filter(
      (b) => b.category === '場所' && !b.isVoice && b.name !== '音声入力'
    );
    const sel = (currentCustomSelections || []).find((item) => {
      const base = item.replace(/[①-⑳]$/, '');
      return customLocBtns.some((b) => b.name === item || b.name === base);
    });
    if (sel) {
      return sel.replace(/[①-⑳]$/, '');
    }
    return null;
  }, [activeLocation, displayedCustomButtons, currentCustomSelections]);

  // 現在選択中の場所が属する五十音行
  const currentSelectedInternalLocationKana = useMemo(() => {
    if (!selectedLocationName) return null;
    const btn = displayedCustomButtons.find(
      (b) => b.name === selectedLocationName && b.category === '場所'
    );
    return btn?.kanaGroup || detectKanaGroup(selectedLocationName);
  }, [selectedLocationName, displayedCustomButtons]);

  // 内部モード・傾斜モードの場所グループ用アクティブ五十音行
  const [activeInternalKanaGroup, setActiveInternalKanaGroup] = useState<KanaGroup>(() => {
    return currentSelectedInternalLocationKana || 'あ';
  });

  // 選択中の部屋が変わった際に該当行を自動アクティブ化
  const prevSelectedKanaRef = useRef<KanaGroup | null>(currentSelectedInternalLocationKana);
  useEffect(() => {
    if (
      currentSelectedInternalLocationKana &&
      currentSelectedInternalLocationKana !== prevSelectedKanaRef.current
    ) {
      setActiveInternalKanaGroup(currentSelectedInternalLocationKana);
      prevSelectedKanaRef.current = currentSelectedInternalLocationKana;
    }
  }, [currentSelectedInternalLocationKana]);

  // ⑤ 状況グループボタン切り替え（「現況」「全景」のみ単独選択、他損傷は排他的に解除）
  const handleSituationToggle = (buttonType: '全景' | '現況') => {
    const isCurrentlySelected = selection.situationButton === buttonType;
    const nextBtn = isCurrentlySelected ? null : buttonType;

    if (nextBtn) {
      // 「現況」「全景」を選択時：他のすべての損傷選択を解除
      const damageCustomNames = new Set(
        displayedCustomButtons.filter((b) => b.category === '損傷').map((b) => b.name)
      );
      const cleanCustomSelections = (selections: string[]) =>
        selections.filter((name) => {
          const customBase = name.replace(/[①-⑳]/g, '').replace(/^[左右上下]/, '');
          return !damageCustomNames.has(name) && !damageCustomNames.has(customBase);
        });

      if (isModeInternal) {
        onChangeSelection({
          ...selection,
          damages: [],
          internalSelections: cleanCustomSelections(selection.internalSelections || []),
          internalDamages: [],
          situationButton: nextBtn,
        });
      } else if (isModeInclination) {
        onChangeSelection({
          ...selection,
          damages: [],
          inclinationSelections: cleanCustomSelections(selection.inclinationSelections || []),
          situationButton: nextBtn,
        });
      } else {
        onChangeSelection({
          ...selection,
          damages: [],
          externalSelections: cleanCustomSelections(selection.externalSelections || []),
          externalDamages: [],
          situationButton: nextBtn,
        });
      }
    } else {
      // 解除
      onChangeSelection({
        ...selection,
        situationButton: null,
      });
    }
  };

  // 傾斜数値操作用
  const currentInclinationValues = selection.inclinationValues || [];

  const updateInclinationValues = (newValues: DamageItem[]) => {
    onChangeSelection({
      ...selection,
      inclinationValues: newValues,
    });
  };

  const handleInclinationValueChange = (index: number, delta: number) => {
    const list = [...currentInclinationValues];
    while (list.length <= index) {
      list.push({ name: `傾斜${list.length + 1}`, valueW: 0, valueL: 0 });
    }
    const curVal = list[index].valueW || 0;
    const newVal = curVal + delta;
    list[index] = {
      ...list[index],
      valueW: Number.isInteger(newVal) ? newVal : parseFloat(newVal.toFixed(1)),
    };
    updateInclinationValues(list);
  };

  const handleInclinationValueInput = (index: number, rawVal: string) => {
    const list = [...currentInclinationValues];
    while (list.length <= index) {
      list.push({ name: `傾斜${list.length + 1}`, valueW: 0, valueL: 0 });
    }
    const parsed = parseFloat(rawVal) || 0;
    list[index] = {
      ...list[index],
      valueW: parsed,
    };
    updateInclinationValues(list);
  };

  const handleInclinationMinusToggle = (index: number) => {
    const list = [...currentInclinationValues];
    while (list.length <= index) {
      list.push({ name: `傾斜${list.length + 1}`, valueW: 0, valueL: 0 });
    }
    const curVal = list[index].valueW || 0;
    if (curVal === 0) {
      list[index] = {
        ...list[index],
        valueW: -1,
      };
    } else {
      list[index] = {
        ...list[index],
        valueW: -curVal,
      };
    }
    updateInclinationValues(list);
  };

  const handleInclinationDirectionToggle = (index: number, dir: string) => {
    const list = [...currentInclinationValues];
    while (list.length <= index) {
      list.push({ name: `傾斜${list.length + 1}`, valueW: 0, valueL: 0, directions: [] });
    }
    const currentDirs = list[index].directions || [];
    let nextDirs: string[];
    if (currentDirs.includes(dir)) {
      nextDirs = currentDirs.filter((d) => d !== dir);
    } else {
      nextDirs = [...currentDirs, dir];
    }

    const isSouthNorthBoth = (index === 0) && (nextDirs.includes('南') && nextDirs.includes('北'));
    const isEastWestBoth = (index === 1) && (nextDirs.includes('東') && nextDirs.includes('西'));
    const isBoth = isSouthNorthBoth || isEastWestBoth;

    list[index] = {
      ...list[index],
      directions: nextDirs,
      valueW: isBoth ? 0 : list[index].valueW,
    };
    updateInclinationValues(list);
  };

  const handleClearInclinationValues = () => {
    updateInclinationValues([]);
  };

  // 内部/外部/傾斜用ハンドラーとローカルステート
  const [newButtonName, setNewButtonName] = useState('');
  const [newButtonCategory, setNewButtonCategory] = useState<CustomButtonCategory>('部位');
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [locationModalBtn, setLocationModalBtn] = useState<CustomButtonConfig | null>(null);
  const touchTimerRef = useRef<NodeJS.Timeout | null>(null);

  // 外部用カスタムボタン管理エリアのアコーディオン開閉状態（使わない時は折りたたんで表示を小さく）
  const [isExternalCustomOpen, setIsExternalCustomOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('btn_text_gen_ext_custom_accordion');
      return saved !== null ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  const toggleExternalCustomOpen = () => {
    setIsExternalCustomOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('btn_text_gen_ext_custom_accordion', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // 内部用カスタムボタン管理エリアのアコーディオン開閉状態（使わない時は折りたたんで表示を小さく）
  const [isInternalCustomOpen, setIsInternalCustomOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('btn_text_gen_int_custom_accordion');
      return saved !== null ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  const toggleInternalCustomOpen = () => {
    setIsInternalCustomOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('btn_text_gen_int_custom_accordion', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // 傾斜用カスタムボタン管理エリアのアコーディオン開閉状態（使わない時は折りたたんで表示を小さく）
  const [isInclinationCustomOpen, setIsInclinationCustomOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('btn_text_gen_inc_custom_accordion');
      return saved !== null ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  const toggleInclinationCustomOpen = () => {
    setIsInclinationCustomOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('btn_text_gen_inc_custom_accordion', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // 状況グループのプリセットボタンハンドラー（現場、その他）
  const handleSituationPreset = (presetText: string) => {
    const isCurrentlyActive = selection.situationText === presetText;

    onChangeSelection({
      ...selection,
      situationText: isCurrentlyActive ? '' : presetText,
    });
  };

  // 家屋番号ポップアップの確定ハンドラー
  const handleConfirmSituationHouseText = (formattedText: string) => {
    onChangeSelection({
      ...selection,
      situationText: formattedText,
    });
  };

  // 家屋番号ポップアップのクリアハンドラー
  const handleClearSituationHouseText = () => {
    onChangeSelection({
      ...selection,
      situationText: '',
    });
  };

  // 音声入力による文字列登録ハンドラー
  const handleRegisterVoiceText = (voiceText: string, category: CustomButtonCategory) => {
    const newItem: VoiceInputItem = {
      id: `voice-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      text: voiceText,
      category,
    };
    const currentVoiceItems = selection.voiceItems || [];
    onChangeSelection({
      ...selection,
      voiceItems: [...currentVoiceItems, newItem],
    });
  };

  // 音声入力で追加された項目の削除ハンドラー
  const handleRemoveVoiceItem = (id: string) => {
    const currentVoiceItems = selection.voiceItems || [];
    onChangeSelection({
      ...selection,
      voiceItems: currentVoiceItems.filter((item) => item.id !== id),
    });
  };

  const handleToggleCustomSelection = (btnName: string) => {
    const btnConfig = displayedCustomButtons.find((b) => b.name === btnName);
    if (btnConfig?.isVoice || btnName === '音声入力') {
      setIsVoiceModalOpen(true);
      return;
    }
    if (btnConfig?.category === '場所') {
      // 内部モード、または傾斜モードで内部由来の場所ボタン → 部屋番号選択ポップアップを表示
      const isFromInternal = internalCustomButtons.some(
        (b) => b.name === btnName && b.category === '場所' && !b.isVoice
      );
      if (isModeInternal || (isModeInclination && isFromInternal)) {
        setLocationModalBtn(btnConfig);
      } else {
        // 外部モード、または傾斜モードで外部由来の場所ボタン → 部屋番号不要のため直接トグル
        const baseName = btnName;

        // カスタム「場所」ボタンの名前一覧（重複排除）
        const customLocationNames = new Set(
          [...internalCustomButtons, ...externalCustomButtons, ...inclinationCustomButtons]
            .filter((b) => b.category === '場所' && !b.isVoice && b.name !== '音声入力')
            .map((b) => b.name)
        );

        // 既存のカスタム場所選択を全モードから除去（ラジオ動作）
        const removeAllCustomLocations = (selections: string[]) =>
          selections.filter(
            (item) =>
              !customLocationNames.has(item) &&
              ![...customLocationNames].some((cn) => item.startsWith(cn) && /[①-⑳]$/.test(item))
          );

        // 現在のモードで対象ボタンが選択中かチェック
        const isCurrentlySelected = currentCustomSelections.some(
          (item) => item === baseName || (item.startsWith(baseName) && /[①-⑳]$/.test(item))
        );

        const makeNext = (selections: string[]) => {
          const cleaned = removeAllCustomLocations(selections);
          if (isCurrentlySelected) {
            // 選択中なら解除
            return cleaned;
          } else {
            // 未選択なら接尾辞なしで追加
            return [...cleaned, baseName];
          }
        };

        // 選択する場合は固定場所もクリア
        const nextLocation = !isCurrentlySelected
          ? { ...selection.location, selectedLocation: null, isBuilding: false }
          : selection.location;

        if (isModeInclination) {
          onChangeSelection({
            ...selection,
            location: nextLocation,
            internalSelections: removeAllCustomLocations(selection.internalSelections || []),
            externalSelections: removeAllCustomLocations(selection.externalSelections || []),
            inclinationSelections: makeNext(selection.inclinationSelections || []),
          });
        } else {
          onChangeSelection({
            ...selection,
            location: nextLocation,
            internalSelections: removeAllCustomLocations(selection.internalSelections || []),
            externalSelections: makeNext(selection.externalSelections || []),
            inclinationSelections: removeAllCustomLocations(selection.inclinationSelections || []),
          });
        }
      }
      return;
    }

    const baseName = btnName.replace(/[①-⑳]/g, '').replace(/^[左右上下]/, '');

    if (btnConfig?.category === '損傷') {
      const currentDamages = selection.damages || [];
      const exists = currentDamages.find(
        (d) => d.name === btnName || d.name.replace(/^[左右上下]/, '') === baseName
      );

      let nextDamages: DamageItem[];
      let nextCustomSelections: string[];

      if (exists) {
        nextDamages = currentDamages.filter(
          (d) => d.name !== btnName && d.name.replace(/^[左右上下]/, '') !== baseName
        );
        nextCustomSelections = currentCustomSelections.filter(
          (item) => item !== btnName && item.replace(/^[左右上下]/, '') !== baseName
        );
      } else {
        const existingCustomDamage = currentCustomDamages.find(
          (d) => d.name === btnName || d.name.replace(/^[左右上下]/, '') === baseName
        );
        const newItem: DamageItem = existingCustomDamage || { name: btnName, valueW: 0, valueL: 0 };

        if (selection.situationButton) {
          nextDamages = [newItem];
        } else if (currentDamages.length >= 2) {
          nextDamages = [currentDamages[1], newItem];
        } else {
          nextDamages = [...currentDamages, newItem];
        }

        const activeDamageNames = new Set(nextDamages.map((d) => d.name.replace(/^[左右上下]/, '')));
        nextCustomSelections = currentCustomSelections.filter((name) => {
          const customBase = name.replace(/[①-⑳]/g, '').replace(/^[左右上下]/, '');
          const config = displayedCustomButtons.find((b) => b.name === name || b.name === customBase);
          if (config?.category === '損傷') {
            return activeDamageNames.has(name) || activeDamageNames.has(customBase);
          }
          return true;
        });
        if (!nextCustomSelections.includes(btnName)) {
          nextCustomSelections.push(btnName);
        }
      }

      const updatedCustomDamages = currentCustomDamages.filter(
        (d) => d.name !== btnName && d.name.replace(/^[左右上下]/, '') !== baseName
      );
      if (!exists) {
        const itemToStore = nextDamages.find(
          (d) => d.name === btnName || d.name.replace(/^[左右上下]/, '') === baseName
        ) || { name: btnName, valueW: 0, valueL: 0 };
        updatedCustomDamages.push(itemToStore);
      }

      if (isModeInternal) {
        onChangeSelection({
          ...selection,
          damages: nextDamages,
          internalSelections: nextCustomSelections,
          internalDamages: updatedCustomDamages,
          situationButton: null,
        });
      } else if (isModeInclination) {
        onChangeSelection({
          ...selection,
          damages: nextDamages,
          inclinationSelections: nextCustomSelections,
          situationButton: null,
        });
      } else {
        onChangeSelection({
          ...selection,
          damages: nextDamages,
          externalSelections: nextCustomSelections,
          externalDamages: updatedCustomDamages,
          situationButton: null,
        });
      }
      return;
    }

    const isCurrentlySelected = currentCustomSelections.some(
      (item) => item === btnName || item.replace(/^[左右上下]/, '') === baseName
    );

    let nextSelections: string[];
    let nextDamages = [...currentCustomDamages];

    if (isCurrentlySelected) {
      nextSelections = currentCustomSelections.filter(
        (item) => item !== btnName && item.replace(/^[左右上下]/, '') !== baseName
      );
      nextDamages = currentCustomDamages.filter(
        (d) => d.name !== btnName && d.name.replace(/^[左右上下]/, '') !== baseName
      );
    } else {
      nextSelections = [...currentCustomSelections, btnName];
    }

    if (isModeInternal) {
      onChangeSelection({
        ...selection,
        internalSelections: nextSelections,
        internalDamages: nextDamages,
      });
    } else if (isModeInclination) {
      onChangeSelection({
        ...selection,
        inclinationSelections: nextSelections,
      });
    } else {
      onChangeSelection({
        ...selection,
        externalSelections: nextSelections,
        externalDamages: nextDamages,
      });
    }
  };

  // 場所ボタンの番号記号（①〜⑨）選択ハンドラー
  const handleSelectLocationNumber = (suffix: string | null) => {
    if (!locationModalBtn) return;

    const baseName = locationModalBtn.name;

    // カスタム「場所」ボタンの名前一覧（重複排除）
    const customLocationNames = new Set(
      [...internalCustomButtons, ...externalCustomButtons, ...inclinationCustomButtons]
        .filter((b) => b.category === '場所' && !b.isVoice && b.name !== '音声入力')
        .map((b) => b.name)
    );

    // 既存のカスタム場所選択を全て除去してラジオ動作を実現
    const removeAllCustomLocations = (selections: string[]) =>
      selections.filter(
        (item) =>
          !customLocationNames.has(item) &&
          ![...customLocationNames].some((cn) => item.startsWith(cn) && /[①-⑳]$/.test(item))
      );

    const makeNext = (selections: string[]) => {
      const cleaned = removeAllCustomLocations(selections);
      if (suffix === null) {
        // 選択解除
        return cleaned;
      } else {
        const newName = `${baseName}${suffix}`;
        return [...cleaned, newName];
      }
    };

    // 固定場所ボタンの選択もクリア（ラジオ動作）
    const nextLocation = suffix !== null
      ? { ...selection.location, selectedLocation: null, isBuilding: false }
      : selection.location;

    if (isModeInternal) {
      onChangeSelection({
        ...selection,
        location: nextLocation,
        internalSelections: makeNext(selection.internalSelections || []),
        externalSelections: removeAllCustomLocations(selection.externalSelections || []),
        inclinationSelections: removeAllCustomLocations(selection.inclinationSelections || []),
      });
    } else if (isModeInclination) {
      onChangeSelection({
        ...selection,
        location: nextLocation,
        internalSelections: removeAllCustomLocations(selection.internalSelections || []),
        externalSelections: removeAllCustomLocations(selection.externalSelections || []),
        inclinationSelections: makeNext(selection.inclinationSelections || []),
      });
    } else {
      onChangeSelection({
        ...selection,
        location: nextLocation,
        internalSelections: removeAllCustomLocations(selection.internalSelections || []),
        externalSelections: makeNext(selection.externalSelections || []),
        inclinationSelections: removeAllCustomLocations(selection.inclinationSelections || []),
      });
    }

    setLocationModalBtn(null);
  };

  // カスタム損傷数値 (W/L) 変更ヘルパー
  const updateCustomDamages = (newDamages: DamageItem[]) => {
    const currentDamages = [...(selection.damages || [])];
    const updatedDamages = currentDamages.map((d) => {
      const match = newDamages.find(
        (cd) => cd.name === d.name || cd.name.replace(/^[左右上下]/, '') === d.name.replace(/^[左右上下]/, '')
      );
      return match ? { ...d, ...match } : d;
    });

    if (isModeInternal) {
      onChangeSelection({
        ...selection,
        damages: updatedDamages,
        internalDamages: newDamages,
      });
    } else {
      onChangeSelection({
        ...selection,
        damages: updatedDamages,
        externalDamages: newDamages,
      });
    }
  };

  const handleCustomDamageWChange = (btnName: string, delta: number) => {
    const list = [...currentCustomDamages];
    let item = list.find((d) => d.name === btnName);
    if (!item) {
      item = { name: btnName, valueW: 0, valueL: 0 };
      list.push(item);
    }
    const currentVal = item.valueW || 0;
    item.valueW = Math.max(0, parseFloat((currentVal + delta).toFixed(1)));
    updateCustomDamages(list);
  };

  const handleCustomDamageWInput = (btnName: string, rawVal: string) => {
    const list = [...currentCustomDamages];
    let item = list.find((d) => d.name === btnName);
    if (!item) {
      item = { name: btnName, valueW: 0, valueL: 0 };
      list.push(item);
    }
    const parsed = Math.max(0, parseFloat(rawVal) || 0);
    item.valueW = parsed;
    updateCustomDamages(list);
  };

  const handleCustomDamageLChange = (btnName: string, delta: number) => {
    const list = [...currentCustomDamages];
    let item = list.find((d) => d.name === btnName);
    if (!item) {
      item = { name: btnName, valueW: 0, valueL: 0 };
      list.push(item);
    }
    const currentVal = item.valueL || 0;
    item.valueL = Math.max(0, parseFloat((currentVal + delta).toFixed(1)));
    updateCustomDamages(list);
  };

  const handleCustomDamageLInput = (btnName: string, rawVal: string) => {
    const list = [...currentCustomDamages];
    let item = list.find((d) => d.name === btnName);
    if (!item) {
      item = { name: btnName, valueW: 0, valueL: 0 };
      list.push(item);
    }
    const parsed = Math.max(0, parseFloat(rawVal) || 0);
    item.valueL = parsed;
    updateCustomDamages(list);
  };

  const handleCustomDamageLessThanToggle = (btnName: string) => {
    const list = [...currentCustomDamages];
    let item = list.find((d) => d.name === btnName);
    if (!item) {
      item = { name: btnName, valueW: 0, valueL: 0 };
      list.push(item);
    }
    const nextLessThan = !item.isLessThan;
    item.isLessThan = nextLessThan;
    if (nextLessThan) {
      item.valueW = 0.5;
    }
    updateCustomDamages(list);
  };

  const handleCustomDamageLHasToggle = (btnName: string) => {
    const list = [...currentCustomDamages];
    let item = list.find((d) => d.name === btnName);
    if (!item) {
      item = { name: btnName, valueW: 0, valueL: 0 };
      list.push(item);
    }
    const currentHasL = item.hasL || (item.valueL || 0) > 0;
    item.hasL = !currentHasL;
    if (!item.hasL) {
      item.valueL = 0;
    }
    updateCustomDamages(list);
  };

  const handleCustomDamage50Set = (btnName: string) => {
    const list = [...currentCustomDamages];
    let item = list.find((d) => d.name === btnName);
    if (!item) {
      item = { name: btnName, valueW: 0, valueL: 0 };
      list.push(item);
    }
    const curW = item.valueW || 0;
    item.valueW = curW === 50 ? 0 : 50;
    if (item.preset === '全般' || item.preset === '全体') {
      item.preset = null;
    }
    updateCustomDamages(list);
  };

  const handleCustomDamagePresetToggle = (btnName: string, presetType: '全体' | '多数') => {
    const list = [...currentCustomDamages];
    let item = list.find((d) => d.name === btnName);
    if (!item) {
      item = { name: btnName, valueW: 0, valueL: 0 };
      list.push(item);
    }
    const isCurrentPreset = item.preset === presetType || (presetType === '全体' && item.preset === '全般');
    item.preset = isCurrentPreset ? null : presetType;
    updateCustomDamages(list);
  };

  const handleCustomDamageDirectionPreset = (btnName: string, directionType: '左右' | '上下') => {
    const selectedDamageButtons = currentCustomSelections
      .map((name) => {
        const baseName = name.replace(/[①-⑳]/g, '').replace(/^[左右上下]/, '');
        return displayedCustomButtons.find((b) => b.name === name || b.name === baseName);
      })
      .filter((b): b is CustomButtonConfig => !!b && b.category === '損傷');

    if (selectedDamageButtons.length !== 1) return;

    const baseName = btnName.replace(/^[左右上下]/, '');
    const prefix1 = directionType === '左右' ? '右' : '上';
    const prefix2 = directionType === '左右' ? '左' : '下';

    const name1 = `${prefix1}${baseName}`;
    const name2 = `${prefix2}${baseName}`;

    const nextSelections = currentCustomSelections.map((item) => {
      if (item === btnName || item.replace(/^[左右上下]/, '') === baseName) {
        return name1;
      }
      return item;
    });
    if (!nextSelections.includes(name2)) {
      nextSelections.push(name2);
    }

    const item1 = currentCustomDamages.find((d) => d.name === btnName || d.name.replace(/^[左右上下]/, '') === baseName) || {
      name: btnName,
      valueW: 0,
      valueL: 0,
    };

    const damage1: DamageItem = { ...item1, name: name1 };
    const damage2: DamageItem = { name: name2, valueW: 0, valueL: 0 };

    const nextDamages = currentCustomDamages.filter(
      (d) => d.name !== btnName && d.name.replace(/^[左右上下]/, '') !== baseName
    );
    nextDamages.push(damage1, damage2);

    if (isModeInternal) {
      onChangeSelection({
        ...selection,
        damages: nextDamages,
        internalSelections: nextSelections,
        internalDamages: nextDamages,
      });
    } else if (isModeInclination) {
      onChangeSelection({
        ...selection,
        damages: nextDamages,
        inclinationSelections: nextSelections,
      });
    } else {
      onChangeSelection({
        ...selection,
        damages: nextDamages,
        externalSelections: nextSelections,
        externalDamages: nextDamages,
      });
    }
  };

  const handleAddCustomButton = () => {
    const name = newButtonName.trim();
    if (!name) return;
    if (customButtons.some((b) => b.name === name)) {
      alert('そのボタン名は既に登録されています。');
      return;
    }
    const prefix = isModeInternal ? 'int' : isModeInclination ? 'inc' : 'ext';
    const detectedKana = newButtonCategory === '場所' ? detectKanaGroup(name) : undefined;
    const newBtn: CustomButtonConfig = {
      id: `${prefix}-btn-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      name,
      category: newButtonCategory,
      kanaGroup: detectedKana,
    };
    onChangeCustomButtons([...customButtons, newBtn]);
    if ((isModeInternal || isModeInclination) && newButtonCategory === '場所' && detectedKana) {
      setActiveInternalKanaGroup(detectedKana);
    }
    setNewButtonName('');
  };

  const handleToggleCategory = (id: string) => {
    const target = customButtons.find((b) => b.id === id);
    if (target?.isVoice || target?.name === '音声入力') return;

    const updated = customButtons.map((btn) => {
      if (btn.id === id) {
        const categories: CustomButtonCategory[] = isModeInclination
          ? ['部位', '場所', '階数']
          : ['損傷', '場所', '階数', '部位'];

        if (btn.category === '未定義' || !categories.includes(btn.category)) {
          const nextCat = categories[0];
          return {
            ...btn,
            category: nextCat,
            kanaGroup: nextCat === '場所' ? btn.kanaGroup || detectKanaGroup(btn.name) : btn.kanaGroup,
          };
        }
        const currentIdx = categories.indexOf(btn.category);
        const nextCat = categories[(currentIdx + 1) % categories.length];
        return {
          ...btn,
          category: nextCat,
          kanaGroup: nextCat === '場所' ? btn.kanaGroup || detectKanaGroup(btn.name) : btn.kanaGroup,
        };
      }
      return btn;
    });
    onChangeCustomButtons(updated);
  };

  const handleRemoveCustomButton = (id: string, name: string) => {
    const target = customButtons.find((b) => b.id === id);
    if (target?.isVoice || name === '音声入力') {
      alert('音声入力ボタンは削除できません。');
      return;
    }
    if (!confirm(`「${name}」ボタンを削除してもよろしいですか？`)) return;
    onChangeCustomButtons(customButtons.filter((b) => b.id !== id));
    if (currentCustomSelections.some((item) => item === name || item.startsWith(name))) {
      const nextSelections = currentCustomSelections.filter((item) => !item.startsWith(name));
      const nextDamages = currentCustomDamages.filter((item) => item.name !== name);
      if (isModeInternal) {
        onChangeSelection({
          ...selection,
          internalSelections: nextSelections,
          internalDamages: nextDamages,
        });
      } else if (isModeInclination) {
        onChangeSelection({
          ...selection,
          inclinationSelections: nextSelections,
        });
      } else {
        onChangeSelection({
          ...selection,
          externalSelections: nextSelections,
          externalDamages: nextDamages,
        });
      }
    }
  };

  const handleMoveCustomButton = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= customButtons.length) return;
    const nextButtons = [...customButtons];
    const temp = nextButtons[index];
    nextButtons[index] = nextButtons[nextIndex];
    nextButtons[nextIndex] = temp;
    onChangeCustomButtons(nextButtons);
  };

  // ドラッグ＆ドロップ並び替え (HTML5 & タッチ長押し)
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIdx(index);
    e.dataTransfer.setData('text/plain', String(index));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, dropIdx: number) => {
    e.preventDefault();
    const fromIdx = draggedIdx !== null ? draggedIdx : Number(e.dataTransfer.getData('text/plain'));
    if (!isNaN(fromIdx) && fromIdx !== dropIdx && fromIdx >= 0 && fromIdx < customButtons.length) {
      const updated = [...customButtons];
      const [moved] = updated.splice(fromIdx, 1);
      updated.splice(dropIdx, 0, moved);
      onChangeCustomButtons(updated);
    }
    setDraggedIdx(null);
  };

  // 各グループ固定ボタンの並び順ステート（localStorage連動）
  const [locationOptions, setLocationOptions] = useState<string[]>(() =>
    loadOrderedList(STORAGE_KEY_LOCATION_ORDER, DEFAULT_LOCATION_OPTIONS)
  );
  const [directionOptions, setDirectionOptions] = useState<string[]>(() =>
    loadOrderedList(STORAGE_KEY_DIRECTION_ORDER, DEFAULT_DIRECTION_OPTIONS)
  );
  const [partOptions, setPartOptions] = useState<string[]>(() =>
    loadOrderedList(STORAGE_KEY_PART_ORDER, DEFAULT_PART_OPTIONS)
  );
  const [damageOptions, setDamageOptions] = useState<string[]>(() =>
    loadOrderedList(STORAGE_KEY_DAMAGE_ORDER, DEFAULT_DAMAGE_OPTIONS)
  );
  const [internalSituationOptions, setInternalSituationOptions] = useState<string[]>(() =>
    loadOrderedList(STORAGE_KEY_INTERNAL_SITUATION_ORDER, DEFAULT_INTERNAL_SITUATION_OPTIONS)
  );

  // ドラッグ中アイテムの状態（カスタムまたは固定ボタン）
  const [draggedItem, setDraggedItem] = useState<{ type: string; key: string } | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [dragOverKana, setDragOverKana] = useState<KanaGroup | null>(null);

  // 長押し＆タッチ操作管理用ref
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const isTouchDraggingRef = useRef<boolean>(false);
  const suppressClickRef = useRef<boolean>(false);
  const touchDraggedItemRef = useRef<{ type: string; key: string } | null>(null);
  const currentDragOverTargetRef = useRef<string | null>(null);
  const currentDragOverKanaRef = useRef<KanaGroup | null>(null);

  const handleCustomButtonDrop = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    const fromIdx = customButtons.findIndex((b) => b.id === fromId);
    const toIdx = customButtons.findIndex((b) => b.id === toId);
    if (fromIdx !== -1 && toIdx !== -1) {
      const updated = [...customButtons];
      const [moved] = updated.splice(fromIdx, 1);
      updated.splice(toIdx, 0, moved);
      onChangeCustomButtons(updated);
    }
  };

  // 内部モード・傾斜モードの場所ボタンを行グループへドロップした際の行所属変更ハンドラー
  const handleDropButtonToKanaGroup = (btnKeyOrName: string, targetKana: KanaGroup) => {
    if (isModeInclination) {
      const incTarget = inclinationCustomButtons.find(
        (b) =>
          b.category === '場所' &&
          (b.name === btnKeyOrName || b.id === btnKeyOrName || `custom:${b.id}` === btnKeyOrName)
      );
      if (incTarget) {
        const updated = inclinationCustomButtons.map((b) => {
          if (b.id === incTarget.id) {
            return { ...b, kanaGroup: targetKana };
          }
          return b;
        });
        onChangeInclinationCustomButtons(updated);
        setActiveInternalKanaGroup(targetKana);
        return;
      }
    }

    const intTarget = internalCustomButtons.find(
      (b) =>
        b.category === '場所' &&
        (b.name === btnKeyOrName || b.id === btnKeyOrName || `custom:${b.id}` === btnKeyOrName)
    );

    if (intTarget) {
      const updated = internalCustomButtons.map((b) => {
        if (b.id === intTarget.id) {
          return { ...b, kanaGroup: targetKana };
        }
        return b;
      });
      onChangeInternalCustomButtons(updated);
      setActiveInternalKanaGroup(targetKana);
      return;
    }

    const extTarget = externalCustomButtons.find(
      (b) =>
        b.category === '場所' &&
        (b.name === btnKeyOrName || b.id === btnKeyOrName || `custom:${b.id}` === btnKeyOrName)
    );

    if (extTarget) {
      const updated = externalCustomButtons.map((b) => {
        if (b.id === extTarget.id) {
          return { ...b, kanaGroup: targetKana };
        }
        return b;
      });
      onChangeExternalCustomButtons(updated);
      setActiveInternalKanaGroup(targetKana);
      return;
    }
  };

  const reorderItemInList = (
    list: string[],
    defaults: string[],
    customNames: string[],
    fromName: string,
    toName: string
  ): string[] => {
    if (fromName === toName) return list;
    const next = [...list];
    const allAvailable = [...defaults, ...customNames];
    allAvailable.forEach((name) => {
      if (!next.includes(name)) next.push(name);
    });
    const fromIdx = next.indexOf(fromName);
    const toIdx = next.indexOf(toName);
    if (fromIdx !== -1 && toIdx !== -1) {
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
    }
    return next;
  };

  const handleLocationDrop = (fromName: string, toName: string) => {
    const customNames = displayedCustomButtons
      .filter((b) => b.category === '場所' && !b.isVoice && b.name !== '音声入力')
      .map((b) => b.name);
    const next = reorderItemInList(locationOptions, DEFAULT_LOCATION_OPTIONS, customNames, fromName, toName);
    setLocationOptions(next);
    localStorage.setItem(STORAGE_KEY_LOCATION_ORDER, JSON.stringify(next));
  };

  const handleDirectionDrop = (fromName: string, toName: string) => {
    if (fromName === toName) return;
    const fromIdx = directionOptions.indexOf(fromName);
    const toIdx = directionOptions.indexOf(toName);
    if (fromIdx !== -1 && toIdx !== -1) {
      const next = [...directionOptions];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      setDirectionOptions(next);
      localStorage.setItem(STORAGE_KEY_DIRECTION_ORDER, JSON.stringify(next));
    }
  };

  const handlePartDrop = (fromName: string, toName: string) => {
    const customNames = displayedCustomButtons
      .filter((b) => b.category === '部位' && !b.isVoice && b.name !== '音声入力')
      .map((b) => b.name);
    const next = reorderItemInList(partOptions, DEFAULT_PART_OPTIONS, customNames, fromName, toName);
    setPartOptions(next);
    localStorage.setItem(STORAGE_KEY_PART_ORDER, JSON.stringify(next));
  };

  const handleDamageDrop = (fromName: string, toName: string) => {
    const customNames = displayedCustomButtons
      .filter((b) => b.category === '損傷' && !b.isVoice && b.name !== '音声入力')
      .map((b) => b.name);
    const defaults = isModeInternal ? DEFAULT_INTERNAL_SITUATION_OPTIONS : DEFAULT_DAMAGE_OPTIONS;
    const next = reorderItemInList(damageOptions, defaults, customNames, fromName, toName);
    setDamageOptions(next);
    localStorage.setItem(STORAGE_KEY_DAMAGE_ORDER, JSON.stringify(next));
  };

  const handleInternalSituationDrop = (fromName: string, toName: string) => {
    if (fromName === toName) return;
    const fromIdx = internalSituationOptions.indexOf(fromName);
    const toIdx = internalSituationOptions.indexOf(toName);
    if (fromIdx !== -1 && toIdx !== -1) {
      const next = [...internalSituationOptions];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      setInternalSituationOptions(next);
      localStorage.setItem(STORAGE_KEY_INTERNAL_SITUATION_ORDER, JSON.stringify(next));
    }
  };

  const executeDrop = (type: string, fromKey: string, toKey: string) => {
    if (type.startsWith('custom-')) {
      handleCustomButtonDrop(fromKey, toKey);
    } else if (type === 'location') {
      handleLocationDrop(fromKey, toKey);
    } else if (type === 'direction') {
      handleDirectionDrop(fromKey, toKey);
    } else if (type === 'part') {
      handlePartDrop(fromKey, toKey);
    } else if (type === 'damage') {
      handleDamageDrop(fromKey, toKey);
    } else if (type === 'internal-situation') {
      handleInternalSituationDrop(fromKey, toKey);
    }
  };

  const handleItemTouchStart = (type: string, key: string, e: React.TouchEvent) => {
    if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
    const touch = e.touches[0];
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
    isTouchDraggingRef.current = false;
    touchDraggedItemRef.current = { type, key };
    currentDragOverTargetRef.current = null;

    touchTimerRef.current = setTimeout(() => {
      isTouchDraggingRef.current = true;
      setDraggedItem({ type, key });
      try {
        if (navigator.vibrate) navigator.vibrate(40);
      } catch (err) { }
    }, 250);
  };

  const handleItemTouchMove = (e: React.TouchEvent) => {
    if (!touchStartPosRef.current || !touchDraggedItemRef.current) return;
    const touch = e.touches[0];

    if (!isTouchDraggingRef.current) {
      const dist = Math.hypot(
        touch.clientX - touchStartPosRef.current.x,
        touch.clientY - touchStartPosRef.current.y
      );
      if (dist > 10) {
        if (touchTimerRef.current) {
          clearTimeout(touchTimerRef.current);
          touchTimerRef.current = null;
        }
      }
      return;
    }

    if (e.cancelable) e.preventDefault();

    const el = document.elementFromPoint(touch.clientX, touch.clientY);

    // 行ボタン（タブ）の上にあるか判定
    const kanaTargetEl = el?.closest('[data-drag-kana-target]');
    if (kanaTargetEl && touchDraggedItemRef.current?.type === 'location') {
      const targetKana = kanaTargetEl.getAttribute('data-drag-kana-target') as KanaGroup;
      if (targetKana) {
        currentDragOverKanaRef.current = targetKana;
        setDragOverKana(targetKana);
        currentDragOverTargetRef.current = null;
        setDragOverTarget(null);
        return;
      }
    }
    currentDragOverKanaRef.current = null;
    setDragOverKana(null);

    const targetEl = el?.closest(`[data-drag-type="${touchDraggedItemRef.current.type}"]`);
    if (targetEl) {
      const targetKey = targetEl.getAttribute('data-drag-key');
      if (targetKey && targetKey !== touchDraggedItemRef.current.key) {
        currentDragOverTargetRef.current = targetKey;
        setDragOverTarget(targetKey);
        return;
      }
    }
    currentDragOverTargetRef.current = null;
    setDragOverTarget(null);
  };

  const handleItemTouchEnd = (e: React.TouchEvent) => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }

    if (isTouchDraggingRef.current) {
      if (e.cancelable) e.preventDefault();
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 250);

      if (
        touchDraggedItemRef.current &&
        currentDragOverKanaRef.current &&
        touchDraggedItemRef.current.type === 'location'
      ) {
        handleDropButtonToKanaGroup(
          touchDraggedItemRef.current.key,
          currentDragOverKanaRef.current
        );
      } else if (touchDraggedItemRef.current && currentDragOverTargetRef.current) {
        executeDrop(
          touchDraggedItemRef.current.type,
          touchDraggedItemRef.current.key,
          currentDragOverTargetRef.current
        );
      }
    }

    isTouchDraggingRef.current = false;
    touchDraggedItemRef.current = null;
    currentDragOverTargetRef.current = null;
    currentDragOverKanaRef.current = null;
    touchStartPosRef.current = null;
    setDraggedItem(null);
    setDragOverTarget(null);
    setDragOverKana(null);
  };

  const getDragProps = (type: string, key: string, isDisabled: boolean = false) => {
    if (isDisabled) return { dragClass: '', cursorStyle: {}, dragEvents: {} };
    const isDragging = draggedItem?.type === type && draggedItem?.key === key;
    const isTarget = dragOverTarget === key && draggedItem?.type === type && !isDragging;

    return {
      dragClass: `custom-btn-item ${isDragging ? 'dragging' : ''} ${isTarget ? 'drag-target' : ''}`,
      cursorStyle: { cursor: 'grab' },
      dragEvents: {
        draggable: true,
        'data-drag-type': type,
        'data-drag-key': key,
        onDragStart: (e: React.DragEvent) => {
          setDraggedItem({ type, key });
          e.dataTransfer.setData('text/plain', JSON.stringify({ type, key }));
          e.dataTransfer.effectAllowed = 'move';
        },
        onDragOver: (e: React.DragEvent) => {
          if (draggedItem?.type === type && draggedItem?.key !== key) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            setDragOverTarget(key);
          }
        },
        onDragLeave: () => {
          if (dragOverTarget === key) setDragOverTarget(null);
        },
        onDrop: (e: React.DragEvent) => {
          e.preventDefault();
          if (draggedItem?.type === type && draggedItem?.key !== key) {
            executeDrop(type, draggedItem.key, key);
          }
          setDraggedItem(null);
          setDragOverTarget(null);
        },
        onDragEnd: () => {
          setDraggedItem(null);
          setDragOverTarget(null);
        },
        onTouchStart: (e: React.TouchEvent) => handleItemTouchStart(type, key, e),
        onTouchMove: handleItemTouchMove,
        onTouchEnd: handleItemTouchEnd,
      },
    };
  };

  // 各グループへカスタムボタンを割り振って描画するヘルパー
  const renderCustomButtonsForCategory = (
    cat: CustomButtonCategory,
    buttonStyle: React.CSSProperties,
    gridColumns: string = 'repeat(4, 1fr)',
    isDisabled: boolean = false
  ) => {
    const btns = displayedCustomButtons.filter(
      (b) => b.category === cat && !b.isVoice && b.name !== '音声入力'
    );
    if (btns.length === 0) return null;

    return (
      <div
        className="button-grid-3"
        style={{
          gridTemplateColumns: gridColumns,
          gap: '6px',
          marginTop: '6px',
        }}
      >
        {btns.map((btnConfig) => {
          const isVoice = btnConfig.isVoice || btnConfig.name === '音声入力';
          const baseName = btnConfig.name;
          const isLocation = btnConfig.category === '場所';
          const selectedIndex = currentCustomSelections.findIndex(
            (item) =>
              item === baseName ||
              item.replace(/^[左右上下]/, '') === baseName ||
              (isLocation && item.startsWith(baseName) && /[①-⑳]$/.test(item))
          );
          const isSelected = selectedIndex !== -1;
          const displayName = isSelected ? currentCustomSelections[selectedIndex] : baseName;

          if (isVoice) {
            return (
              <button
                key={btnConfig.id}
                type="button"
                className="btn"
                onClick={() => setIsVoiceModalOpen(true)}
                style={{
                  ...buttonStyle,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  background: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)',
                  borderColor: '#6366f1',
                  borderWidth: '2px',
                  color: '#3730a3',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                }}
              >
                <Mic size={16} color="#4f46e5" />
                <span>音声入力</span>
              </button>
            );
          }

          const { dragClass, cursorStyle, dragEvents } = getDragProps(`custom-${cat}`, btnConfig.id, isDisabled);
          const adaptiveStyle = getAdaptiveButtonTextStyle(displayName, buttonStyle.fontSize);

          return (
            <button
              key={btnConfig.id}
              type="button"
              disabled={isDisabled}
              className={`btn ${isSelected ? 'selected' : ''} ${dragClass}`}
              onClick={() => {
                if (suppressClickRef.current) return;
                handleToggleCustomSelection(baseName);
              }}
              {...dragEvents}
              style={{
                ...buttonStyle,
                ...adaptiveStyle,
                position: 'relative',
                cursor: isDisabled ? 'not-allowed' : 'grab',
                opacity: isDisabled ? 0.5 : 1,
                ...cursorStyle,
              }}
            >
              {displayName}
            </button>
          );
        })}
      </div>
    );
  };

  // 各グループへ既存ボタン＋カスタムボタンを統合して描画するヘルパー（同名ボタンもそれぞれ別々に描画）
  const renderUnifiedCategoryButtons = (
    cat: CustomButtonCategory,
    defaultOptions: string[],
    orderedOptions: string[],
    dragType: string,
    buttonStyle: React.CSSProperties,
    gridColumns: string = 'repeat(4, 1fr)',
    isDisabled: boolean = false,
    kanaFilter?: KanaGroup
  ) => {
    interface UnifiedButtonItem {
      key: string;
      name: string;
      isCustom: boolean;
      customConfig?: CustomButtonConfig;
    }

    const customBtns = displayedCustomButtons.filter(
      (b) =>
        b.category === cat &&
        !b.isVoice &&
        b.name !== '音声入力' &&
        (!kanaFilter || (b.kanaGroup || detectKanaGroup(b.name)) === kanaFilter)
    );

    const filteredDefaults = kanaFilter
      ? defaultOptions.filter((name) => detectKanaGroup(name) === kanaFilter)
      : defaultOptions;

    const availableItems: UnifiedButtonItem[] = [
      ...filteredDefaults.map((name) => ({
        key: `default:${cat}:${name}`,
        name,
        isCustom: false,
      })),
      ...customBtns.map((b) => ({
        key: `custom:${b.id}`,
        name: b.name,
        isCustom: true,
        customConfig: b,
      })),
    ];

    const orderedItems: UnifiedButtonItem[] = [];
    const usedKeys = new Set<string>();

    orderedOptions.forEach((optName) => {
      const match = availableItems.find(
        (it) => it.name === optName && !usedKeys.has(it.key)
      );
      if (match) {
        orderedItems.push(match);
        usedKeys.add(match.key);
      }
    });

    availableItems.forEach((it) => {
      if (!usedKeys.has(it.key)) {
        orderedItems.push(it);
        usedKeys.add(it.key);
      }
    });

    if (orderedItems.length === 0) return null;

    return (
      <div
        className="button-grid-3"
        style={{
          gridTemplateColumns: gridColumns,
          gap: '6px',
          marginTop: '6px',
        }}
      >
        {orderedItems.map((item) => {
          const { dragClass, cursorStyle, dragEvents } = getDragProps(dragType, item.name, isDisabled);

          if (item.isCustom && item.customConfig) {
            const customConfig = item.customConfig;
            const isVoice = customConfig.isVoice || customConfig.name === '音声入力';
            const baseName = customConfig.name;
            const isLocation = customConfig.category === '場所';
            const selectedIndex = currentCustomSelections.findIndex(
              (it) =>
                it === baseName ||
                it.replace(/^[左右上下]/, '') === baseName ||
                (isLocation && it.startsWith(baseName) && /[①-⑳]$/.test(it))
            );
            const isSelected = selectedIndex !== -1;
            const displayName = isSelected ? currentCustomSelections[selectedIndex] : baseName;

            if (isVoice) {
              return (
                <button
                  key={item.key}
                  type="button"
                  className="btn"
                  onClick={() => setIsVoiceModalOpen(true)}
                  style={{
                    ...buttonStyle,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    background: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)',
                    borderColor: '#6366f1',
                    borderWidth: '2px',
                    color: '#3730a3',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                  }}
                >
                  <Mic size={16} color="#4f46e5" />
                  <span>音声入力</span>
                </button>
              );
            }

            const adaptiveStyle = getAdaptiveButtonTextStyle(displayName, buttonStyle.fontSize);

            return (
              <button
                key={item.key}
                type="button"
                disabled={isDisabled}
                className={`btn ${isSelected ? 'selected' : ''} ${dragClass}`}
                onClick={() => {
                  if (suppressClickRef.current) return;
                  handleToggleCustomSelection(baseName);
                }}
                {...dragEvents}
                style={{
                  ...buttonStyle,
                  ...adaptiveStyle,
                  position: 'relative',
                  cursor: isDisabled ? 'not-allowed' : 'grab',
                  opacity: isDisabled ? 0.5 : 1,
                  ...cursorStyle,
                }}
              >
                {displayName}
              </button>
            );
          } else {
            const btnName = item.name;
            const adaptiveStyle = getAdaptiveButtonTextStyle(btnName, buttonStyle.fontSize);
            if (cat === '場所') {
              const isSelected = activeLocation === btnName;
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={isDisabled}
                  className={`btn ${isSelected ? 'selected' : ''} ${dragClass}`}
                  onClick={() => {
                    if (suppressClickRef.current) return;
                    handleLocationToggle(btnName);
                  }}
                  {...dragEvents}
                  style={{
                    ...buttonStyle,
                    ...adaptiveStyle,
                    fontWeight: 'bold',
                    cursor: isDisabled ? 'not-allowed' : 'grab',
                    opacity: isDisabled ? 0.5 : 1,
                    ...cursorStyle,
                  }}
                >
                  {btnName}
                </button>
              );
            } else if (cat === '部位') {
              const isSelected = selection.part === btnName;
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={isDisabled}
                  className={`btn ${isSelected ? 'selected' : ''} ${dragClass}`}
                  onClick={() => {
                    if (suppressClickRef.current) return;
                    handlePartToggle(btnName);
                  }}
                  {...dragEvents}
                  style={{
                    ...buttonStyle,
                    ...adaptiveStyle,
                    cursor: isDisabled ? 'not-allowed' : 'grab',
                    opacity: isDisabled ? 0.5 : 1,
                    ...cursorStyle,
                  }}
                >
                  {btnName}
                </button>
              );
            } else if (cat === '損傷') {
              if (btnName === '現況' || btnName === '全景') {
                const isSelected = selection.situationButton === btnName;
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={isDisabled}
                    className={`btn ${isSelected ? 'selected' : ''} ${dragClass}`}
                    onClick={() => {
                      if (suppressClickRef.current) return;
                      handleSituationToggle(btnName as '現況' | '全景');
                    }}
                    {...dragEvents}
                    style={{
                      ...buttonStyle,
                      ...adaptiveStyle,
                      fontWeight: 'bold',
                      cursor: isDisabled ? 'not-allowed' : 'grab',
                      opacity: isDisabled ? 0.5 : 1,
                      ...cursorStyle,
                    }}
                  >
                    {btnName}
                  </button>
                );
              }

              if (btnName === '開閉不良') {
                const isSelected = (selection.damages || []).some(
                  (d) => d.name === '開閉不良' || d.name.replace(/^[左右上下]/, '') === '開閉不良'
                );
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={isDisabled}
                    className={`btn ${isSelected ? 'selected' : ''} ${dragClass}`}
                    onClick={() => {
                      if (suppressClickRef.current) return;
                      handleOpenFailureButtonClick();
                    }}
                    {...dragEvents}
                    style={{
                      ...buttonStyle,
                      ...adaptiveStyle,
                      fontWeight: 'bold',
                      cursor: isDisabled ? 'not-allowed' : 'grab',
                      opacity: isDisabled ? 0.5 : 1,
                      ...cursorStyle,
                    }}
                  >
                    {btnName}
                  </button>
                );
              }

              const isSelected = (selection.damages || []).some(
                (d) => d.name === btnName || d.name.replace(/^[左右上下]/, '') === btnName
              );
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={isDisabled}
                  className={`btn ${isSelected ? 'selected' : ''} ${dragClass}`}
                  onClick={() => {
                    if (suppressClickRef.current) return;
                    handleDamageToggle(btnName);
                  }}
                  {...dragEvents}
                  style={{
                    ...buttonStyle,
                    ...adaptiveStyle,
                    cursor: isDisabled ? 'not-allowed' : 'grab',
                    opacity: isDisabled ? 0.5 : 1,
                    ...cursorStyle,
                  }}
                >
                  {btnName}
                </button>
              );
            }
            return null;
          }
        })}
      </div>
    );
  };

  const renderMemoGroup = (label: string = 'メモグループ') => (
    <section
      style={{
        border: '2px solid var(--border-color)',
        borderRadius: '8px',
        padding: '10px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div
        style={{
          fontWeight: 'bold',
          fontSize: '0.95rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <StickyNote size={18} />
          {label}
        </span>
        <button
          type="button"
          onClick={() => onChangeSelection({ ...selection, memo: '' })}
          style={{ fontSize: '0.75rem', padding: '2px 8px', color: '#64748b', cursor: 'pointer' }}
        >
          クリア
        </button>
      </div>

      <input
        type="text"
        className="stepper-input"
        placeholder="メモ入力"
        value={selection.memo || ''}
        onChange={(e) =>
          onChangeSelection({
            ...selection,
            memo: e.target.value,
          })
        }
        style={{
          width: '100%',
          height: '42px',
          fontSize: '0.95rem',
          textAlign: 'left',
          padding: '0 10px',
          boxSizing: 'border-box',
        }}
      />
    </section>
  );

  return (
    <main className="main-content">
      {/* モード切替エリア & クリアボタン */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '2px solid var(--border-color)', paddingBottom: '10px', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            {(['外部', '内部', '傾斜'] as SurveyType[]).map((m) => {
              const isSelected = currentMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  className={`btn ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    onChangeSelection({
                      ...selection,
                      mode: m,
                    });
                  }}
                  style={{ padding: '6px 12px', fontSize: '0.85rem' }}
                >
                  {m}
                </button>
              );
            })}

            {/* モードボタン（外部/内部/傾斜）の隣に音声入力ボタンを配置 */}
            <button
              type="button"
              className="btn"
              onClick={() => setIsVoiceModalOpen(true)}
              style={{
                padding: '6px 12px',
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                background: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)',
                borderColor: '#6366f1',
                borderWidth: '2px',
                color: '#3730a3',
                fontWeight: 'bold',
                cursor: 'pointer',
              }}
            >
              <Mic size={14} color="#4f46e5" />
              <span>音声入力</span>
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onClearCurrentLine}
          style={{ fontSize: '0.8rem', padding: '4px 8px' }}
        >
          <RotateCcw size={14} />
          選択解除
        </button>
      </div>

      {/* 音声入力で追加された項目タグ一覧 */}
      {selection.voiceItems && selection.voiceItems.length > 0 && (
        <div
          style={{
            backgroundColor: '#f5f3ff',
            border: '1.5px solid #c7d2fe',
            borderRadius: '8px',
            padding: '8px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            marginBottom: '4px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#4338ca', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Mic size={14} />
              音声入力で追加された項目 ({selection.voiceItems.length}件):
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {selection.voiceItems.map((item) => (
              <span
                key={item.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #818cf8',
                  borderRadius: '6px',
                  padding: '2px 8px',
                  fontSize: '0.82rem',
                  fontWeight: 'bold',
                  color: '#312e81',
                }}
              >
                <span
                  className={`category-badge ${item.category === '場所'
                    ? 'category-location'
                    : item.category === '階数'
                      ? 'category-floor'
                      : item.category === '部位'
                        ? 'category-part'
                        : item.category === '未定義'
                          ? 'category-undefined'
                          : 'category-damage'
                    }`}
                  style={{ fontSize: '0.62rem', padding: '0 4px' }}
                >
                  {item.category}
                </span>
                <span>{item.text}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveVoiceItem(item.id)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: '0 2px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    color: '#ef4444',
                    fontWeight: 'bold',
                    fontSize: '0.95rem',
                    lineHeight: 1,
                    marginLeft: '2px',
                  }}
                  title="削除"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {isModeInternal ? (
        <>
          {/* ① 内部用 階数グループ */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: '10px 12px',
              backgroundColor: isFloorDisabled ? '#f0f0f0' : '#ffffff',
              opacity: isFloorDisabled ? 0.5 : 1,
              transition: 'all 0.2s ease',
            }}
          >
            <div
              style={{
                fontWeight: 'bold',
                fontSize: '0.95rem',
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Layers size={18} />
              ① 階数グループ
              {isFloorDisabled && (
                <span style={{ fontSize: '0.75rem', color: '#d9534f', marginLeft: 'auto' }}>
                  ※ 塀・土間選択中のため無効
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', width: '100%' }}>
              {/* 階数① */}
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>階①</span>
                <div className="number-stepper" style={{ flex: 1, minWidth: 0, gap: '2px' }}>
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFloor1Change(-1)}
                    disabled={isFloorDisabled}
                    style={{ width: '32px', height: '38px', flexShrink: 0 }}
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    type="number"
                    className="stepper-input"
                    value={selection.location.floor1 || ''}
                    placeholder="0"
                    onChange={(e) => {
                      const val = Math.max(0, parseInt(e.target.value) || 0);
                      handleFloor1Set(val);
                    }}
                    disabled={isFloorDisabled}
                    style={{ height: '38px', fontSize: '0.95rem', minWidth: 0, padding: '0 4px', textAlign: 'center' }}
                  />
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFloor1Change(1)}
                    disabled={isFloorDisabled}
                    style={{ width: '32px', height: '38px', flexShrink: 0 }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              {/* 階数② */}
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>階②</span>
                <div className="number-stepper" style={{ flex: 1, minWidth: 0, gap: '2px' }}>
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFloor2Change(-1)}
                    disabled={isFloorDisabled}
                    style={{ width: '32px', height: '38px', flexShrink: 0 }}
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    type="number"
                    className="stepper-input"
                    value={selection.location.floor2 || ''}
                    placeholder="0"
                    onChange={(e) => {
                      const val = Math.max(0, parseInt(e.target.value) || 0);
                      handleFloor2Set(val);
                    }}
                    disabled={isFloorDisabled}
                    style={{ height: '38px', fontSize: '0.95rem', minWidth: 0, padding: '0 4px', textAlign: 'center' }}
                  />
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFloor2Change(1)}
                    disabled={isFloorDisabled}
                    style={{ width: '32px', height: '38px', flexShrink: 0 }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            </div>

            {/* 階数カスタムボタン */}
            {renderCustomButtonsForCategory('階数', { height: '38px', fontSize: '0.9rem', fontWeight: 'bold' }, 'repeat(4, 1fr)', isFloorDisabled)}
          </section>

          {/* ② 内部用 場所グループ & ③ 方向グループ & ④ 部位グループ */}
          {directionInputMode === 'radial' ? (
            renderRadialMenuSection(false)
          ) : (
            <>
              <section
                style={{
                  border: '2px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  backgroundColor: '#ffffff',
                }}
              >
                <div
                  style={{
                    fontWeight: 'bold',
                    fontSize: '0.95rem',
                    marginBottom: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <MapPin size={18} />
                    ② 場所グループ
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#6b7280', fontWeight: 'normal' }}>
                    ドラッグで行移動
                  </div>
                </div>

            {/* 五十音行ボタン（あ、か、さ、た、な、は、ま、や、ら、わ、A） */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(11, 1fr)',
                gap: '2px',
                marginBottom: '8px',
                backgroundColor: '#f3f4f6',
                padding: '3px',
                borderRadius: '6px',
              }}
            >
              {KANA_GROUPS.map((kana) => {
                const isActive = activeInternalKanaGroup === kana;
                const isDragOver = dragOverKana === kana;
                const hasSelected = currentSelectedInternalLocationKana === kana;

                return (
                  <button
                    key={kana}
                    type="button"
                    data-drag-kana-target={kana}
                    onClick={() => {
                      if (suppressClickRef.current) return;
                      setActiveInternalKanaGroup(kana);
                    }}
                    onDragOver={(e) => {
                      if (draggedItem?.type === 'location') {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        setDragOverKana(kana);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverKana === kana) setDragOverKana(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedItem?.type === 'location') {
                        handleDropButtonToKanaGroup(draggedItem.key, kana);
                      }
                      setDragOverKana(null);
                      setDraggedItem(null);
                    }}
                    style={{
                      position: 'relative',
                      height: '34px',
                      padding: '0',
                      fontSize: '0.9rem',
                      fontWeight: isActive ? 'bold' : '600',
                      borderRadius: '4px',
                      border: isDragOver
                        ? '2px dashed #2563eb'
                        : isActive
                        ? '1px solid #2563eb'
                        : '1px solid #d1d5db',
                      backgroundColor: isDragOver
                        ? '#dbeafe'
                        : isActive
                        ? '#2563eb'
                        : '#ffffff',
                      color: isActive ? '#ffffff' : '#374151',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.15s ease',
                      boxShadow: isActive ? '0 1px 3px rgba(37,99,235,0.3)' : 'none',
                    }}
                  >
                    {kana}
                    {/* 選択中の部屋がある場合のインジケーター（点） */}
                    {hasSelected && (
                      <span
                        style={{
                          position: 'absolute',
                          top: '2px',
                          right: '2px',
                          width: '5px',
                          height: '5px',
                          borderRadius: '50%',
                          backgroundColor: isActive ? '#fef08a' : '#2563eb',
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* 選択された行の場所ボタン */}
            {renderUnifiedCategoryButtons(
              '場所',
              DEFAULT_LOCATION_OPTIONS,
              locationOptions,
              'location',
              { height: '48px', fontSize: '0.95rem', padding: '4px', fontWeight: 'bold' },
              'repeat(auto-fill, minmax(75px, 1fr))',
              false,
              activeInternalKanaGroup
            ) || (
              <div
                style={{
                  padding: '14px 8px',
                  textAlign: 'center',
                  fontSize: '0.82rem',
                  color: '#9ca3af',
                  backgroundColor: '#f9fafb',
                  borderRadius: '6px',
                  border: '1px dashed #e5e7eb',
                  marginTop: '6px',
                }}
              >
                「{activeInternalKanaGroup}」行の部屋ボタンはありません
                <div style={{ fontSize: '0.72rem', color: '#b0b7c3', marginTop: '2px' }}>
                  他の部屋ボタンを「{activeInternalKanaGroup}」へドラッグして移動できます
                </div>
              </div>
            )}
          </section>

          {/* ③ 内部用 方向グループ */}
              <section
                style={{
                  border: '2px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  backgroundColor: '#ffffff',
                }}
              >
                <div
                  style={{
                    fontWeight: 'bold',
                    fontSize: '0.95rem',
                    marginBottom: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Compass size={18} />
                    ③ 方向グループ
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#666', fontWeight: 'normal' }}>
                    ※最大2つ選択可
                  </span>
                </div>

                <div className="button-grid-3" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                  {directionOptions.map((dir) => {
                    const isSelected = selection.directions.includes(dir);
                    const { dragClass, cursorStyle, dragEvents } = getDragProps('direction', dir);
                    return (
                      <button
                        key={dir}
                        type="button"
                        className={`btn ${isSelected ? 'selected' : ''} ${dragClass}`}
                        onClick={() => {
                          if (suppressClickRef.current) return;
                          handleDirectionToggle(dir);
                        }}
                        {...dragEvents}
                        style={{ height: '48px', fontSize: '1.05rem', ...cursorStyle }}
                      >
                        {dir}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* ④ 内部用 部位グループ */}
              <section
                style={{
                  border: '2px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  backgroundColor: '#ffffff',
                }}
              >
                <div
                  style={{
                    fontWeight: 'bold',
                    fontSize: '0.95rem',
                    marginBottom: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Box size={18} />
                    ④ 部位グループ
                  </span>
                </div>

                {renderUnifiedCategoryButtons('部位', DEFAULT_PART_OPTIONS, partOptions, 'part', { height: '48px', fontSize: '0.95rem', padding: '4px' }, 'repeat(4, 1fr)') || (
                  <p style={{ fontSize: '0.85rem', color: '#888', margin: 0, padding: '8px 0', textAlign: 'center' }}>
                    部位ボタンが登録されていません。下エリアから追加してください。
                  </p>
                )}
              </section>
            </>
          )}

          {/* ⑤ 内部用 損傷グループ */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div
              style={{
                fontWeight: 'bold',
                fontSize: '0.95rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={18} />
                ⑤ 損傷グループ
              </span>
            </div>

            {renderUnifiedCategoryButtons('損傷', internalSituationOptions, damageOptions, 'damage', { height: '48px', fontSize: '1rem' }, 'repeat(5, 1fr)')}

            {/* 選択された損傷の数値入力フォーム (数値W, 数値L / 全般, 多数) */}
            {selection.damages && selection.damages.length > 0 && (
              <div
                style={{
                  marginTop: '4px',
                  padding: '8px 10px',
                  backgroundColor: '#f8f9fa',
                  border: '1px dashed var(--border-color)',
                  borderRadius: '6px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#333' }}>
                  損傷の数値入力・詳細指定
                </span>

                {selection.damages.map((dmg, idx) => (
                  <div
                    key={dmg.name}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      borderBottom: idx < selection.damages.length - 1 ? '1px dashed #ddd' : 'none',
                      paddingBottom: idx < selection.damages.length - 1 ? '8px' : '0',
                    }}
                  >
                    {/* 損傷名エリア */}
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#1d4ed8' }}>
                        {dmg.name}
                      </span>
                    </div>

                    {/* 「左右」「上下」「<」「50」「L有」「全体」「多数」ボタン */}
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={`btn ${selection.damages.some((d) => d.name.startsWith('左') || d.name.startsWith('右')) ? 'selected' : ''}`}
                        onClick={() => handleDamageDirectionPreset('左右')}
                        disabled={selection.damages.length !== 1}
                        style={{
                          height: '28px',
                          fontSize: '0.75rem',
                          padding: '0 8px',
                          opacity: selection.damages.length !== 1 ? 0.5 : 1,
                          cursor: selection.damages.length !== 1 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        左右
                      </button>
                      <button
                        type="button"
                        className={`btn ${selection.damages.some((d) => d.name.startsWith('上') || d.name.startsWith('下')) ? 'selected' : ''}`}
                        onClick={() => handleDamageDirectionPreset('上下')}
                        disabled={selection.damages.length !== 1}
                        style={{
                          height: '28px',
                          fontSize: '0.75rem',
                          padding: '0 8px',
                          opacity: selection.damages.length !== 1 ? 0.5 : 1,
                          cursor: selection.damages.length !== 1 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        上下
                      </button>
                      <button
                        type="button"
                        className={`btn ${dmg.isLessThan ? 'selected' : ''}`}
                        onClick={() => handleDamageLessThanToggle(idx)}
                        style={{ height: '28px', fontSize: '0.8rem', padding: '0 8px', fontWeight: 'bold' }}
                        title="以下 (＜) を指定"
                      >
                        &lt;
                      </button>
                      <button
                        type="button"
                        className={`btn ${dmg.valueW === 50 ? 'selected' : ''}`}
                        onClick={() => handleDamage50Set(idx)}
                        style={{ height: '28px', fontSize: '0.75rem', padding: '0 8px', fontWeight: dmg.valueW === 50 ? 'bold' : 'normal' }}
                      >
                        50
                      </button>
                      <button
                        type="button"
                        className={`btn ${(dmg.hasL || (dmg.valueL || 0) > 0) ? 'selected' : ''}`}
                        onClick={() => handleDamageLHasToggle(idx)}
                        style={{ height: '28px', fontSize: '0.75rem', padding: '0 8px', fontWeight: (dmg.hasL || (dmg.valueL || 0) > 0) ? 'bold' : 'normal' }}
                        title="L有 (数値Lの入力欄表示)"
                      >
                        L有
                      </button>
                      <button
                        type="button"
                        className={`btn ${(dmg.preset === '全体' || dmg.preset === '全般') ? 'selected' : ''}`}
                        onClick={() => handleDamagePresetToggle(idx, '全体')}
                        style={{ height: '28px', fontSize: '0.75rem', padding: '0 8px' }}
                      >
                        全体
                      </button>
                      <button
                        type="button"
                        className={`btn ${dmg.preset === '多数' ? 'selected' : ''}`}
                        onClick={() => handleDamagePresetToggle(idx, '多数')}
                        style={{ height: '28px', fontSize: '0.75rem', padding: '0 8px' }}
                      >
                        多数
                      </button>
                      {dmg.name.replace(/^[左右上下]/, '') === '開閉不良' && (
                        <button
                          type="button"
                          className={`btn ${dmg.preset ? 'selected' : ''}`}
                          onClick={() => {
                            setOpenFailureTargetIndex(idx);
                            setIsOpenFailureModalOpen(true);
                          }}
                          style={{
                            height: '28px',
                            fontSize: '0.75rem',
                            padding: '0 8px',
                            fontWeight: 'bold',
                          }}
                          title="開閉不良の補足指定（重し、上ツマリ等）"
                        >
                          {dmg.preset ? `補足: ${dmg.preset}` : '補足設定'}
                        </button>
                      )}
                    </div>

                    {/* 数値(W/L)入力ボックス（「全体」「多数」選択時も入力可能） */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {/* 数値1W / 数値2W */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 'bold', minWidth: '38px', flexShrink: 0 }}>
                          数値{idx + 1}W:
                        </span>
                        <div className="number-stepper" style={{ flex: 1, gap: '2px' }}>
                          <button
                            type="button"
                            className="btn stepper-btn"
                            onClick={() => handleDamageValueWChange(idx, -1.0)}
                            style={{ flex: 1, height: '34px', padding: 0 }}
                          >
                            <Minus size={12} />
                          </button>
                          <button
                            type="button"
                            className="btn stepper-btn"
                            onClick={() => handleDamageValueWChange(idx, -0.5)}
                            style={{ flex: 1, height: '34px', fontSize: '0.75rem', padding: 0 }}
                          >
                            -0.5
                          </button>
                          <input
                            type="number"
                            step="0.1"
                            className="stepper-input"
                            value={dmg.valueW || ''}
                            placeholder="0"
                            onChange={(e) => handleDamageValueWInput(idx, e.target.value)}
                            style={{ height: '34px', fontSize: '0.9rem', width: '126px', flexShrink: 0, textAlign: 'center', padding: '0 2px' }}
                          />
                          <button
                            type="button"
                            className="btn stepper-btn"
                            onClick={() => handleDamageValueWChange(idx, 0.5)}
                            style={{ flex: 1, height: '34px', fontSize: '0.75rem', padding: 0 }}
                          >
                            +0.5
                          </button>
                          <button
                            type="button"
                            className="btn stepper-btn"
                            onClick={() => handleDamageValueWChange(idx, 1.0)}
                            style={{ flex: 1, height: '34px', padding: 0 }}
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>

                      {/* 数値1L / 数値2L（「L有」選択時のみ表示） */}
                      {(dmg.hasL || (dmg.valueL || 0) > 0) && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: 'bold', minWidth: '38px', flexShrink: 0 }}>
                            数値{idx + 1}L:
                          </span>
                          <div className="number-stepper" style={{ flex: 1, gap: '2px' }}>
                            <button
                              type="button"
                              className="btn stepper-btn"
                              onClick={() => handleDamageValueLChange(idx, -1.0)}
                              style={{ flex: 1, height: '34px', padding: 0 }}
                            >
                              <Minus size={12} />
                            </button>
                            <button
                              type="button"
                              className="btn stepper-btn"
                              onClick={() => handleDamageValueLChange(idx, -0.5)}
                              style={{ flex: 1, height: '34px', fontSize: '0.75rem', padding: 0 }}
                            >
                              -0.5
                            </button>
                            <input
                              type="number"
                              step="0.1"
                              className="stepper-input"
                              value={dmg.valueL || ''}
                              placeholder="全長"
                              onChange={(e) => handleDamageValueLInput(idx, e.target.value)}
                              style={{ height: '34px', fontSize: '0.9rem', width: '126px', flexShrink: 0, textAlign: 'center', padding: '0 2px' }}
                            />
                            <button
                              type="button"
                              className="btn stepper-btn"
                              onClick={() => handleDamageValueLChange(idx, 0.5)}
                              style={{ flex: 1, height: '34px', fontSize: '0.75rem', padding: 0 }}
                            >
                              +0.5
                            </button>
                            <button
                              type="button"
                              className="btn stepper-btn"
                              onClick={() => handleDamageValueLChange(idx, 1.0)}
                              style={{ flex: 1, height: '34px', padding: 0 }}
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ③ 状況グループ */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div
              style={{
                fontWeight: 'bold',
                fontSize: '0.95rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FileText size={18} />
                状況・補足テキスト
              </span>
              <button
                type="button"
                onClick={() => onChangeSelection({ ...selection, situationText: '' })}
                style={{ fontSize: '0.75rem', padding: '2px 8px', color: '#64748b', cursor: 'pointer' }}
              >
                クリア
              </button>
            </div>

            {/* ボタンエリア（上） */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '6px',
              }}
            >
              <button
                type="button"
                className={`btn ${selection.situationText === '現場より撮影' ? 'selected' : ''}`}
                onClick={() => handleSituationPreset('現場より撮影')}
                style={{
                  height: '38px',
                  fontSize: '0.95rem',
                  fontWeight: 'bold',
                }}
              >
                現場
              </button>
              <button
                type="button"
                className={`btn ${selection.situationText === '家屋№より撮影' || (selection.situationText ?? '').startsWith('家屋№') ? 'selected' : ''}`}
                onClick={() => setIsSituationHouseModalOpen(true)}
                style={{
                  height: '38px',
                  fontSize: '0.95rem',
                  fontWeight: 'bold',
                }}
              >
                家屋
              </button>
              <button
                type="button"
                className={`btn ${selection.situationText === 'より撮影' ? 'selected' : ''}`}
                onClick={() => handleSituationPreset('より撮影')}
                style={{
                  height: '38px',
                  fontSize: '0.95rem',
                  fontWeight: 'bold',
                }}
              >
                その他
              </button>
            </div>

            {/* 入力ボックス（下） */}
            <input
              type="text"
              className="stepper-input"
              placeholder="テキスト入力"
              value={selection.situationText || ''}
              onChange={(e) =>
                onChangeSelection({
                  ...selection,
                  situationText: e.target.value,
                })
              }
              style={{
                width: '100%',
                height: '42px',
                fontSize: '0.95rem',
                textAlign: 'left',
                padding: '0 10px',
                boxSizing: 'border-box',
              }}
            />
          </section>

          {/* メモグループ */}
          {renderMemoGroup('メモグループ')}

          {/* ④ ボタン管理・種類設定と並び替え */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: isInternalCustomOpen ? '10px 12px' : '8px 12px',
              backgroundColor: '#fafafa',
              transition: 'all 0.2s ease',
            }}
          >
            <div
              onClick={toggleInternalCustomOpen}
              style={{
                fontWeight: 'bold',
                fontSize: '0.95rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                userSelect: 'none',
                marginBottom: isInternalCustomOpen ? '10px' : '0',
              }}
              title={isInternalCustomOpen ? 'クリックして折りたたむ' : 'クリックして展開する'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>内部用カスタムボタン管理・種類設定</span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    color: '#64748b',
                    backgroundColor: '#e2e8f0',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontWeight: 'normal',
                  }}
                >
                  {customButtons.length}件
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  color: '#4f46e5',
                  fontSize: '0.8rem',
                  fontWeight: '600',
                }}
              >
                <span>{isInternalCustomOpen ? '閉じる' : '開く'}</span>
                {isInternalCustomOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </div>
            </div>

            {isInternalCustomOpen && (
              <>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  placeholder="登録する文字列（例：床きしみ, 和室）"
                  value={newButtonName}
                  onChange={(e) => setNewButtonName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomButton();
                    }
                  }}
                  style={{
                    flex: 1,
                    height: '36px',
                    borderRadius: '6px',
                    border: '2px solid var(--border-color)',
                    padding: '0 8px',
                    fontSize: '0.85rem',
                  }}
                />
                <button
                  type="button"
                  className="btn"
                  onClick={handleAddCustomButton}
                  style={{ height: '36px', fontSize: '0.85rem', padding: '0 12px' }}
                >
                  追加
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>登録種別:</span>
                {(['損傷', '場所', '階数', '部位'] as CustomButtonCategory[]).map((cat) => (
                  <label key={cat} style={{ fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}>
                    <input
                      type="radio"
                      name="newBtnCat"
                      checked={newButtonCategory === cat}
                      onChange={() => setNewButtonCategory(cat)}
                    />
                    {cat}
                  </label>
                ))}
              </div>
            </div>

            {customButtons.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  maxHeight: '220px',
                  overflowY: 'auto',
                  border: '2px solid var(--border-color)',
                  borderRadius: '6px',
                  padding: '6px',
                  backgroundColor: '#ffffff',
                }}
              >
                {customButtons.map((btnConfig, idx) => {
                  const isVoice = btnConfig.isVoice || btnConfig.name === '音声入力';

                  if (isVoice) {
                    return (
                      <div
                        key={btnConfig.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, idx)}
                        onDragOver={handleDragOver}
                        onDrop={(e) => handleDrop(e, idx)}
                        className={`custom-btn-item ${draggedIdx === idx ? 'dragging' : ''}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 8px',
                          backgroundColor: '#f5f3ff',
                          borderRadius: '4px',
                          border: '1.5px solid #818cf8',
                          cursor: 'grab',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <GripVertical size={16} color="#6366f1" />
                          <Mic size={15} color="#4f46e5" />
                          <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#312e81' }}>{btnConfig.name}</span>
                          <span
                            className="category-badge"
                            style={{
                              backgroundColor: '#4f46e5',
                              color: '#ffffff',
                              border: 'none',
                              fontSize: '0.65rem',
                              padding: '1px 5px',
                              borderRadius: '4px',
                              fontWeight: 'bold',
                            }}
                          >
                            音声 (固定)
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => handleMoveCustomButton(idx, -1)}
                            disabled={idx === 0}
                            style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                            title="上に移動"
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => handleMoveCustomButton(idx, 1)}
                            disabled={idx === customButtons.length - 1}
                            style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                            title="下に移動"
                          >
                            ▼
                          </button>
                          <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600', padding: '0 4px' }}>
                            削除不可
                          </span>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={btnConfig.id}
                      draggable
                      onDragStart={(e) => handleDragStart(e, idx)}
                      onDragOver={handleDragOver}
                      onDrop={(e) => handleDrop(e, idx)}
                      className={`custom-btn-item ${draggedIdx === idx ? 'dragging' : ''}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 8px',
                        backgroundColor: '#f8f9fa',
                        borderRadius: '4px',
                        border: '1px solid #ddd',
                        cursor: 'grab',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <GripVertical size={16} color="#888" />
                        <span style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>{btnConfig.name}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleCategory(btnConfig.id)}
                          className={`category-badge ${btnConfig.category === '場所'
                            ? 'category-location'
                            : btnConfig.category === '階数'
                              ? 'category-floor'
                              : btnConfig.category === '部位'
                                ? 'category-part'
                                : btnConfig.category === '未定義'
                                  ? 'category-undefined'
                                  : 'category-damage'
                            }`}
                          style={{ cursor: 'pointer', border: 'none' }}
                          title="クリックして種類切り替え"
                        >
                          {btnConfig.category} (切替)
                        </button>

                        {btnConfig.category === '場所' && (
                          <span
                            style={{
                              fontSize: '0.7rem',
                              backgroundColor: '#e0e7ff',
                              color: '#3730a3',
                              padding: '1px 5px',
                              borderRadius: '4px',
                              fontWeight: 'bold',
                            }}
                          >
                            {btnConfig.kanaGroup || detectKanaGroup(btnConfig.name)}行
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleMoveCustomButton(idx, -1)}
                          disabled={idx === 0}
                          style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                          title="上に移動"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleMoveCustomButton(idx, 1)}
                          disabled={idx === customButtons.length - 1}
                          style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                          title="下に移動"
                        >
                          ▼
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          onClick={() => handleRemoveCustomButton(btnConfig.id, btnConfig.name)}
                          style={{ padding: '0 6px', fontSize: '0.7rem', height: '24px' }}
                          title="削除"
                        >
                          削除
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
              </>
            )}
          </section>
        </>
      ) : isModeInclination ? (
        <>
          {/* ① 傾斜用 階数グループ */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: '10px 12px',
              backgroundColor: isFloorDisabled ? '#f0f0f0' : '#ffffff',
              opacity: isFloorDisabled ? 0.5 : 1,
              transition: 'all 0.2s ease',
            }}
          >
            <div
              style={{
                fontWeight: 'bold',
                fontSize: '0.95rem',
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Layers size={18} />
              ① 階数グループ
              {isFloorDisabled && (
                <span style={{ fontSize: '0.75rem', color: '#d9534f', marginLeft: 'auto' }}>
                  ※ 塀・土間選択中のため無効
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', width: '100%' }}>
              {/* 階数① */}
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>階①</span>
                <div className="number-stepper" style={{ flex: 1, minWidth: 0, gap: '4px' }}>
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFloor1Change(-1)}
                    disabled={isFloorDisabled}
                    style={{ width: '36px', height: '38px', flexShrink: 0 }}
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    type="number"
                    className="stepper-input"
                    value={selection.location.floor1 || ''}
                    placeholder="0"
                    onChange={(e) => {
                      const val = Math.max(0, parseInt(e.target.value) || 0);
                      handleFloor1Set(val);
                    }}
                    disabled={isFloorDisabled}
                    style={{ height: '38px', fontSize: '1rem', minWidth: 0, padding: '0 4px', textAlign: 'center' }}
                  />
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFloor1Change(1)}
                    disabled={isFloorDisabled}
                    style={{ width: '36px', height: '38px', flexShrink: 0 }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            </div>

            {/* 階数カスタムボタン */}
            {renderCustomButtonsForCategory('階数', { height: '38px', fontSize: '0.9rem', fontWeight: 'bold' }, 'repeat(4, 1fr)', isFloorDisabled)}
          </section>

          {/* ② 傾斜用 場所グループ & ③ 方向グループ & ④ 部位グループ */}
          {directionInputMode === 'radial' ? (
            renderRadialMenuSection(false)
          ) : (
            <>
              <section
                style={{
                  border: '2px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  backgroundColor: '#ffffff',
                }}
              >
                <div
                  style={{
                    fontWeight: 'bold',
                    fontSize: '0.95rem',
                    marginBottom: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <MapPin size={18} />
                    ② 場所グループ
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#6b7280', fontWeight: 'normal' }}>
                    ドラッグで行移動
                  </div>
                </div>

            {/* 五十音行ボタン（あ、か、さ、た、な、は、ま、や、ら、わ、A） */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(11, 1fr)',
                gap: '2px',
                marginBottom: '8px',
                backgroundColor: '#f3f4f6',
                padding: '3px',
                borderRadius: '6px',
              }}
            >
              {KANA_GROUPS.map((kana) => {
                const isActive = activeInternalKanaGroup === kana;
                const isDragOver = dragOverKana === kana;
                const hasSelected = currentSelectedInternalLocationKana === kana;

                return (
                  <button
                    key={kana}
                    type="button"
                    data-drag-kana-target={kana}
                    onClick={() => {
                      if (suppressClickRef.current) return;
                      setActiveInternalKanaGroup(kana);
                    }}
                    onDragOver={(e) => {
                      if (draggedItem?.type === 'location') {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        setDragOverKana(kana);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverKana === kana) setDragOverKana(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedItem?.type === 'location') {
                        handleDropButtonToKanaGroup(draggedItem.key, kana);
                      }
                      setDragOverKana(null);
                      setDraggedItem(null);
                    }}
                    style={{
                      position: 'relative',
                      height: '34px',
                      padding: '0',
                      fontSize: '0.9rem',
                      fontWeight: isActive ? 'bold' : '600',
                      borderRadius: '4px',
                      border: isDragOver
                        ? '2px dashed #2563eb'
                        : isActive
                        ? '1px solid #2563eb'
                        : '1px solid #d1d5db',
                      backgroundColor: isDragOver
                        ? '#dbeafe'
                        : isActive
                        ? '#2563eb'
                        : '#ffffff',
                      color: isActive ? '#ffffff' : '#374151',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.15s ease',
                      boxShadow: isActive ? '0 1px 3px rgba(37,99,235,0.3)' : 'none',
                    }}
                  >
                    {kana}
                    {/* 選択中の部屋がある場合のインジケーター（点） */}
                    {hasSelected && (
                      <span
                        style={{
                          position: 'absolute',
                          top: '2px',
                          right: '2px',
                          width: '5px',
                          height: '5px',
                          borderRadius: '50%',
                          backgroundColor: isActive ? '#fef08a' : '#2563eb',
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* 選択された行の場所ボタン */}
            {renderUnifiedCategoryButtons(
              '場所',
              DEFAULT_LOCATION_OPTIONS,
              locationOptions,
              'location',
              { height: '48px', fontSize: '0.95rem', padding: '4px', fontWeight: 'bold' },
              'repeat(auto-fill, minmax(75px, 1fr))',
              false,
              activeInternalKanaGroup
            ) || (
              <div
                style={{
                  padding: '14px 8px',
                  textAlign: 'center',
                  fontSize: '0.82rem',
                  color: '#9ca3af',
                  backgroundColor: '#f9fafb',
                  borderRadius: '6px',
                  border: '1px dashed #e5e7eb',
                  marginTop: '6px',
                }}
              >
                「{activeInternalKanaGroup}」行の部屋ボタンはありません
                <div style={{ fontSize: '0.72rem', color: '#b0b7c3', marginTop: '2px' }}>
                  他の部屋ボタンを「{activeInternalKanaGroup}」へドラッグして移動できます
                </div>
              </div>
            )}
          </section>

          {/* ③ 傾斜用 方向グループ */}
              <section
                style={{
                  border: '2px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  backgroundColor: '#ffffff',
                }}
              >
                <div
                  style={{
                    fontWeight: 'bold',
                    fontSize: '0.95rem',
                    marginBottom: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Compass size={18} />
                    ③ 方向グループ
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#666', fontWeight: 'normal' }}>
                    ※最大2つ選択可
                  </span>
                </div>

                <div className="button-grid-3" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                  {directionOptions.map((dir) => {
                    const isSelected = selection.directions.includes(dir);
                    const { dragClass, cursorStyle, dragEvents } = getDragProps('direction', dir);
                    return (
                      <button
                        key={dir}
                        type="button"
                        className={`btn ${isSelected ? 'selected' : ''} ${dragClass}`}
                        onClick={() => {
                          if (suppressClickRef.current) return;
                          handleDirectionToggle(dir);
                        }}
                        {...dragEvents}
                        style={{ height: '48px', fontSize: '1.05rem', ...cursorStyle }}
                      >
                        {dir}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* ④ 傾斜用 部位グループ */}
              <section
                style={{
                  border: '2px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  backgroundColor: '#ffffff',
                }}
              >
                <div
                  style={{
                    fontWeight: 'bold',
                    fontSize: '0.95rem',
                    marginBottom: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Box size={18} />
                    ④ 部位グループ
                  </span>
                </div>

                {renderUnifiedCategoryButtons('部位', DEFAULT_PART_OPTIONS, partOptions, 'part', { height: '48px', fontSize: '0.95rem', padding: '4px' }, 'repeat(4, 1fr)') || (
                  <p style={{ fontSize: '0.85rem', color: '#888', margin: 0, padding: '8px 0', textAlign: 'center' }}>
                    部位ボタンが登録されていません。下エリアから追加してください。
                  </p>
                )}
              </section>
            </>
          )}

          {/* ④ 傾斜数値入力セクション（数値1 / 数値2） */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: '10px 12px',
              backgroundColor: '#f0fdf4',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 'bold', fontSize: '0.95rem', color: '#166534', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={18} color="#16a34a" />
                傾斜数値入力（傾斜値）
              </span>
              <button
                type="button"
                onClick={handleClearInclinationValues}
                style={{ fontSize: '0.75rem', padding: '2px 8px', color: '#64748b' }}
              >
                数値クリア
              </button>
            </div>

            {[0, 1].map((idx) => {
              const item = currentInclinationValues[idx] || { name: `傾斜${idx + 1}`, valueW: 0, valueL: 0, directions: [] };
              const dirs = item.directions || [];
              const isNegative = (item.valueW || 0) < 0;

              const dirButtons = idx === 0 ? ['南', '北'] : ['東', '西'];
              const isSouthNorthBoth = idx === 0 && dirs.includes('南') && dirs.includes('北');
              const isEastWestBoth = idx === 1 && dirs.includes('東') && dirs.includes('西');
              const isBoth = isSouthNorthBoth || isEastWestBoth;

              return (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 8px',
                    backgroundColor: isBoth ? '#fef2f2' : '#ffffff',
                    borderRadius: '6px',
                    border: isBoth ? '1px solid #fca5a5' : '1px solid #bbf7d0',
                  }}
                >
                  {/* 方向ボタン（南/北, 東/西） */}
                  <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                    {dirButtons.map((dir) => {
                      const isDirSelected = dirs.includes(dir);
                      return (
                        <button
                          key={dir}
                          type="button"
                          className={`btn ${isDirSelected ? 'selected' : ''}`}
                          onClick={() => handleInclinationDirectionToggle(idx, dir)}
                          style={{
                            height: '36px',
                            minWidth: '56px',
                            padding: '0 12px',
                            fontSize: '1rem',
                            fontWeight: 'bold',
                          }}
                        >
                          {dir}
                        </button>
                      );
                    })}
                  </div>

                  {/* マイナス (－) 切り替えボタン */}
                  <button
                    type="button"
                    className={`btn ${isNegative ? 'selected' : ''}`}
                    onClick={() => handleInclinationMinusToggle(idx)}
                    disabled={isBoth}
                    style={{
                      height: '36px',
                      width: '36px',
                      fontSize: '1.1rem',
                      padding: 0,
                      fontWeight: 'bold',
                      flexShrink: 0,
                      opacity: isBoth ? 0.4 : 1,
                      cursor: isBoth ? 'not-allowed' : 'pointer',
                    }}
                    title="マイナス符号 (－) を切り替え"
                  >
                    －
                  </button>

                  <div className="number-stepper" style={{ flex: 1, gap: '4px', opacity: isBoth ? 0.4 : 1 }}>
                    <button
                      type="button"
                      className="btn stepper-btn"
                      onClick={() => handleInclinationValueChange(idx, -1)}
                      disabled={isBoth}
                      style={{ flex: 1, height: '36px', padding: 0, fontSize: '0.85rem', fontWeight: 'bold', cursor: isBoth ? 'not-allowed' : 'pointer' }}
                    >
                      -1
                    </button>
                    <input
                      type="number"
                      step="1"
                      className="stepper-input"
                      disabled={isBoth}
                      value={isBoth ? '' : (item.valueW !== undefined && item.valueW !== 0 ? item.valueW : (item.valueW === 0 ? '' : item.valueW))}
                      placeholder={isBoth ? (idx === 0 ? '南北0' : '東西0') : '0'}
                      onChange={(e) => handleInclinationValueInput(idx, e.target.value)}
                      style={{
                        height: '36px',
                        fontSize: '1rem',
                        width: '90px',
                        flexShrink: 0,
                        textAlign: 'center',
                        padding: '0 2px',
                        fontWeight: 'bold',
                        cursor: isBoth ? 'not-allowed' : 'text',
                        backgroundColor: isBoth ? '#f1f5f9' : '#ffffff',
                      }}
                    />
                    <button
                      type="button"
                      className="btn stepper-btn"
                      onClick={() => handleInclinationValueChange(idx, 1)}
                      disabled={isBoth}
                      style={{ flex: 1, height: '36px', padding: 0, fontSize: '0.85rem', fontWeight: 'bold', cursor: isBoth ? 'not-allowed' : 'pointer' }}
                    >
                      +1
                    </button>
                  </div>
                </div>
              );
            })}
          </section>

          {/* ⑤ 状況グループ */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div
              style={{
                fontWeight: 'bold',
                fontSize: '0.95rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FileText size={18} />
                ⑤ 状況グループ
              </span>
              <button
                type="button"
                onClick={() => onChangeSelection({ ...selection, situationText: '' })}
                style={{ fontSize: '0.75rem', padding: '2px 8px', color: '#64748b', cursor: 'pointer' }}
              >
                クリア
              </button>
            </div>

            {/* ボタンエリア（上） */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '6px',
              }}
            >
              <button
                type="button"
                className={`btn ${selection.situationText === '現場より撮影' ? 'selected' : ''}`}
                onClick={() => handleSituationPreset('現場より撮影')}
                style={{
                  height: '38px',
                  fontSize: '0.95rem',
                  fontWeight: 'bold',
                }}
              >
                現場
              </button>
              <button
                type="button"
                className={`btn ${selection.situationText === '家屋№より撮影' || (selection.situationText ?? '').startsWith('家屋№') ? 'selected' : ''}`}
                onClick={() => setIsSituationHouseModalOpen(true)}
                style={{
                  height: '38px',
                  fontSize: '0.95rem',
                  fontWeight: 'bold',
                }}
              >
                家屋
              </button>
              <button
                type="button"
                className={`btn ${selection.situationText === 'より撮影' ? 'selected' : ''}`}
                onClick={() => handleSituationPreset('より撮影')}
                style={{
                  height: '38px',
                  fontSize: '0.95rem',
                  fontWeight: 'bold',
                }}
              >
                その他
              </button>
            </div>

            {/* 入力ボックス（下） */}
            <input
              type="text"
              className="stepper-input"
              placeholder="テキスト入力"
              value={selection.situationText || ''}
              onChange={(e) =>
                onChangeSelection({
                  ...selection,
                  situationText: e.target.value,
                })
              }
              style={{
                width: '100%',
                height: '42px',
                fontSize: '0.95rem',
                textAlign: 'left',
                padding: '0 10px',
                boxSizing: 'border-box',
              }}
            />
          </section>

          {/* メモグループ */}
          {renderMemoGroup('メモグループ')}

          {/* ⑥ 傾斜用カスタムボタン管理エリア */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: isInclinationCustomOpen ? '10px 12px' : '8px 12px',
              backgroundColor: '#fafafa',
              marginTop: '8px',
              transition: 'all 0.2s ease',
            }}
          >
            <div
              onClick={toggleInclinationCustomOpen}
              style={{
                fontWeight: 'bold',
                fontSize: '0.95rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                userSelect: 'none',
                marginBottom: isInclinationCustomOpen ? '10px' : '0',
              }}
              title={isInclinationCustomOpen ? 'クリックして折りたたむ' : 'クリックして展開する'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>傾斜用カスタムボタン管理・種類設定</span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    color: '#64748b',
                    backgroundColor: '#e2e8f0',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontWeight: 'normal',
                  }}
                >
                  {customButtons.length}件
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  color: '#4f46e5',
                  fontSize: '0.8rem',
                  fontWeight: '600',
                }}
              >
                <span>{isInclinationCustomOpen ? '閉じる' : '開く'}</span>
                {isInclinationCustomOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </div>
            </div>

            {isInclinationCustomOpen && (
              <>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  value={newButtonName}
                  onChange={(e) => setNewButtonName(e.target.value)}
                  placeholder="新しいボタン名..."
                  style={{
                    flex: 1,
                    height: '36px',
                    padding: '0 8px',
                    borderRadius: '4px',
                    border: '1px solid #ccc',
                    fontSize: '0.9rem',
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddCustomButton();
                  }}
                />
                <button
                  type="button"
                  className="btn selected"
                  onClick={handleAddCustomButton}
                  style={{ height: '36px', padding: '0 12px', fontSize: '0.85rem' }}
                >
                  <Plus size={16} />
                  追加
                </button>
              </div>

              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#555' }}>種類:</span>
                {(['部位', '場所', '階数'] as CustomButtonCategory[]).map((cat) => (
                  <label key={cat} style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '2px', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="newBtnCatInc"
                      checked={newButtonCategory === cat}
                      onChange={() => setNewButtonCategory(cat)}
                    />
                    {cat}
                  </label>
                ))}
              </div>
            </div>

            {customButtons.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  maxHeight: '220px',
                  overflowY: 'auto',
                  border: '2px solid var(--border-color)',
                  borderRadius: '6px',
                  padding: '6px',
                  backgroundColor: '#ffffff',
                }}
              >
                {customButtons.map((btnConfig, idx) => {
                  const isVoice = btnConfig.isVoice || btnConfig.name === '音声入力';

                  if (isVoice) {
                    return (
                      <div
                        key={btnConfig.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, idx)}
                        onDragOver={handleDragOver}
                        onDrop={(e) => handleDrop(e, idx)}
                        className={`custom-btn-item ${draggedIdx === idx ? 'dragging' : ''}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 8px',
                          backgroundColor: '#f5f3ff',
                          borderRadius: '4px',
                          border: '1.5px solid #818cf8',
                          cursor: 'grab',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <GripVertical size={16} color="#6366f1" />
                          <Mic size={15} color="#4f46e5" />
                          <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#312e81' }}>{btnConfig.name}</span>
                          <span
                            className="category-badge"
                            style={{
                              backgroundColor: '#4f46e5',
                              color: '#ffffff',
                              border: 'none',
                              fontSize: '0.65rem',
                              padding: '1px 5px',
                              borderRadius: '4px',
                              fontWeight: 'bold',
                            }}
                          >
                            音声 (固定)
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => handleMoveCustomButton(idx, -1)}
                            disabled={idx === 0}
                            style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                            title="上に移動"
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => handleMoveCustomButton(idx, 1)}
                            disabled={idx === customButtons.length - 1}
                            style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                            title="下に移動"
                          >
                            ▼
                          </button>
                          <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600', padding: '0 4px' }}>
                            削除不可
                          </span>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={btnConfig.id}
                      draggable
                      onDragStart={(e) => handleDragStart(e, idx)}
                      onDragOver={handleDragOver}
                      onDrop={(e) => handleDrop(e, idx)}
                      className={`custom-btn-item ${draggedIdx === idx ? 'dragging' : ''}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 8px',
                        backgroundColor: '#f8f9fa',
                        borderRadius: '4px',
                        border: '1px solid #ddd',
                        cursor: 'grab',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <GripVertical size={16} color="#888" />
                        <span style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>{btnConfig.name}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleCategory(btnConfig.id)}
                          className={`category-badge ${btnConfig.category === '場所'
                            ? 'category-location'
                            : btnConfig.category === '階数'
                              ? 'category-floor'
                              : btnConfig.category === '部位'
                                ? 'category-part'
                                : btnConfig.category === '未定義'
                                  ? 'category-undefined'
                                  : 'category-damage'
                            }`}
                          style={{ cursor: 'pointer', border: 'none' }}
                          title="クリックして種類切り替え"
                        >
                          {btnConfig.category} (切替)
                        </button>

                        {btnConfig.category === '場所' && (
                          <span
                            style={{
                              fontSize: '0.72rem',
                              color: '#2563eb',
                              backgroundColor: '#eff6ff',
                              padding: '1px 5px',
                              borderRadius: '3px',
                              fontWeight: 'bold',
                            }}
                          >
                            {btnConfig.kanaGroup || detectKanaGroup(btnConfig.name)}行
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleMoveCustomButton(idx, -1)}
                          disabled={idx === 0}
                          style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                          title="上に移動"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleMoveCustomButton(idx, 1)}
                          disabled={idx === customButtons.length - 1}
                          style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                          title="下に移動"
                        >
                          ▼
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          onClick={() => handleRemoveCustomButton(btnConfig.id, btnConfig.name)}
                          style={{ padding: '0 6px', fontSize: '0.7rem', height: '24px' }}
                          title="削除"
                        >
                          削除
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
              </>
            )}
          </section>
        </>
      ) : (
        <>
          {/* サブタイトル */}
          <div className="survey-title">
            <span style={{ fontSize: '0.95rem' }}>ボタン選択（①階数 ②場所 ③方向 ④部位 ⑤損傷 ⑥状況）</span>
          </div>

          {/* ① 階数グループ */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: '10px 12px',
              backgroundColor: isFloorDisabled ? '#f0f0f0' : '#ffffff',
              opacity: isFloorDisabled ? 0.5 : 1,
              transition: 'all 0.2s ease',
            }}
          >
            <div
              style={{
                fontWeight: 'bold',
                fontSize: '0.95rem',
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Layers size={18} />
              ① 階数グループ
              {isFloorDisabled && (
                <span style={{ fontSize: '0.75rem', color: '#d9534f', marginLeft: 'auto' }}>
                  ※ 塀・土間選択中のため無効
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', width: '100%' }}>
              {/* 階数① */}
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>階①</span>
                <div className="number-stepper" style={{ flex: 1, minWidth: 0, gap: '2px' }}>
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFloor1Change(-1)}
                    disabled={isFloorDisabled}
                    style={{ width: '32px', height: '38px', flexShrink: 0 }}
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    type="number"
                    className="stepper-input"
                    value={selection.location.floor1 || ''}
                    placeholder="0"
                    onChange={(e) => {
                      const val = Math.max(0, parseInt(e.target.value) || 0);
                      handleFloor1Set(val);
                    }}
                    disabled={isFloorDisabled}
                    style={{ height: '38px', fontSize: '0.95rem', minWidth: 0, padding: '0 4px', textAlign: 'center' }}
                  />
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFloor1Change(1)}
                    disabled={isFloorDisabled}
                    style={{ width: '32px', height: '38px', flexShrink: 0 }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              {/* 階数② */}
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>階②</span>
                <div className="number-stepper" style={{ flex: 1, minWidth: 0, gap: '2px' }}>
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFloor2Change(-1)}
                    disabled={isFloorDisabled}
                    style={{ width: '32px', height: '38px', flexShrink: 0 }}
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    type="number"
                    className="stepper-input"
                    value={selection.location.floor2 || ''}
                    placeholder="0"
                    onChange={(e) => {
                      const val = Math.max(0, parseInt(e.target.value) || 0);
                      handleFloor2Set(val);
                    }}
                    disabled={isFloorDisabled}
                    style={{ height: '38px', fontSize: '0.95rem', minWidth: 0, padding: '0 4px', textAlign: 'center' }}
                  />
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => handleFloor2Change(1)}
                    disabled={isFloorDisabled}
                    style={{ width: '32px', height: '38px', flexShrink: 0 }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            </div>

            {/* 階数カスタムボタン */}
            {renderCustomButtonsForCategory('階数', { height: '38px', fontSize: '0.9rem', fontWeight: 'bold' }, 'repeat(4, 1fr)', isFloorDisabled)}
          </section>

          {/* ② 場所グループ & ③ 方向グループ & ④ 部位グループ */}
          {directionInputMode === 'radial' ? (
            renderRadialMenuSection(true)
          ) : (
            <>
              <section
                style={{
                  border: '2px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  backgroundColor: '#ffffff',
                }}
              >
                <div
                  style={{
                    fontWeight: 'bold',
                    fontSize: '0.95rem',
                    marginBottom: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <MapPin size={18} />
                    ② 場所グループ
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#666', fontWeight: 'normal' }}>
                    ※1つのみ選択
                  </span>
                </div>

                {/* 場所ボタン */}
                {renderUnifiedCategoryButtons('場所', DEFAULT_LOCATION_OPTIONS, locationOptions, 'location', { height: '48px', fontSize: '0.95rem', padding: '4px', fontWeight: 'bold' }, 'repeat(6, 1fr)')}
              </section>

              {/* ③ 方向グループ */}
              <section
                style={{
                  border: '2px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '10px 12px',
                }}
              >
                <div
                  style={{
                    fontWeight: 'bold',
                    fontSize: '0.95rem',
                    marginBottom: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Compass size={18} />
                    ③ 方向グループ
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#666', fontWeight: 'normal' }}>
                    ※最大2つ選択可
                  </span>
                </div>

                <div className="button-grid-3" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                  {directionOptions.map((dir) => {
                    const isSelected = selection.directions.includes(dir);
                    const { dragClass, cursorStyle, dragEvents } = getDragProps('direction', dir);
                    return (
                      <button
                        key={dir}
                        type="button"
                        className={`btn ${isSelected ? 'selected' : ''} ${dragClass}`}
                        onClick={() => {
                          if (suppressClickRef.current) return;
                          handleDirectionToggle(dir);
                        }}
                        {...dragEvents}
                        style={{ height: '48px', fontSize: '1.05rem', ...cursorStyle }}
                      >
                        {dir}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* ④ 部位グループ */}
              <section
                style={{
                  border: '2px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '10px 12px',
                }}
              >
                <div
                  style={{
                    fontWeight: 'bold',
                    fontSize: '0.95rem',
                    marginBottom: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Box size={18} />
                    ④ 部位グループ
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#666', fontWeight: 'normal' }}>
                    ※1つのみ選択
                  </span>
                </div>

                {renderUnifiedCategoryButtons('部位', DEFAULT_PART_OPTIONS, partOptions, 'part', { height: '48px', fontSize: '0.95rem', padding: '4px' }, 'repeat(4, 1fr)')}
              </section>
            </>
          )}

          {/* ⑤ 損傷グループ */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div
              style={{
                fontWeight: 'bold',
                fontSize: '0.95rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={18} />
                ⑤ 損傷グループ
              </span>
              <span style={{ fontSize: '0.75rem', color: '#666', fontWeight: 'normal' }}>
                ※最大2つ選択可
              </span>
            </div>

            {renderUnifiedCategoryButtons('損傷', DEFAULT_DAMAGE_OPTIONS, damageOptions, 'damage', { height: '48px', fontSize: '1rem' }, 'repeat(5, 1fr)')}

            {/* 選択された損傷の数値入力フォーム (数値W, 数値L / 全般, 多数) */}
            {selection.damages && selection.damages.length > 0 && (
              <div
                style={{
                  marginTop: '4px',
                  padding: '8px 10px',
                  backgroundColor: '#f8f9fa',
                  border: '1px dashed var(--border-color)',
                  borderRadius: '6px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#333' }}>
                  損傷の数値入力・詳細指定
                </span>

                {selection.damages.map((dmg, idx) => (
                  <div
                    key={dmg.name}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      borderBottom: idx < selection.damages.length - 1 ? '1px dashed #ddd' : 'none',
                      paddingBottom: idx < selection.damages.length - 1 ? '8px' : '0',
                    }}
                  >
                    {/* 損傷名エリア */}
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#1d4ed8' }}>
                        {dmg.name}
                      </span>
                    </div>

                    {/* 「左右」「上下」「<」「50」「L有」「全体」「多数」ボタン */}
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={`btn ${selection.damages.some((d) => d.name.startsWith('左') || d.name.startsWith('右')) ? 'selected' : ''}`}
                        onClick={() => handleDamageDirectionPreset('左右')}
                        disabled={selection.damages.length !== 1}
                        style={{
                          height: '28px',
                          fontSize: '0.75rem',
                          padding: '0 8px',
                          opacity: selection.damages.length !== 1 ? 0.5 : 1,
                          cursor: selection.damages.length !== 1 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        左右
                      </button>
                      <button
                        type="button"
                        className={`btn ${selection.damages.some((d) => d.name.startsWith('上') || d.name.startsWith('下')) ? 'selected' : ''}`}
                        onClick={() => handleDamageDirectionPreset('上下')}
                        disabled={selection.damages.length !== 1}
                        style={{
                          height: '28px',
                          fontSize: '0.75rem',
                          padding: '0 8px',
                          opacity: selection.damages.length !== 1 ? 0.5 : 1,
                          cursor: selection.damages.length !== 1 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        上下
                      </button>
                      <button
                        type="button"
                        className={`btn ${dmg.isLessThan ? 'selected' : ''}`}
                        onClick={() => handleDamageLessThanToggle(idx)}
                        style={{ height: '28px', fontSize: '0.8rem', padding: '0 8px', fontWeight: 'bold' }}
                        title="以下 (＜) を指定"
                      >
                        &lt;
                      </button>
                      <button
                        type="button"
                        className={`btn ${dmg.valueW === 50 ? 'selected' : ''}`}
                        onClick={() => handleDamage50Set(idx)}
                        style={{ height: '28px', fontSize: '0.75rem', padding: '0 8px', fontWeight: dmg.valueW === 50 ? 'bold' : 'normal' }}
                      >
                        50
                      </button>
                      <button
                        type="button"
                        className={`btn ${(dmg.hasL || (dmg.valueL || 0) > 0) ? 'selected' : ''}`}
                        onClick={() => handleDamageLHasToggle(idx)}
                        style={{ height: '28px', fontSize: '0.75rem', padding: '0 8px', fontWeight: (dmg.hasL || (dmg.valueL || 0) > 0) ? 'bold' : 'normal' }}
                        title="L有 (数値Lの入力欄表示)"
                      >
                        L有
                      </button>
                      <button
                        type="button"
                        className={`btn ${(dmg.preset === '全体' || dmg.preset === '全般') ? 'selected' : ''}`}
                        onClick={() => handleDamagePresetToggle(idx, '全体')}
                        style={{ height: '28px', fontSize: '0.75rem', padding: '0 8px' }}
                      >
                        全体
                      </button>
                      <button
                        type="button"
                        className={`btn ${dmg.preset === '多数' ? 'selected' : ''}`}
                        onClick={() => handleDamagePresetToggle(idx, '多数')}
                        style={{ height: '28px', fontSize: '0.75rem', padding: '0 8px' }}
                      >
                        多数
                      </button>
                      {dmg.name.replace(/^[左右上下]/, '') === '開閉不良' && (
                        <button
                          type="button"
                          className={`btn ${dmg.preset ? 'selected' : ''}`}
                          onClick={() => {
                            setOpenFailureTargetIndex(idx);
                            setIsOpenFailureModalOpen(true);
                          }}
                          style={{
                            height: '28px',
                            fontSize: '0.75rem',
                            padding: '0 8px',
                            fontWeight: 'bold',
                          }}
                          title="開閉不良の補足指定（重し、上ツマリ等）"
                        >
                          {dmg.preset ? `補足: ${dmg.preset}` : '補足設定'}
                        </button>
                      )}
                    </div>

                    {/* 数値(W/L)入力ボックス（「全体」「多数」選択時も入力可能） */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {/* 数値1W / 数値2W */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 'bold', minWidth: '38px', flexShrink: 0 }}>
                          数値{idx + 1}W:
                        </span>
                        <div className="number-stepper" style={{ flex: 1, gap: '2px' }}>
                          <button
                            type="button"
                            className="btn stepper-btn"
                            onClick={() => handleDamageValueWChange(idx, -1.0)}
                            style={{ flex: 1, height: '34px', padding: 0 }}
                          >
                            <Minus size={12} />
                          </button>
                          <button
                            type="button"
                            className="btn stepper-btn"
                            onClick={() => handleDamageValueWChange(idx, -0.5)}
                            style={{ flex: 1, height: '34px', fontSize: '0.75rem', padding: 0 }}
                          >
                            -0.5
                          </button>
                          <input
                            type="number"
                            step="0.1"
                            className="stepper-input"
                            value={dmg.valueW || ''}
                            placeholder="0"
                            onChange={(e) => handleDamageValueWInput(idx, e.target.value)}
                            style={{ height: '34px', fontSize: '0.9rem', width: '126px', flexShrink: 0, textAlign: 'center', padding: '0 2px' }}
                          />
                          <button
                            type="button"
                            className="btn stepper-btn"
                            onClick={() => handleDamageValueWChange(idx, 0.5)}
                            style={{ flex: 1, height: '34px', fontSize: '0.75rem', padding: 0 }}
                          >
                            +0.5
                          </button>
                          <button
                            type="button"
                            className="btn stepper-btn"
                            onClick={() => handleDamageValueWChange(idx, 1.0)}
                            style={{ flex: 1, height: '34px', padding: 0 }}
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>

                      {/* 数値1L / 数値2L（「L有」選択時のみ表示） */}
                      {(dmg.hasL || (dmg.valueL || 0) > 0) && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: 'bold', minWidth: '38px', flexShrink: 0 }}>
                            数値{idx + 1}L:
                          </span>
                          <div className="number-stepper" style={{ flex: 1, gap: '2px' }}>
                            <button
                              type="button"
                              className="btn stepper-btn"
                              onClick={() => handleDamageValueLChange(idx, -1.0)}
                              style={{ flex: 1, height: '34px', padding: 0 }}
                            >
                              <Minus size={12} />
                            </button>
                            <button
                              type="button"
                              className="btn stepper-btn"
                              onClick={() => handleDamageValueLChange(idx, -0.5)}
                              style={{ flex: 1, height: '34px', fontSize: '0.75rem', padding: 0 }}
                            >
                              -0.5
                            </button>
                            <input
                              type="number"
                              step="0.1"
                              className="stepper-input"
                              value={dmg.valueL || ''}
                              placeholder="全長"
                              onChange={(e) => handleDamageValueLInput(idx, e.target.value)}
                              style={{ height: '34px', fontSize: '0.9rem', width: '126px', flexShrink: 0, textAlign: 'center', padding: '0 2px' }}
                            />
                            <button
                              type="button"
                              className="btn stepper-btn"
                              onClick={() => handleDamageValueLChange(idx, 0.5)}
                              style={{ flex: 1, height: '34px', fontSize: '0.75rem', padding: 0 }}
                            >
                              +0.5
                            </button>
                            <button
                              type="button"
                              className="btn stepper-btn"
                              onClick={() => handleDamageValueLChange(idx, 1.0)}
                              style={{ flex: 1, height: '34px', padding: 0 }}
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>



          {/* ⑥ 状況グループ */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div
              style={{
                fontWeight: 'bold',
                fontSize: '0.95rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FileText size={18} />
                ⑥ 状況グループ
              </span>
              <button
                type="button"
                onClick={() => onChangeSelection({ ...selection, situationText: '' })}
                style={{ fontSize: '0.75rem', padding: '2px 8px', color: '#64748b', cursor: 'pointer' }}
              >
                クリア
              </button>
            </div>

            {/* ボタンエリア（上） */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '6px',
              }}
            >
              <button
                type="button"
                className={`btn ${selection.situationText === '現場より撮影' ? 'selected' : ''}`}
                onClick={() => handleSituationPreset('現場より撮影')}
                style={{
                  height: '38px',
                  fontSize: '0.95rem',
                  fontWeight: 'bold',
                }}
              >
                現場
              </button>
              <button
                type="button"
                className={`btn ${selection.situationText === '家屋№より撮影' || (selection.situationText ?? '').startsWith('家屋№') ? 'selected' : ''}`}
                onClick={() => setIsSituationHouseModalOpen(true)}
                style={{
                  height: '38px',
                  fontSize: '0.95rem',
                  fontWeight: 'bold',
                }}
              >
                家屋
              </button>
              <button
                type="button"
                className={`btn ${selection.situationText === 'より撮影' ? 'selected' : ''}`}
                onClick={() => handleSituationPreset('より撮影')}
                style={{
                  height: '38px',
                  fontSize: '0.95rem',
                  fontWeight: 'bold',
                }}
              >
                その他
              </button>
            </div>

            {/* テキスト入力ボックス（下） */}
            <input
              type="text"
              className="stepper-input"
              placeholder="テキスト入力"
              value={selection.situationText || ''}
              onChange={(e) =>
                onChangeSelection({
                  ...selection,
                  situationText: e.target.value,
                })
              }
              style={{
                width: '100%',
                height: '42px',
                fontSize: '0.95rem',
                textAlign: 'left',
                padding: '0 10px',
                boxSizing: 'border-box',
              }}
            />
          </section>

          {/* メモグループ */}
          {renderMemoGroup('メモグループ')}

          {/* 外部用カスタムボタン管理・種類設定 */}
          <section
            style={{
              border: '2px solid var(--border-color)',
              borderRadius: '8px',
              padding: isExternalCustomOpen ? '10px 12px' : '8px 12px',
              backgroundColor: '#fafafa',
              transition: 'all 0.2s ease',
            }}
          >
            <div
              onClick={toggleExternalCustomOpen}
              style={{
                fontWeight: 'bold',
                fontSize: '0.95rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                userSelect: 'none',
                marginBottom: isExternalCustomOpen ? '10px' : '0',
              }}
              title={isExternalCustomOpen ? 'クリックして折りたたむ' : 'クリックして展開する'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>外部用カスタムボタン管理・種類設定</span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    color: '#64748b',
                    backgroundColor: '#e2e8f0',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontWeight: 'normal',
                  }}
                >
                  {customButtons.length}件
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  color: '#4f46e5',
                  fontSize: '0.8rem',
                  fontWeight: '600',
                }}
              >
                <span>{isExternalCustomOpen ? '閉じる' : '開く'}</span>
                {isExternalCustomOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </div>
            </div>

            {isExternalCustomOpen && (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '10px' }}>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="text"
                      placeholder="登録する文字列（例：犬走, ひび割れ）"
                      value={newButtonName}
                      onChange={(e) => setNewButtonName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomButton();
                        }
                      }}
                      style={{
                        flex: 1,
                        height: '36px',
                        borderRadius: '6px',
                        border: '2px solid var(--border-color)',
                        padding: '0 8px',
                        fontSize: '0.85rem',
                      }}
                    />
                    <button
                      type="button"
                      className="btn"
                      onClick={handleAddCustomButton}
                      style={{ height: '36px', fontSize: '0.85rem', padding: '0 12px' }}
                    >
                      追加
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>登録種別:</span>
                    {(['損傷', '場所', '階数', '部位'] as CustomButtonCategory[]).map((cat) => (
                      <label key={cat} style={{ fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}>
                        <input
                          type="radio"
                          name="newBtnCatExt"
                          checked={newButtonCategory === cat}
                          onChange={() => setNewButtonCategory(cat)}
                        />
                        {cat}
                      </label>
                    ))}
                  </div>
                </div>

                {customButtons.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      maxHeight: '220px',
                      overflowY: 'auto',
                      border: '2px solid var(--border-color)',
                      borderRadius: '6px',
                      padding: '6px',
                      backgroundColor: '#ffffff',
                    }}
                  >
                    {customButtons.map((btnConfig, idx) => {
                      const isVoice = btnConfig.isVoice || btnConfig.name === '音声入力';

                      if (isVoice) {
                        return (
                          <div
                            key={btnConfig.id}
                            draggable
                            onDragStart={(e) => handleDragStart(e, idx)}
                            onDragOver={handleDragOver}
                            onDrop={(e) => handleDrop(e, idx)}
                            className={`custom-btn-item ${draggedIdx === idx ? 'dragging' : ''}`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '6px 8px',
                              backgroundColor: '#f5f3ff',
                              borderRadius: '4px',
                              border: '1.5px solid #818cf8',
                              cursor: 'grab',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <GripVertical size={16} color="#6366f1" />
                              <Mic size={15} color="#4f46e5" />
                              <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#312e81' }}>{btnConfig.name}</span>
                              <span
                                className="category-badge"
                                style={{
                                  backgroundColor: '#4f46e5',
                                  color: '#ffffff',
                                  border: 'none',
                                  fontSize: '0.65rem',
                                  padding: '1px 5px',
                                  borderRadius: '4px',
                                  fontWeight: 'bold',
                                }}
                              >
                                音声 (固定)
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <button
                                type="button"
                                className="btn"
                                onClick={() => handleMoveCustomButton(idx, -1)}
                                disabled={idx === 0}
                                style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                                title="上に移動"
                              >
                                ▲
                              </button>
                              <button
                                type="button"
                                className="btn"
                                onClick={() => handleMoveCustomButton(idx, 1)}
                                disabled={idx === customButtons.length - 1}
                                style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                                title="下に移動"
                              >
                                ▼
                              </button>
                              <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600', padding: '0 4px' }}>
                                削除不可
                              </span>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={btnConfig.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, idx)}
                          onDragOver={handleDragOver}
                          onDrop={(e) => handleDrop(e, idx)}
                          className={`custom-btn-item ${draggedIdx === idx ? 'dragging' : ''}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '6px 8px',
                            backgroundColor: '#f8f9fa',
                            borderRadius: '4px',
                            border: '1px solid #ddd',
                            cursor: 'grab',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <GripVertical size={16} color="#888" />
                            <span style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>{btnConfig.name}</span>
                            <button
                              type="button"
                              onClick={() => handleToggleCategory(btnConfig.id)}
                              className={`category-badge ${btnConfig.category === '場所'
                                ? 'category-location'
                                : btnConfig.category === '階数'
                                  ? 'category-floor'
                                  : btnConfig.category === '部位'
                                    ? 'category-part'
                                    : btnConfig.category === '未定義'
                                      ? 'category-undefined'
                                      : 'category-damage'
                                }`}
                              style={{ cursor: 'pointer', border: 'none' }}
                              title="クリックして種類切り替え"
                            >
                              {btnConfig.category} (切替)
                            </button>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <button
                              type="button"
                              className="btn"
                              onClick={() => handleMoveCustomButton(idx, -1)}
                              disabled={idx === 0}
                              style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                              title="上に移動"
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              className="btn"
                              onClick={() => handleMoveCustomButton(idx, 1)}
                              disabled={idx === customButtons.length - 1}
                              style={{ padding: '0', fontSize: '0.75rem', height: '24px', width: '24px' }}
                              title="下に移動"
                            >
                              ▼
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger"
                              onClick={() => handleRemoveCustomButton(btnConfig.id, btnConfig.name)}
                              style={{ padding: '0 6px', fontSize: '0.7rem', height: '24px' }}
                              title="削除"
                            >
                              削除
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}

      {/* 「場所」カテゴリの番号選択ポップアップ modal (提案2) */}
      {
        locationModalBtn && (() => {
          const baseName = locationModalBtn.name;
          const currentSelections = currentCustomSelections;
          const currentSelectedFullName = currentSelections.find(
            (item) => item === baseName || (item.startsWith(baseName) && /[①-⑳]$/.test(item))
          );

          const circleNumbers = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨'];

          return (
            <div className="modal-overlay" onClick={() => setLocationModalBtn(null)}>
              <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '360px' }}>
                <div className="modal-header" style={{ paddingBottom: '8px' }}>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <MapPin size={18} color="#0d6efd" />
                    「{baseName}」の番号を選択
                  </h3>
                </div>

                <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <p style={{ fontSize: '0.82rem', color: '#666', margin: 0 }}>
                    付与する部屋番号（①〜⑨）を選択してください。
                  </p>

                  {/* 番号選択エリア */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {/* 番号なし（ベース名称） */}
                    <button
                      type="button"
                      className={`btn ${currentSelectedFullName === baseName ? 'selected' : ''}`}
                      onClick={() => handleSelectLocationNumber('')}
                      style={{
                        height: '40px',
                        fontSize: '0.95rem',
                        fontWeight: 'bold',
                        width: '100%',
                      }}
                    >
                      番号なし（{baseName}）
                    </button>

                    {/* ① 〜 ⑨ のグリッド */}
                    <div className="button-grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px' }}>
                      {circleNumbers.map((num) => {
                        const fullName = `${baseName}${num}`;
                        const isSelected = currentSelectedFullName === fullName;

                        return (
                          <button
                            key={num}
                            type="button"
                            className={`btn ${isSelected ? 'selected' : ''}`}
                            onClick={() => handleSelectLocationNumber(num)}
                            style={{
                              height: '44px',
                              fontSize: '1.1rem',
                              fontWeight: 'bold',
                            }}
                          >
                            {num}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="modal-footer" style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginTop: '12px' }}>
                  {currentSelectedFullName ? (
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={() => handleSelectLocationNumber(null)}
                      style={{ flex: 1, padding: '8px 12px' }}
                    >
                      選択解除
                    </button>
                  ) : (
                    <div style={{ flex: 1 }} />
                  )}

                  <button
                    type="button"
                    onClick={() => setLocationModalBtn(null)}
                    style={{ minWidth: '80px', padding: '8px 12px' }}
                  >
                    閉じる
                  </button>
                </div>
              </div>
            </div>
          );
        })()
      }

      {/* 場所カテゴリー設定モーダル（建物種別ベース・最大12個） */}
      <LocationCategoryModal
        isOpen={isLocationCategoryModalOpen}
        onClose={() => setIsLocationCategoryModalOpen(false)}
        categories={locationCategories}
        initialCategoryId={activeLocationCategory?.id || ''}
        allAvailableLocations={allInternalAvailableLocations}
        onChangeCategories={setLocationCategories}
        onSelectActiveCategory={setActiveLocationCategoryId}
        onCreateNewLocationButton={handleCreateLocationFromCategoryModal}
      />

      {/* 音声入力モーダル */}
      <VoiceInputModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onRegister={handleRegisterVoiceText}
      />

      {/* 開閉不良 損傷補足モーダル */}
      <OpenFailureModal
        isOpen={isOpenFailureModalOpen}
        onClose={() => setIsOpenFailureModalOpen(false)}
        currentPreset={
          openFailureTargetIndex !== null && selection.damages?.[openFailureTargetIndex]
            ? selection.damages[openFailureTargetIndex].preset
            : selection.damages?.find((d) => d.name.replace(/^[左右上下]/, '') === '開閉不良')?.preset
        }
        damageName={
          openFailureTargetIndex !== null && selection.damages?.[openFailureTargetIndex]
            ? selection.damages[openFailureTargetIndex].name
            : '開閉不良'
        }
        onSelectPreset={handleSelectOpenFailurePreset}
        onClearPreset={handleClearOpenFailurePreset}
        onRemoveDamage={handleRemoveOpenFailureDamage}
      />

      {/* 家屋番号（状況テキスト）入力モーダル */}
      <SituationHouseModal
        isOpen={isSituationHouseModalOpen}
        onClose={() => setIsSituationHouseModalOpen(false)}
        currentSituationText={selection.situationText}
        onConfirm={handleConfirmSituationHouseText}
        onClear={handleClearSituationHouseText}
      />
    </main>
  );
};
