import { useCountUp } from '../hooks/useCountUp.js';

// رقم يعدّ تصاعدياً عند تغيّره (انظر useCountUp)
export default function Num({ value, active = true, from }) {
  return <>{useCountUp(value, { active, from })}</>;
}
