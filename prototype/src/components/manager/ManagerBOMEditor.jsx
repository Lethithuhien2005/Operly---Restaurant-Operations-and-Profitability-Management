import React from 'react';
import { useMockStore } from '../../store/mockStore';
import { useLanguage } from '../../context/LanguageContext';

export const ManagerBOMEditor = () => {
  const { recipeBOM, updateBOMQuantity, showToast } = useMockStore();
  const {
    t,
    formatCurrency,
    formatNumber,
    translateDishName,
    translateCategory,
    translateStation,
    translateInventoryItem,
    translateUnit,
    translateBackendText
  } = useLanguage();

  const totalBOMCost = recipeBOM.ingredients.reduce((acc, ing) => acc + ing.lineCost, 0);
  const grossMarginPct = (((recipeBOM.sellingPrice - totalBOMCost) / recipeBOM.sellingPrice) * 100).toFixed(1);

  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px', backgroundColor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
              {t('managerPortal.bomHeader', { dish: translateDishName(recipeBOM.dishName) })}
            </h3>
            <span style={{ backgroundColor: '#ccfbf1', color: '#0f766e', fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px' }}>
              SCR-MGR-02
            </span>
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            {t('managerPortal.bomSub')}
          </div>
        </div>

        <span style={{ fontSize: '11px', color: '#64748b', backgroundColor: '#f1f5f9', padding: '4px 10px', borderRadius: '6px' }}>
          {t('managerPortal.imageAssetLine', { image: translateBackendText(recipeBOM.imageName) })}
        </span>
      </div>

      {/* Header Properties */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '18px' }}>
        <div>
          <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>{t('managerPortal.menuListPriceVnd')}</label>
          <input
            type="text"
            readOnly
            value={formatCurrency(recipeBOM.sellingPrice)}
            style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, marginTop: '4px', color: '#0f766e' }}
          />
        </div>

        <div>
          <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>{t('managerPortal.menuCategoryLabel')}</label>
          <input
            type="text"
            readOnly
            value={translateCategory(recipeBOM.category)}
            style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 600, marginTop: '4px' }}
          />
        </div>

        <div>
          <label style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>{t('managerPortal.kitchenPrepStationLabel')}</label>
          <input
            type="text"
            readOnly
            value={translateStation(recipeBOM.station)}
            style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 600, marginTop: '4px' }}
          />
        </div>
      </div>

      {/* Ingredients Specification Table */}
      <div style={{ fontSize: '12px', fontWeight: 800, color: '#475569', marginBottom: '8px' }}>
        {t('managerPortal.ingredientSpecTitle')}
      </div>

      <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
          <thead style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #e2e8f0' }}>
            <tr>
              <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 700 }}>{t('managerPortal.colIngredientName')}</th>
              <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 700 }}>{t('managerPortal.colBomQuantity')}</th>
              <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 700 }}>{t('managerPortal.colUnit')}</th>
              <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 700 }}>{t('managerPortal.colYieldPct')}</th>
              <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 700 }}>{t('managerPortal.colUnitInventoryCost')}</th>
              <th style={{ padding: '10px 14px', color: '#475569', fontWeight: 700 }}>{t('managerPortal.colLineCost')}</th>
            </tr>
          </thead>
          <tbody>
            {recipeBOM.ingredients.map((ing) => (
              <tr key={ing.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '10px 14px', fontWeight: 700, color: '#0f172a' }}>{translateInventoryItem(ing.name)}</td>
                <td style={{ padding: '10px 14px' }}>
                  <input
                    type="number"
                    min="1"
                    value={ing.quantity}
                    onChange={(e) => updateBOMQuantity(ing.id, Math.max(1, parseFloat(e.target.value) || 1))}
                    style={{ width: '90px', padding: '5px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontWeight: 700, textAlign: 'center' }}
                  />
                </td>
                <td style={{ padding: '10px 14px', color: '#64748b' }}>{translateUnit(ing.unit)}</td>
                <td style={{ padding: '10px 14px', color: '#64748b' }}>{ing.yieldPct}%</td>
                <td style={{ padding: '10px 14px', color: '#64748b' }}>
                  {formatCurrency(ing.unitCost)}/{ing.unit === 'Grams' ? 'g' : translateUnit(ing.unit)}
                </td>
                <td style={{ padding: '10px 14px', fontWeight: 800, color: '#0f766e' }}>
                  {formatCurrency(ing.lineCost)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Financial Margin Simulator Summary */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '8px',
          padding: '14px 18px',
          marginTop: '16px'
        }}
      >
        <div>
          <span style={{ fontSize: '12px', color: '#64748b' }}>{t('managerPortal.theoreticalFoodCost')} </span>
          <span style={{ fontSize: '15px', fontWeight: 900, color: '#0f172a', marginLeft: '6px' }}>
            {formatCurrency(totalBOMCost)}
          </span>
          <span style={{ fontSize: '11px', color: '#64748b', marginLeft: '10px' }}>
            {t('managerPortal.pctOfMenuPrice', {
              pct: formatNumber(((totalBOMCost / recipeBOM.sellingPrice) * 100).toFixed(1)),
            })}
          </span>
        </div>

        <div>
          <span style={{ fontSize: '12px', color: '#64748b' }}>{t('managerPortal.targetGrossMargin')} </span>
          <span style={{ fontSize: '17px', fontWeight: 900, color: Number(grossMarginPct) >= 50 ? '#16a34a' : '#ea580c', marginLeft: '6px' }}>
            {formatNumber(grossMarginPct)}%
          </span>
          <span style={{ fontSize: '11px', color: '#16a34a', marginLeft: '8px', fontWeight: 600 }}>
            {Number(grossMarginPct) >= 50
              ? `✓ ${t('managerPortal.exceedsBenchmark')}`
              : `⚠️ ${t('managerPortal.belowTargetMargin')}`}
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: '10px', marginTop: '18px', justifyContent: 'flex-end' }}>
        <button
          onClick={() => showToast('managerPortal.revertedBomToast')}
          style={{
            padding: '8px 18px',
            borderRadius: '6px',
            backgroundColor: '#f1f5f9',
            border: '1px solid #cbd5e1',
            fontSize: '12px',
            fontWeight: 600,
            color: '#475569',
            cursor: 'pointer'
          }}
        >
          {t('common.cancel')}
        </button>

        <button
          onClick={() => showToast('managerPortal.savedBomToast')}
          style={{
            padding: '8px 20px',
            borderRadius: '6px',
            backgroundColor: '#0f766e',
            border: 'none',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer',
            boxShadow: '0 2px 4px rgba(15, 118, 110, 0.25)'
          }}
        >
          {t('managerPortal.saveBomBtn')}
        </button>
      </div>
    </div>
  );
};
