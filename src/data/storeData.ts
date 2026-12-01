import { LegacyStoreProduct } from '../types';
import i18n from '../i18n';

const STORE_PRODUCT_BASE: Array<Omit<LegacyStoreProduct, 'name' | 'category' | 'description' | 'badge'>> = [
  { id: 'prod-01', brand: 'Logitech', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-01.jpg', isHadaraSelection: true, isActive: true, createdAt: '2026-08-02' },
  { id: 'prod-02', brand: 'Logitech', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-02.jpg', isHadaraSelection: true, isActive: true, createdAt: '2026-08-02' },
  { id: 'prod-03', brand: 'Sony', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-03.jpg', isActive: true, createdAt: '2026-08-02' },
  { id: 'prod-04', brand: 'SanDisk', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-04.jpg', isHadaraSelection: true, isActive: true, createdAt: '2026-08-02' },
  { id: 'prod-05', brand: 'UGREEN', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-05.jpg', isActive: true, createdAt: '2026-08-02' },
  { id: 'prod-06', brand: 'Anker', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-06.jpg', isActive: true, createdAt: '2026-08-02' },
  { id: 'prod-07', brand: 'Kingston', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-07.jpg', isHadaraSelection: true, isActive: true, createdAt: '2026-08-02' },
  { id: 'prod-08', brand: 'Hadara Studio', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-08.jpg', isHadaraSelection: true, isActive: true, createdAt: '2026-08-02' },
  { id: 'prod-09', brand: 'Baseus', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-09.jpg', isActive: true, createdAt: '2026-08-02' },
  { id: 'prod-10', brand: 'UGREEN', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-10.jpg', isHadaraSelection: true, isActive: true, createdAt: '2026-08-02' },
  { id: 'prod-11', brand: 'Anker', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-11.jpg', isHadaraSelection: true, isActive: true, createdAt: '2026-08-02' },
  { id: 'prod-12', brand: 'UGREEN', priceFCFA: 0, stockStatus: 'on_order', imageUrl: '/images/store/prod-12.jpg', isActive: true, createdAt: '2026-08-02' },
];

export function getDefaultStoreProducts(): LegacyStoreProduct[] {
  return STORE_PRODUCT_BASE.map((base) => ({
    ...base,
    name: i18n.t(`brief:data.store.${base.id}.name`),
    category: i18n.t(`brief:data.store.${base.id}.category`),
    description: i18n.t(`brief:data.store.${base.id}.description`),
    badge: i18n.t(`brief:data.store.${base.id}.badge`),
  }));
}

export const DEFAULT_STORE_PRODUCTS: LegacyStoreProduct[] = getDefaultStoreProducts();
