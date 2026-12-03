import AnalogClock from '../AnalogClock';

export default function ClockPhysicsEngine({step}) {
  const data = step.render_data || {};
  const match = [step.title,step.explanation,JSON.stringify(data)].join(' ').match(/\b(\d{1,2}):([0-5]\d)\b/);
  const hour = Number(match?.[1] ?? data.hours);
  const minute = Number(match?.[2] ?? data.minutes);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour<0 || hour>23 || minute<0 || minute>59) {
    return <p>{step.explanation}</p>;
  }
  const difference = Math.abs((hour%12)*30 + minute/2 - minute*6);
  return <div className="worked-scene"><AnalogClock hour={hour%12||12} minute={minute}/>
    <output>Smaller angle <strong>{Math.min(difference,360-difference)}°</strong></output></div>;
}
