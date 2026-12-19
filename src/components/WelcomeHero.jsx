import logo from '../assets/logo.png';
import Hero from './Hero.jsx';

export default function WelcomeHero({ active }) {
  return (
    <Hero title="علاماتي لايت" bar={1} showLogo active={active} sig="welcome">
      <div className="hh hh-home">
        <div className="logo"><img src={logo} alt="" draggable="false" /></div>
        <div>
          <span className="lead">أهلاً بكم في تطبيق</span>
          <h1 data-bar="1">علاماتي لايت</h1>
          <p>اطّلع على علاماتك الجامعية</p>
        </div>
      </div>
    </Hero>
  );
}
