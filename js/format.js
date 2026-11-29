export const monthName = m => Number(m.slice(0, 4)) + '年' + Number(m.slice(5, 7)) + '月';
export const priceLabel = { low: '最低価格', budget: '予算額', high: '最高価格' };
export const expLabels = {
    monthly: '月額固定費', annual: '年額固定費', variable: '変動費', once: '単発支出'
};
