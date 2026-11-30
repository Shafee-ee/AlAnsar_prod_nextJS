// e-Solat's current zone list: https://www.e-solat.gov.my/index.php?pageId=50&siteId=24
// District rules list only unambiguous districts. Sub-district and special zones
// have separate, exact locality matches. An omitted district is intentional.
const STATE_ZONES = {
  "kuala lumpur": "WLY01",
  putrajaya: "WLY01",
  labuan: "WLY02",
  melaka: "MLK01",
  perlis: "PLS01",
  "pulau pinang": "PNG01",
};

const STATES_BY_CODE = {
  "MY-01": "johor", "MY-02": "kedah", "MY-03": "kelantan",
  "MY-04": "melaka", "MY-05": "negeri sembilan", "MY-06": "pahang",
  "MY-07": "pulau pinang", "MY-08": "perak", "MY-09": "perlis",
  "MY-10": "selangor", "MY-11": "terengganu", "MY-12": "sabah",
  "MY-13": "sarawak", "MY-14": "kuala lumpur", "MY-15": "labuan", "MY-16": "putrajaya",
};

const DISTRICT_ZONES = {
  johor: {
    JHR02: "johor bahru|johor baharu|kota tinggi|kulai",
    JHR03: "kluang|pontian",
    JHR04: "batu pahat|muar|segamat|tangkak",
  },
  kedah: {
    KDH01: "kota setar|kubang pasu|pokok sena",
    KDH02: "pendang",
    KDH03: "padang terap|sik",
    KDH04: "baling",
    KDH05: "bandar baharu|kulim",
    KDH06: "langkawi",
  },
  kelantan: {
    KTN01: "bachok|kota bharu|machang|pasir mas|pasir puteh|tanah merah|tumpat|kuala krai",
    KTN02: "jeli",
  },
  "negeri sembilan": {
    NGS01: "tampin|jempol",
    NGS02: "jelebu|kuala pilah|rembau",
    NGS03: "port dickson|seremban",
  },
  pahang: {
    PHG02: "kuantan|pekan",
    PHG03: "jerantut|temerloh|maran|bera",
    PHG04: "lipis",
    PHG06: "cameron highlands",
  },
  perak: {
    PRK02: "kampar",
  },
  sabah: {
    SBH02: "beluran|telupid",
    SBH03: "lahad datu|kunak|semporna",
    SBH04: "kalabakan",
    SBH05: "kudat|kota marudu|pitas",
    SBH07: "kota kinabalu|tuaran|penampang|papar|putatan",
    SBH08: "keningau|tambunan|nabawan",
    SBH09: "beaufort|kuala penyu|sipitang|tenom",
  },
  sarawak: {
    SWK01: "limbang|lawas",
    SWK02: "miri|marudi",
    SWK03: "belaga|tatau|sebauh|bintulu",
    SWK04: "sibu|mukah|dalat|song|kanowit|kapit",
    SWK05: "sarikei|matu|julau|daro",
    SWK06: "lubok antu|sri aman|kabong|betong|pusa|saratok",
    SWK07: "serian|simunjan|samarahan",
    SWK08: "kuching|bau|lundu",
  },
  selangor: {
    SGR01: "gombak|petaling|sepang|hulu langat|ulu langat|hulu selangor|ulu selangor",
    SGR02: "kuala selangor|sabak bernam",
    SGR03: "klang|kuala langat",
  },
  terengganu: {
    TRG01: "kuala terengganu|marang|kuala nerus",
    TRG02: "besut|setiu",
    TRG03: "hulu terengganu|ulu terengganu",
    TRG04: "dungun|kemaman",
  },
};

const LOCALITY_ZONES = {
  johor: {
    JHR01: "pulau aur|pulau pemanggil",
    JHR02: "johor bahru|johor baharu|mersing",
    JHR04: "gemas johor",
  },
  kedah: {
    KDH06: "langkawi|langkawi islands|pulau langkawi",
    KDH07: "gunung jerai|puncak gunung jerai",
  },
  kelantan: {
    KTN01: "chiku|mukim chiku",
    KTN02: "galas|bertam|lojing",
  },
  pahang: {
    PHG01: "tioman island|pulau tioman",
    PHG02: "muadzam shah",
    PHG04: "bentong|raub",
    PHG05: "genting sempah|janda baik|bukit tinggi",
    PHG06: "genting highlands|bukit fraser|fraser s hill",
  },
  perak: {
    PRK01: "tapah|slim river|tanjung malim",
    PRK02: "kuala kangsar|sungai siput|ipoh|batu gajah",
    PRK03: "lenggong|pengkalan hulu|gerik|grik",
    PRK04: "temengor|belum",
    PRK05: "teluk intan|seri iskandar|beruas|parit|lumut|sitiawan|pulau pangkor",
    PRK06: "selama|taiping|bagan serai|parit buntar",
    PRK07: "bukit larut",
  },
  sabah: {
    SBH01: "bandar sandakan|bukit garam|semawang|temanggong|tambisan|sukau",
    SBH02: "pinangah|terusan|kuamut",
    SBH03: "silabukan|sahabat|tungku",
    SBH04: "bandar tawau|balong|merotai",
    SBH05: "pulau banggi",
    SBH06: "gunung kinabalu|mount kinabalu",
    SBH07: "kota kinabalu",
    SBH08: "pensiangan",
    SBH09: "long pasia|membakut|weston",
  },
  sarawak: {
    SWK08: "kuching|bau|lundu|sematan",
    SWK09: "kampung patarikan",
  },
  selangor: { SGR01: "shah alam" },
};

function normalize(value = "") {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function stateName(location) {
  const normalized = normalize(location.state);
  const name = normalized === "negeri sembilan" ? normalized : normalized
    .replace(/^(wilayah persekutuan|federal territory of|w p|wp|negeri) /, "")
    .replace(/ federal territory$/, "");
  const byName = { penang: "pulau pinang", malacca: "melaka" }[name] || name;
  const byCode = STATES_BY_CODE[location.stateCode?.toUpperCase()];
  return byCode && Object.values(STATES_BY_CODE).includes(byName) && byCode !== byName ? "" : byCode || byName;
}

function lookup(rules, name) {
  if (!name) return null;
  return Object.entries(rules || {}).find(([, names]) => names.split("|").includes(name))?.[0] || null;
}

export function jakimZone(location, date) {
  if (location.districtAmbiguous === true || location.districtAmbiguous === "true") return null;
  const state = stateName(location);
  // The state mufti replaces its three zones with nine districts on 1 Jan 2027.
  // Until e-Solat publishes the corresponding codes, don't use legacy tables.
  if (!state || (state === "selangor" && date >= "2027-01-01")) return null;
  if (Object.hasOwn(STATE_ZONES, state)) return STATE_ZONES[state];

  const district = normalize(location.district).replace(/^(daerah|jajahan|district) /, "").replace(/ district$/, "");
  const locality = normalize(location.locality);
  const districtZone = lookup(DISTRICT_ZONES[state], district);
  const localityZone = lookup(LOCALITY_ZONES[state], locality);
  if (localityZone && districtZone && localityZone !== districtZone) return null;
  // A named place may resolve a split district, but can't override a known
  // incompatible district or an explicitly ambiguous boundary lookup.
  return localityZone || districtZone;
}
