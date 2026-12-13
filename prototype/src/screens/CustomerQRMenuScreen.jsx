import React, { useState, useMemo, useEffect } from 'react';
import { Search, SlidersHorizontal, ArrowUpDown, Filter, Plus, Flame } from 'lucide-react';
import { menuApi } from '../api/client';
import { useMockStore } from '../store/mockStore';
import { useLanguage } from '../context/LanguageContext';
import { CustomerNavHeader } from '../components/customer/CustomerNavHeader';
import { CustomerDishCard } from '../components/customer/CustomerDishCard';
import { CustomerDishModal } from '../components/customer/CustomerDishModal';
import { CustomerAIRecommendations } from '../components/customer/CustomerAIRecommendations';
import { CustomerSharedCart } from '../components/customer/CustomerSharedCart';
import { CustomerEmptyState } from '../components/customer/CustomerEmptyState';

export const CustomerQRMenuScreen = () => {
  const {
    menuItems,
    categories: storeCategories,
    tables,
    activeTable,
    selectedCustomerTableDbId,
    setSelectedCustomerTableDbId,
    cartItems,
    addToCart,
    submitCustomerOrder,
    setCustomerScreen
  } = useMockStore();

  const availableCustomerTables = useMemo(() => {
    const list = tables.filter((tbl) => tbl.dbId && tbl.status === 'Available');
    if (activeTable?.dbId && !list.some((tbl) => tbl.dbId === activeTable.dbId)) {
      return [activeTable, ...list];
    }
    return list;
  }, [tables, activeTable]);
  const {
    t,
    formatCurrency,
    translateCategory,
    translateDishName,
    translateDishDescription,
  } = useLanguage();

  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('featured'); // 'featured' | 'price-asc' | 'price-desc' | 'name'
  const [hide86, setHide86] = useState(false);

  // Customization modal state
  const [customizingDish, setCustomizingDish] = useState(null);

  const categories = useMemo(() => {
    if (storeCategories && storeCategories.length > 0) {
      return [
        { key: 'ALL', name: '' },
        ...storeCategories.map((category) => ({ key: category.id || category.name, name: category.name })),
      ];
    }
    const unique = new Map();
    menuItems.forEach((item) => {
      const name = item.category;
      if (!name) return;
      const key = item.categoryId || name;
      if (!unique.has(key)) unique.set(key, { key, name });
    });
    return [{ key: 'ALL', name: '' }, ...unique.values()];
  }, [storeCategories, menuItems]);

  useEffect(() => {
    if (selectedCategory !== 'ALL' && !categories.some((category) => category.key === selectedCategory)) {
      setSelectedCategory('ALL');
    }
  }, [categories, selectedCategory]);

  // Filtered & sorted dishes
  const filteredDishes = useMemo(() => {
    return menuItems
      .filter((dish) => {
        // Category filter
        if (
          selectedCategory !== 'ALL' &&
          dish.category !== selectedCategory &&
          dish.categoryId !== selectedCategory
        ) {
          return false;
        }

        // Search query (matches both canonical & translated names/descriptions)
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchName = (dish.name || '').toLowerCase().includes(q);
          const matchDesc = (dish.description || '').toLowerCase().includes(q);
          const matchViName = translateDishName(dish.name).toLowerCase().includes(q);
          const matchViDesc = translateDishDescription(dish.description).toLowerCase().includes(q);
          if (!matchName && !matchDesc && !matchViName && !matchViDesc) return false;
        }

        // Hide 86 out-of-stock items if toggled
        if (hide86 && (dish.is86 || dish.isAvailable === false)) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortOrder === 'price-asc') return a.price - b.price;
        if (sortOrder === 'price-desc') return b.price - a.price;
        if (sortOrder === 'name') {
          return translateDishName(a.name).localeCompare(translateDishName(b.name));
        }
        return 0; // 'featured' retains natural menu ordering
      });
  }, [menuItems, selectedCategory, searchQuery, sortOrder, hide86, translateDishName, translateDishDescription]);

  const [dbBestSellers, setDbBestSellers] = useState([]);

  useEffect(() => {
    let active = true;
    menuApi.getBestSellers(6)
      .then((response) => {
        const list = Array.isArray(response) ? response : response?.items || response?.data || [];
        if (active) setDbBestSellers(list);
      })
      .catch(() => {
        if (active) setDbBestSellers([]);
      });
    return () => { active = false; };
  }, [menuItems.length]);

  const bestSellerDishes = useMemo(() => {
    const menuById = new Map(menuItems.map((item) => [item.id, item]));
    return dbBestSellers
      .map((dish) => {
        const liveItem = menuById.get(dish.id);
        const isStillAvailable = liveItem ? (!liveItem.is86 && liveItem.isAvailable !== false) : dish.isAvailable !== false;
        if (!isStillAvailable || Number(dish.totalSold || 0) <= 0) return null;
        return {
          ...(liveItem || {}),
          ...dish,
          price: Number(liveItem?.price ?? dish.price ?? 0),
          totalSold: Number(dish.totalSold || 0),
        };
      })
      .filter(Boolean)
      .slice(0, 6);
  }, [dbBestSellers, menuItems]);

  const handleQuickAdd = (dish) => {
    addToCart(dish, dish.modifiers?.[0]?.name || 'Default', 'Guest-A (You)', 1, '');
  };

  const handleCustomAddToCart = (dish, modifier, diner, quantity, notes) => {
    addToCart(dish, modifier, diner, quantity, notes);
  };

  return (
    <div className="device-mobile" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Persistent Customer Navigation Header (SCR-CUST-03) */}
      <CustomerNavHeader
        activeTab="menu"
        onSelectTab={(tab) => setCustomerScreen(tab)}
        cartItemCount={cartItems.reduce((acc, i) => acc + i.quantity, 0)}
        onOpenCart={() => {
          const cartEl = document.getElementById('shared-cart-section');
          if (cartEl) cartEl.scrollIntoView({ behavior: 'smooth' });
        }}
      />

      {/* Search & Filter Toolbar */}
      <div
        style={{
          padding: '12px 14px 8px 14px',
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}
      >
        {/* Search Input */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search
            size={16}
            style={{ position: 'absolute', left: '12px', color: '#64748b', pointerEvents: 'none' }}
          />
          <input
            type="text"
            placeholder={t('customer.searchMenuPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px 9px 36px',
              borderRadius: '10px',
              backgroundColor: '#f8fafc',
              border: '1px solid #cbd5e1',
              color: '#0f172a',
              fontSize: '13px'
            }}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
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

        {/* Sort & Availability Filter Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <ArrowUpDown size={12} color="#64748b" />
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              style={{
                border: 'none',
                backgroundColor: 'transparent',
                color: '#475569',
                fontSize: '11px',
                fontWeight: 600,
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="featured">{t('customer.sortFeatured')}</option>
              <option value="price-asc">{t('customer.sortPriceAsc')}</option>
              <option value="price-desc">{t('customer.sortPriceDesc')}</option>
              <option value="name">{t('customer.sortName')}</option>
            </select>
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              color: '#64748b',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <input
              type="checkbox"
              checked={hide86}
              onChange={(e) => setHide86(e.target.checked)}
              style={{ cursor: 'pointer' }}
            />
            <span>{t('customer.hideUnavailable')}</span>
          </label>
        </div>
      </div>

      {/* Customer Available Table Selector Bar */}
      <div
        id="customer-table-selector"
        style={{
          padding: '10px 14px',
          backgroundColor: activeTable?.dbId ? '#f0fdf4' : '#fffbeb',
          borderBottom: `1px solid ${activeTable?.dbId ? '#bbf7d0' : '#fde68a'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
          <span style={{ fontSize: '12px', fontWeight: 800, color: activeTable?.dbId ? '#166534' : '#92400e' }}>
            🪑 {t('customer.selectAvailableTableTitle')}
          </span>
          {!activeTable?.dbId && (
            <span style={{ fontSize: '11px', color: '#b45309', fontWeight: 600 }}>
              {t('customer.selectAvailableTableHint')}
            </span>
          )}
        </div>
        <select
          aria-label={t('customer.selectAvailableTableTitle')}
          value={activeTable?.dbId || selectedCustomerTableDbId || ''}
          onChange={(e) => setSelectedCustomerTableDbId(e.target.value)}
          style={{
            minWidth: '240px',
            flex: '1 1 240px',
            maxWidth: '360px',
            padding: '8px 10px',
            borderRadius: '8px',
            border: `1.5px solid ${activeTable?.dbId ? '#16a34a' : '#f59e0b'}`,
            backgroundColor: '#ffffff',
            color: '#0f172a',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <option value="">
            {availableCustomerTables.length > 0
              ? `-- ${t('customer.selectTablePlaceholder')} --`
              : t('customer.noOpenTablesNow')}
          </option>
          {availableCustomerTables.map((tbl) => (
            <option key={tbl.dbId} value={tbl.dbId}>
              {t('customer.selectAvailableTableOption', {
                name: tbl.name,
                floor: tbl.floor || 1,
                seats: tbl.capacity || tbl.seats || 4,
              })}
            </option>
          ))}
        </select>
      </div>

      {/* Category Filter Pills (Scrollable) */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          padding: '10px 14px',
          backgroundColor: '#f8fafc',
          borderBottom: '1px solid #e2e8f0',
          overflowX: 'auto'
        }}
      >
        {categories.map((category) => {
          const isSelected = selectedCategory === category.key;
          return (
            <button
              key={category.key}
              onClick={() => setSelectedCategory(category.key)}
              style={{
                padding: '6px 14px',
                borderRadius: '9999px',
                fontSize: '12px',
                fontWeight: isSelected ? 800 : 600,
                backgroundColor: isSelected ? '#0f766e' : '#ffffff',
                color: isSelected ? '#ffffff' : '#475569',
                border: `1px solid ${isSelected ? '#0f766e' : '#cbd5e1'}`,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {category.key === 'ALL' ? t('common.all') : translateCategory(category.name)}
            </button>
          );
        })}
      </div>

      {/* Main Menu Scrollable Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* Apriori AI Recommender Carousel (FR-004) */}
        <CustomerAIRecommendations onQuickAddDish={handleQuickAdd} />

        {/* Best Sellers Recommendations Section */}
        {bestSellerDishes.length > 0 && (
          <section style={{ background: '#fff7ed', border: '1.5px solid #fed7aa', borderRadius: 12, padding: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 800, color: '#9a3412', textTransform: 'uppercase', marginBottom: 8 }}>
              <Flame size={14} color="#ea580c" />
              <span>{t('customer.bestSellersBanner')}</span>
            </div>
            <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
              {bestSellerDishes.map((dish) => (
                <article
                  key={`bestseller-${dish.id}`}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #ffedd5',
                    borderRadius: 10,
                    padding: 10,
                    minWidth: 195,
                    maxWidth: 225,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexShrink: 0,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#1e293b' }}>
                        {translateDishName(dish.name)}
                      </div>
                      <span
                        style={{
                          background: '#ffedd5',
                          color: '#c2410c',
                          fontSize: 9,
                          fontWeight: 800,
                          padding: '2px 6px',
                          borderRadius: 9999,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {t('customer.bestSellerBadge')}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginTop: 4 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#ea580c' }}>
                        {formatCurrency(Number(dish.price))}
                      </span>
                      {dish.totalSold > 0 && (
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#64748b' }}>
                          {t('customer.soldCountTag', { count: dish.totalSold })}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickAdd(dish)}
                    title={t('customer.quickAddTitle')}
                    style={{
                      background: '#ea580c',
                      color: '#ffffff',
                      padding: '6px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      width: '100%',
                      border: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={12} strokeWidth={3} />
                    <span>{t('customer.quickAddBtn')}</span>
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Dishes List */}
        {filteredDishes.length > 0 ? (
          <div className="customer-menu-grid">
            {filteredDishes.map((dish) => (
              <CustomerDishCard
                key={dish.id}
                dish={dish}
                onQuickAdd={handleQuickAdd}
                onCustomize={(d) => setCustomizingDish(d)}
                hasPairing={Boolean(dish.isRecommendable)}
              />
            ))}
          </div>
        ) : (
          <CustomerEmptyState
            type="search"
            query={searchQuery}
            onReset={() => {
              setSearchQuery('');
              setSelectedCategory('All');
              setHide86(false);
            }}
          />
        )}

        {/* Shared Table Cart Section (SCR-CUST-03) */}
        <div id="shared-cart-section" style={{ marginTop: '8px' }}>
          <CustomerSharedCart onSubmitOrder={submitCustomerOrder} />
        </div>
      </div>

      {/* Customization Modal */}
      <CustomerDishModal
        isOpen={Boolean(customizingDish)}
        dish={customizingDish}
        onClose={() => setCustomizingDish(null)}
        onAddToCart={handleCustomAddToCart}
      />
    </div>
  );
};
