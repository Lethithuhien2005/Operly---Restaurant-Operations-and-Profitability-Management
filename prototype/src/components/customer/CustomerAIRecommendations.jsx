import React, { useEffect, useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { menuApi } from '../../api/client';
import { useMockStore } from '../../store/mockStore';
import { useLanguage } from '../../context/LanguageContext';

export const CustomerAIRecommendations = ({ onQuickAddDish, activeDishIds = [] }) => {
  const { currentUser, showToast } = useMockStore();
  const { t, formatCurrency, translateDishName, translateBackendText } = useLanguage();
  const [recommendations, setRecommendations] = useState([]);

  useEffect(() => {
    let active = true;
    if (currentUser?.role !== 'CUSTOMER') {
      setRecommendations([]);
      return () => { active = false; };
    }

    menuApi.getRecommendations()
      .then((response) => {
        const items = Array.isArray(response) ? response : response?.items || response?.data || [];
        if (active) setRecommendations(items);
      })
      .catch((error) => {
        if (!active) return;
        setRecommendations([]);
        showToast({ key: 'customer.recommendationsLoadFailed', error });
      });

    return () => { active = false; };
  }, [currentUser?.id, currentUser?.role, showToast]);

  const visibleRecommendations = recommendations.filter((dish) => !activeDishIds.includes(dish.id)).slice(0, 4);
  if (visibleRecommendations.length === 0) return null;

  return (
    <section style={{ background: '#f0fdf4', border: '1.5px solid #86efac', borderRadius: 12, padding: 12, marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 800, color: '#166534', textTransform: 'uppercase', marginBottom: 8 }}>
        <Sparkles size={14} color="#16a34a" />{t('customer.aiPairedBanner')}
      </div>
      <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
        {visibleRecommendations.map((dish) => (
          (() => {
            const reason = dish.recommendationReason || dish.reason;
            const reasonText = !reason || reason === 'System notice unavailable'
              ? t('customer.aiPairedReasonFallback')
              : translateBackendText(reason);
            return (
          <article key={dish.id} style={{ background: '#fff', border: '1px solid #bbf7d0', borderRadius: 10, padding: 10, minWidth: 200, maxWidth: 220, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8, flexShrink: 0 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#14532d' }}>{translateDishName(dish.name)}</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#16a34a' }}>{formatCurrency(Number(dish.price))}</div>
              <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                <span style={{ background: '#dcfce7', color: '#15803d', fontSize: 9, fontWeight: 800, padding: '1px 5px', borderRadius: 4 }}>{t('customer.matchPct', { pct: dish.matchScore })}</span>
                <span style={{ fontSize: 10, color: '#475569' }}>{reasonText}</span>
              </div>
            </div>
            <button disabled={!dish.isAvailable} onClick={() => onQuickAddDish({
              id: dish.id,
              name: dish.name,
              price: Number(dish.price),
              imageUrl: dish.imageUrl,
              image: dish.imageUrl || 'ðŸ½ï¸',
              isAvailable: dish.isAvailable,
              is86: !dish.isAvailable,
              category: dish.category?.name || 'General',
              categoryId: dish.categoryId,
            })} style={{ background: dish.isAvailable ? '#16a34a' : '#94a3b8', color: '#fff', padding: '6px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, width: '100%' }}>
              <Plus size={12} strokeWidth={3} />{t('customer.quickAddBtn')}
            </button>
          </article>
            );
          })()
        ))}
      </div>
    </section>
  );
};
