import { useQuery } from '@tanstack/react-query';
import type { IconName } from '@/ui';

export interface WeatherHour {
  time: string;
  temp: number;
  icon: IconName;
}

export interface Weather {
  temp: number;
  high: number;
  low: number;
  label: string;
  icon: IconName;
  hours: WeatherHour[];
  /** Forecasts only reach ~16 days; beyond that we show what's typical */
  estimated: boolean;
}

/** WMO weather codes → label + icon (day/night aware). */
function describe(code: number, day: boolean): { label: string; icon: IconName } {
  if (code === 0) return { label: 'Clear', icon: day ? 'sun' : 'moon' };
  if (code <= 2) return { label: 'Mostly clear', icon: day ? 'cloudSun' : 'cloudMoon' };
  if (code === 3) return { label: 'Cloudy', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Fog', icon: 'cloud' };
  if (code >= 51 && code <= 57) return { label: 'Drizzle', icon: 'cloudRain' };
  if (code >= 61 && code <= 67) return { label: 'Rain', icon: 'cloudRain' };
  if (code >= 80 && code <= 82) return { label: 'Showers', icon: 'cloudRain' };
  if (code >= 95) return { label: 'Thunderstorms', icon: 'cloudRain' };
  return { label: 'Cloudy', icon: 'cloud' };
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hourLabel = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric' }).replace(' ', '').toUpperCase();

function typical(start: Date): Weather {
  // Coastal Indian city averages; good enough to plan what to wear
  const hours = Array.from({ length: 6 }, (_, i) => {
    const t = new Date(start.getTime() + i * 3600_000);
    const night = t.getHours() >= 19 || t.getHours() < 6;
    return { time: hourLabel(t), temp: 29 - i, icon: (night ? 'moon' : 'sun') as IconName };
  });
  return { temp: 29, high: 32, low: 25, label: 'Usually clear', icon: hours[0].icon, hours, estimated: true };
}

async function fetchWeather(lat: number, lng: number, startsAt: string): Promise<Weather> {
  const start = new Date(startsAt);
  const end = new Date(start.getTime() + 24 * 3600_000);
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}` +
    `&hourly=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,weather_code` +
    `&timezone=auto&start_date=${ymd(start)}&end_date=${ymd(end)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return typical(start);
    const j = await res.json();
    const times: string[] = j.hourly.time;
    const startKey = `${ymd(start)}T${String(start.getHours()).padStart(2, '0')}:00`;
    const i0 = Math.max(0, times.indexOf(startKey));
    const hours: WeatherHour[] = times.slice(i0, i0 + 6).map((t, k) => {
      const i = i0 + k;
      return {
        time: hourLabel(new Date(t)),
        temp: Math.round(j.hourly.temperature_2m[i]),
        icon: describe(j.hourly.weather_code[i], j.hourly.is_day[i] === 1).icon,
      };
    });
    const now = describe(j.hourly.weather_code[i0], j.hourly.is_day[i0] === 1);
    return {
      temp: Math.round(j.hourly.temperature_2m[i0]),
      high: Math.round(j.daily.temperature_2m_max[0]),
      low: Math.round(j.daily.temperature_2m_min[0]),
      label: now.label,
      icon: now.icon,
      hours,
      estimated: false,
    };
  } catch {
    return typical(start);
  }
}

/** Weather at the party's place, from its start time (Open-Meteo, free, no key). */
export function useWeather(lat: number | undefined, lng: number | undefined, startsAt: string | undefined) {
  return useQuery({
    queryKey: ['weather', lat, lng, startsAt],
    enabled: lat !== undefined && lng !== undefined && !!startsAt,
    staleTime: 30 * 60_000,
    queryFn: () => fetchWeather(lat as number, lng as number, startsAt as string),
  });
}
