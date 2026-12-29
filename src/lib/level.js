// المستوى: كل مستوى يطلب أكثر من سابقه بـ500 نقطة (1000 ثم 1500 ثم 2000 …)
export const levelNeed = (lv) => 1000 + (lv - 1) * 500;
export function levelOf(xp) {
  let lv = 1;
  let into = Math.max(0, Math.floor(xp || 0));
  while (into >= levelNeed(lv)) {
    into -= levelNeed(lv);
    lv++;
  }
  return { lv, into, need: levelNeed(lv) };
}
