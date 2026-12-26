import { S, setKv } from './store.js';
import { iso } from './logic.js';
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('El servicio del clima no responde'); return r.json(); };
export async function searchCity(q) {
  const j = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=es`);
  return (j.results || []).map((r) => ({ name: r.name, detail: [r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
}
export const locate = () => new Promise((ok, no) => navigator.geolocation.getCurrentPosition(
  // Dos decimales (~1 km) bastan para el clima y no revelan la dirección exacta.
  (p) => ok({ name: 'Mi ubicación', lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) }),
  () => no(new Error('No hay permiso de ubicación. Busca tu ciudad')), { timeout: 10000, maximumAge: 6e5 }));
const text = (c) => (c === 0 ? 'Despejado' : c < 3 ? 'Algo nublado' : c === 3 ? 'Nublado' : c < 50 ? 'Niebla' : c < 58 ? 'Llovizna' : c < 70 ? 'Lluvia' : c < 80 ? 'Nieve' : c < 83 ? 'Chubascos' : c < 90 ? 'Nieve' : 'Tormenta');
export async function forecast(place, days = 16) {
  const j = await get(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&daily=weather_code,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max&timezone=auto&forecast_days=${days}`);
  const d = j.daily;
  return d.time.map((date, i) => {
    const max = Math.round(d.apparent_temperature_max[i]), min = Math.round(d.apparent_temperature_min[i]);
    return { date, max, min, temp: Math.round(max * 0.65 + min * 0.35), rain: (d.precipitation_probability_max[i] || 0) >= 50, prob: d.precipitation_probability_max[i] || 0, text: text(d.weather_code[i]) };
  });
}
export const dayWeather = (date) => S.kv.forecast?.days.find((d) => d.date === date);
export async function refresh(force) {
  const p = S.kv.place, f = S.kv.forecast; if (!p) return;
  if (!force && f && f.day === iso() && Date.now() - f.ts < 36e5 * 2) return;
  await setKv('forecast', { ts: Date.now(), day: iso(), days: await forecast(p) });
}
