// Zyra Weather Intelligence Service
const API_KEY = 'd72ba7493d1b219578a5b1a035b67f47';

export const fetchWeather = async (lat, lon) => {
  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`;
    
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error("Weather service temporarily unavailable");
    }

    const data = await response.json();
    console.log("[Zyra-Weather] Full API Response:", data);

    const weather = data.weather[0].main;
    console.log("[Zyra-Weather] Detected:", weather, "| Temp:", data.main.temp, "°C | City:", data.name);

    return {
      status: weather,
      temp: Math.round(data.main.temp),
      city: data.name,
      isRain: weather === "Rain" || weather === "Thunderstorm" || weather === "Drizzle"
    };
  } catch (error) {
    console.error("[Zyra-Weather] Error:", error.message);
    throw new Error("Weather service temporarily unavailable");
  }
};

export const fetchRiskData = async (lat, lon) => {
  try {
    const weatherUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`;
    const aqiUrl = `http://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`;
    
    const [weatherRes, aqiRes] = await Promise.all([
      fetch(weatherUrl),
      fetch(aqiUrl)
    ]);

    const weatherData = await weatherRes.json();
    const aqiData = await aqiRes.json();

    const weather = weatherData.weather[0].main;
    const rainfall = weatherData.rain ? (weatherData.rain['1h'] || 0) : 0;
    
    // OpenWeather AQI mapping (1 = Good, 2 = Fair, 3 = Moderate, 4 = Poor, 5 = Very Poor)
    // We'll map it to US EPA AQI standard rough values for the dashboard UI
    const indexMap = { 1: 40, 2: 80, 3: 130, 4: 180, 5: 250 };
    const rawAqiIndex = aqiData.list[0].main.aqi;
    const mappedAqiValue = indexMap[rawAqiIndex] || 50;

    return {
      status: weather,
      temp: Math.round(weatherData.main.temp),
      feelsLike: Math.round(weatherData.main.feels_like),
      humidity: weatherData.main.humidity,
      rainfall: rainfall,
      aqiValue: mappedAqiValue,
      city: weatherData.name
    };
  } catch (error) {
    console.error("[Zyra-Risk-API] Error:", error.message);
    return null;
  }
};
