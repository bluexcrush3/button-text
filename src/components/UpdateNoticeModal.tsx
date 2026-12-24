import React from 'react';
import { Sparkles, Check, X } from 'lucide-react';

interface UpdateNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UpdateNoticeModal: React.FC<UpdateNoticeModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1300 }}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '92%',
          maxWidth: '460px',
          padding: 0,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          gap: 0,
        }}
      >
        <div
          className="modal-header"
          style={{
            padding: '12px 16px',
            borderBottom: '2px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#eff6ff',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={20} color="#2563eb" />
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 'bold', color: '#1e3a8a' }}>
              仕様変更のお知らせ
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            style={{ padding: '4px 6px', border: 'none', background: 'none', cursor: 'pointer' }}
          >
            <X size={20} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            fontSize: '0.88rem',
            lineHeight: 1.55,
            color: '#1e293b',
            overflowY: 'auto',
            flex: 1,
            minHeight: 0,
          }}
        >
          <p style={{ margin: 0, color: '#475569', fontSize: '0.84rem' }}>
            入力操作をより快適にするため、以下の仕様を変更しました。
          </p>

          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1.5px solid #cbd5e1',
              borderRadius: '8px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div>
              <div style={{ fontWeight: 'bold', color: '#1d4ed8' }}>
                1. 場所カテゴリーによる振り分け（内部・傾斜モード）
              </div>
              <div style={{ fontSize: '0.82rem', color: '#334155', marginTop: '2px' }}>
                五十音タブに代わり、建物種別などの「場所カテゴリー」でボタンを表示します。右上の「設定」からカテゴリーの追加・編集や、複数カテゴリーへの重複登録ができます。
              </div>
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '8px' }}>
              <div style={{ fontWeight: 'bold', color: '#1d4ed8' }}>
                2. 場所番号（①〜⑩）の直接入力（内部・傾斜モード）
              </div>
              <div style={{ fontSize: '0.82rem', color: '#334155', marginTop: '2px' }}>
                場所選択時の番号ポップアップを廃止し、場所グループ下部の番号ボタン（①〜③、④〜⑩は開閉式）から直接付け替え・解除できるようになりました。
              </div>
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '8px' }}>
              <div style={{ fontWeight: 'bold', color: '#1d4ed8' }}>
                3. ラジアルメニュー切替をグループ単位に配置
              </div>
              <div style={{ fontSize: '0.82rem', color: '#334155', marginTop: '2px' }}>
                各「●●グループ」の右側に配置した「切替」ボタンで、グループごとに通常ボタンとラジアルメニューを個別に切り替えられます。
              </div>
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '8px' }}>
              <div style={{ fontWeight: 'bold', color: '#1d4ed8' }}>
                4. 横持ちモード（2カラムレイアウト）の追加
              </div>
              <div style={{ fontSize: '0.82rem', color: '#334155', marginTop: '2px' }}>
                ヘッダーの「横持ち」ボタンで、階数・場所・部位（左）と方向・損傷（右）を並べた2カラム表示に切り替えられ、縦スクロールを大幅に減らせます。
              </div>
            </div>
          </div>
        </div>

        <div
          className="modal-footer"
          style={{
            padding: '10px 16px',
            borderTop: '2px solid var(--border-color)',
            backgroundColor: '#f8fafc',
          }}
        >
          <button type="button" className="selected" onClick={onClose} style={{ width: '100%' }}>
            <Check size={16} />
            確認しました
          </button>
        </div>
      </div>
    </div>
  );
};

