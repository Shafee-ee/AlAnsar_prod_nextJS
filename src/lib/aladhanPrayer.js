export async function requestAladhanTimings({ location, date, method = "auto", school = "0", signal }) {
  const [year, month, day] = date.split("-");
  const params = new URLSearchParams({ latitude: location.latitude, longitude: location.longitude, school });
  if (method !== "auto") params.set("method", method);
  const response = await fetch(`https://api.aladhan.com/v1/timings/${day}-${month}-${year}?${params}`, { signal });
  if (!response.ok) throw new Error(`Prayer times service returned ${response.status}.`);
  const result = await response.json();
  if (result.code !== 200 || !result.data?.timings) throw new Error("Prayer times were unavailable for this location.");
  return result.data;
}
