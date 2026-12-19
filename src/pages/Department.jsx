import Hero, { HeroText } from '../components/Hero.jsx';
import OptionList from '../components/OptionList.jsx';

export default function Department({ faculty, onPick, onBack, active }) {
  return (
    <main className="screen">
      <Hero title={faculty.name} onBack={onBack} active={active} sig={faculty.id}>
        <HeroText badge="الكلية" title={faculty.name} sub="اختر القسم" />
      </Hero>
      <OptionList items={faculty.departments} onPick={onPick} />
    </main>
  );
}
