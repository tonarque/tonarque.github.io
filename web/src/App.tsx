import { AuthorizerRoute } from './components/AuthorizerRoute';
import { Hero } from './components/Hero';
import { ModernizationCase } from './components/ModernizationCase';
import { Areas, BuildInfo, Contact, Education, Nav, Skills, Trajectory, VoiceProject } from './components/Sections';
import { Simulator } from './components/Simulator';
import { useRevealOnScroll } from './lib/motion';

export default function App() {
  useRevealOnScroll();
  return (
    <>
      <span id="top" />
      <Nav />
      <main>
        <Hero />
        <ModernizationCase />
        <AuthorizerRoute />
        <Simulator />
        <Areas />
        <Trajectory />
        <VoiceProject />
        <Skills />
        <Education />
        <BuildInfo />
      </main>
      <Contact />
    </>
  );
}
