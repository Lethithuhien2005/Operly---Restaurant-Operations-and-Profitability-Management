import React, { useState } from 'react';
import { Search, Ban, CheckCircle2, AlertTriangle, X, Utensils } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const DishImage = ({ image, name }) => {
  const [hasError, setHasError] = useState(false);
  const source = typeof image === 'string' ? image : '';
  const isImageUrl = /^https?:\/\//i.test(source) || source.startsWith('/');
  if (isImageUrl && !hasError) {
    return <img src={source} alt={name} className="w-12 h-12 rounded-lg object-cover shrink-0" onError={() => setHasError(true)} />;
  }
  if (source && !isImageUrl) return <span className="w-12 h-12 rounded-lg shrink-0 flex items-center justify-center text-2xl">{source}</span>;
  return <span className="w-12 h-12 rounded-lg shrink-0 flex items-center justify-center bg-slate-800 text-slate-400"><Utensils size={20} aria-label={`${name} image unavailable`} /></span>;
};

export const Kitchen86Modal = ({ isOpen, onClose, menuItems, onToggle86 }) => {
  const {
    t,
    formatCurrency,
    translateCategory,
    translateDishName,
    translateDishDescription,
    translateStation,
    translateBackendText,
  } = useLanguage();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  if (!isOpen) return null;

  const categories = ['All', 'Hotpot', 'BBQ / Grill', 'Appetizers', 'Drinks'];

  const filteredItems = menuItems.filter((dish) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      !q ||
      dish.name.toLowerCase().includes(q) ||
      dish.description.toLowerCase().includes(q) ||
      translateDishName(dish.name).toLowerCase().includes(q) ||
      translateDishDescription(dish.description).toLowerCase().includes(q);
    const matchesCategory =
      selectedCategory === 'All' || dish.category.toLowerCase().includes(selectedCategory.toLowerCase());
    return matchesSearch && matchesCategory;
  });

  const outOfStockItems = filteredItems.filter((dish) => dish.is86);
  const inStockItems = filteredItems.filter((dish) => !dish.is86);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card modal-dark"
        style={{
          maxWidth: '620px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #334155',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#0f172a'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: 'rgba(220, 38, 38, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ef4444'
              }}
            >
              <Ban size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#f8fafc', letterSpacing: '0.02em' }}>
                {t('kitchen.modal86Title')}
              </h3>
              <p style={{ fontSize: '11px', color: '#94a3b8' }}>
                {t('kitchen.modal86Sub')}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              color: '#94a3b8',
              padding: '6px',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
            title={t('auth.closeDialog')}
          >
            <X size={20} />
          </button>
        </div>

        {/* Controls: Search and Category Pills */}
        <div style={{ padding: '16px 20px 8px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Search Input */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search
              size={16}
              style={{ position: 'absolute', left: '12px', color: '#64748b', pointerEvents: 'none' }}
            />
            <input
              type="text"
              placeholder={t('kitchen.search86Placeholder')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 14px 10px 38px',
                borderRadius: '8px',
                backgroundColor: '#0f172a',
                border: '1px solid #475569',
                color: '#ffffff',
                fontSize: '13px'
              }}
              autoFocus
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                style={{
                  position: 'absolute',
                  right: '12px',
                  color: '#94a3b8',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                ✕
              </button>
            )}
          </div>

          {/* Category Filter Pills */}
          <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: isSelected ? 800 : 600,
                    backgroundColor: isSelected ? '#0284c7' : '#0f172a',
                    color: isSelected ? '#ffffff' : '#94a3b8',
                    border: isSelected ? '1px solid #38bdf8' : '1px solid #334155',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {cat === 'All' ? t('common.all') : translateCategory(cat)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dishes List */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '8px 20px 16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}
        >
          {/* Section 1: Currently 86'd Items */}
          {outOfStockItems.length > 0 && (
            <div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  color: '#ef4444',
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  marginBottom: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <AlertTriangle size={13} />
                <span>{t('kitchen.currently86dTitle', { count: outOfStockItems.length })}</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {outOfStockItems.map((dish) => (
                  <div
                    key={dish.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '12px 14px',
                      backgroundColor: 'rgba(239, 68, 68, 0.1)',
                      borderRadius: '8px',
                      border: '1px solid #ef4444',
                      gap: '12px'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <DishImage image={dish.image} name={translateDishName(dish.name)} />
                        <span style={{ fontSize: '14px', fontWeight: 800, color: '#f8fafc' }}>
                          {translateDishName(dish.name)}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: '#fca5a5', marginTop: '3px' }}>
                        {dish.disabledReason ? translateBackendText(dish.disabledReason) : t('kitchen.default86Reason')}
                      </div>
                      <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
                        {dish.station ? `${translateStation(dish.station)} • ` : ''}{formatCurrency(dish.price)}
                      </div>
                    </div>

                    <button
                      onClick={() => onToggle86(dish.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        backgroundColor: '#16a34a',
                        color: '#ffffff',
                        minHeight: '44px',
                        padding: '8px 14px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        boxShadow: '0 2px 4px rgba(22, 163, 74, 0.3)'
                      }}
                      title={t('kitchen.un86RestoreTitle')}
                    >
                      <CheckCircle2 size={16} />
                      <span>{t('kitchen.un86RestoreBtn')}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 2: In-Stock Available Dishes */}
          <div>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 800,
                color: '#94a3b8',
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                marginBottom: '8px'
              }}
            >
              {t('kitchen.availableDishesTitle', { count: inStockItems.length })}
            </div>

            {inStockItems.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
                {t('kitchen.noDishesMatching')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {inStockItems.map((dish) => (
                  <div
                    key={dish.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '12px 14px',
                      backgroundColor: '#0f172a',
                      borderRadius: '8px',
                      border: '1px solid #334155',
                      gap: '12px'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <DishImage image={dish.image} name={translateDishName(dish.name)} />
                        <span style={{ fontSize: '14px', fontWeight: 800, color: '#f8fafc' }}>
                          {translateDishName(dish.name)}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '3px' }}>
                        {dish.station ? `${translateStation(dish.station)} • ` : ''}{formatCurrency(dish.price)}
                      </div>
                    </div>

                    <button
                      onClick={() => onToggle86(dish.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        backgroundColor: '#dc2626',
                        color: '#ffffff',
                        minHeight: '44px',
                        padding: '8px 14px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        boxShadow: '0 2px 4px rgba(220, 38, 38, 0.3)'
                      }}
                      title={t('kitchen.disable86NowTitle')}
                    >
                      <Ban size={15} />
                      <span>{t('kitchen.disable86NowBtn')}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid #334155',
            backgroundColor: '#0f172a',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div style={{ fontSize: '11px', color: '#64748b' }}>
            {t('kitchen.tip86Footer')}
          </div>
          <button
            onClick={onClose}
            style={{
              backgroundColor: '#334155',
              color: '#ffffff',
              minHeight: '40px',
              padding: '8px 18px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            {t('kitchen.closeWindowBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};
