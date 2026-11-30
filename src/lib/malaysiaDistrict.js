// Government administrative polygons. These identify a district, not a prayer zone.
const BOUNDARIES = "https://mygos.mygeoportal.gov.my/gisserver/rest/services/MyGeoname/MyGeoName_BaseMap/MapServer";

export async function lookupMalaysiaDistrict({ latitude, longitude, state, stateCode }) {
  const east = ["MY-12", "MY-13"].includes(stateCode) || /^(sabah|sarawak)$/i.test(state);
  const params = new URLSearchParams({
    f: "json", where: "1=1", geometry: `${longitude},${latitude}`,
    geometryType: "esriGeometryPoint", inSR: "4326", spatialRel: "esriSpatialRelIntersects",
    outFields: east ? "NAM,NEGERI" : "NAM,KOD_NEGERI", returnGeometry: "false",
  });
  try {
    const response = await fetch(`${BOUNDARIES}/${east ? 10 : 7}/query?${params}`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;
    const { features } = await response.json();
    if (!Array.isArray(features) || !features.length) return null;
    const expectedState = stateCode === "MY-12" ? "sabah" : stateCode === "MY-13" ? "sarawak" : state.toLowerCase();
    const matches = new Set();
    for (const { attributes } of features) {
      const name = attributes?.NAM?.trim();
      const westCode = attributes?.KOD_NEGERI?.trim();
      const stateMismatch = east ? attributes?.NEGERI?.toLowerCase() !== expectedState
        : /^MY-\d{2}$/.test(stateCode) && /^\d{2}$/.test(westCode) && stateCode !== `MY-${westCode}`;
      if (!name || stateMismatch) return { ambiguous: true };
      matches.add(name.toLowerCase());
    }
    return matches.size === 1 ? { district: [...matches][0] } : { ambiguous: true };
  } catch {
    return null;
  }
}
