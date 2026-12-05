// Country name -> flag emoji. Names come from two datasets, so some countries appear twice.
(function () {
  const ISO = {
    "Algeria": "DZ", "Albania": "AL", "Angola": "AO", "Argentina": "AR", "Armenia": "AM", "Australia": "AU",
    "Austria": "AT", "Barbados": "BB", "Belarus": "BY", "Belgium": "BE", "Benin": "BJ", "Bosnia and Herzegovina": "BA",
    "Bosnia-Herzegovina": "BA", "Brazil": "BR", "Bulgaria": "BG", "Burkina Faso": "BF", "Burundi": "BI",
    "Cameroon": "CM", "Canada": "CA", "Cape Verde": "CV", "Central African Republic": "CF", "Chad": "TD",
    "Chile": "CL", "Colombia": "CO", "Comoros": "KM", "Congo": "CG", "Costa Rica": "CR", "Côte d'Ivoire": "CI",
    "Cote d'Ivoire": "CI", "Croatia": "HR", "Curacao": "CW", "Cyprus": "CY", "Czech Republic": "CZ",
    "Denmark": "DK", "Dominican Republic": "DO", "DR Congo": "CD", "Ecuador": "EC", "Egypt": "EG",
    "Equatorial Guinea": "GQ", "Eritrea": "ER", "Estonia": "EE", "Finland": "FI", "France": "FR",
    "French Guiana": "GF", "Gabon": "GA", "Georgia": "GE", "Germany": "DE", "Ghana": "GH", "Gibraltar": "GI",
    "Greece": "GR", "Grenada": "GD", "Guadeloupe": "GP", "Guinea": "GN", "Guinea-Bissau": "GW", "Haiti": "HT",
    "Honduras": "HN", "Hongkong": "HK", "Hungary": "HU", "Iceland": "IS", "Indonesia": "ID", "Iran": "IR",
    "Ireland": "IE", "Israel": "IL", "Italy": "IT", "Jamaica": "JM", "Japan": "JP", "Kenya": "KE",
    "Korea (South)": "KR", "Korea, South": "KR", "Kosovo": "XK", "Latvia": "LV", "Lebanon": "LB",
    "Liechtenstein": "LI", "Lithuania": "LT", "Luxembourg": "LU", "Macedonia, Republic of": "MK",
    "Madagascar": "MG", "Mali": "ML", "Malta": "MT", "Martinique": "MQ", "Mexico": "MX", "Moldova": "MD",
    "Montenegro": "ME", "Montserrat": "MS", "Morocco": "MA", "Mozambique": "MZ", "Namibia": "NA",
    "Netherlands": "NL", "Neukaledonien": "NC", "New Zealand": "NZ", "Nigeria": "NG", "North Macedonia": "MK",
    "Norway": "NO", "Oman": "OM", "Paraguay": "PY", "Peru": "PE", "Philippines": "PH", "Poland": "PL",
    "Portugal": "PT", "Qatar": "QA", "Romania": "RO", "Russia": "RU", "Senegal": "SN", "Serbia": "RS",
    "Seychelles": "SC", "Sierra Leone": "SL", "Slovakia": "SK", "Slovenia": "SI", "South Africa": "ZA",
    "Spain": "ES", "Suriname": "SR", "Sweden": "SE", "Switzerland": "CH", "Syria": "SY", "Tahiti": "PF",
    "The Gambia": "GM", "Togo": "TG", "Trinidad and Tobago": "TT", "Tunisia": "TN", "Turkey": "TR",
    "Türkiye": "TR", "Ukraine": "UA", "United States": "US", "United States of America": "US",
    "Uruguay": "UY", "Uzbekistan": "UZ", "Venezuela": "VE", "Zimbabwe": "ZW",
  };
  const SPECIAL = {
    "England": "\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}",
    "Scotland": "\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}",
    "Wales": "\u{1F3F4}\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}",
    "Northern Ireland": "\u{1F1EC}\u{1F1E7}",
  };
  window.flagOf = function (country) {
    if (!country) return "🏳️";
    const c = String(country).replace(/ /g, " ");
    if (SPECIAL[c]) return SPECIAL[c];
    const code = ISO[c];
    if (!code) return "🏳️";
    return String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
  };
  window.countryName = function (country) {
    const c = String(country || "").replace(/ /g, " ");
    return { "Korea (South)": "South Korea", "Korea, South": "South Korea", "Macedonia, Republic of": "North Macedonia",
      "Türkiye": "Turkey", "United States of America": "United States", "Bosnia-Herzegovina": "Bosnia and Herzegovina",
      "Cote d'Ivoire": "Côte d'Ivoire", "Neukaledonien": "New Caledonia", "Hongkong": "Hong Kong" }[c] || c;
  };
})();
