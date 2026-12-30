import Hero, { HeroText } from './Hero.jsx';
import MyLessons from '../teacher/MyLessons.jsx';

// صفحة «الدروس» في لوحة المعلم: دروسه الخاصة وما يراه طلابه (إدارة الأصل في لوحة التحكم)
export default function TeacherView() {
  return (
    <div id="tcv" className="vw">
      <Hero title="الدروس" sig="teach">
        <HeroText badge="للمعلمين" title="الدروس" sub="ما يراه طلابك" />
      </Hero>
      <MyLessons />
    </div>
  );
}
