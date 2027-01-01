// Chọn sản phẩm trả phí để giới thiệu trên trang miễn phí. Sửa ở products.json:
// categories = ngành hiện bộ đó, promote = false là không giới thiệu ngoài trang /pro.
import products from '../data/products.json';
import site from '../data/site.json';

export const promoted = products.packs.filter((p) => p.promote);
export const packFor = (categorySlug) => promoted.find((p) => p.categories.includes(categorySlug));
export const minPack = Math.min(...products.packs.map((p) => p.price));
export const minPlan = Math.min(...products.plans.map((p) => p.price));
export const service = (id) => products.services.find((s) => s.id === id);
export const packStatus = (p) => (p.status === 'dang-ban' && site.orderingOpen ? 'Đang bán' : 'Sắp mở bán');
