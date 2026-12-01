/**
 * Canonical Destination Registry & Slug Normalization Utilities
 * Safe for both Server and Client components (no Node/DB imports).
 *
 * Coordinates and administrative metadata are verified geographic values
 * used to anchor maps, weather lookups, nearby POIs, and image validation.
 */

export interface CanonicalDestination {
  name: string;
  slug: string;
  aliases?: string[];
  state: string;
  country: string;
  coordinates: { lat: number; lng: number };
  altitudeMeters: number | null;
  temp: { min: number; max: number };
  bestSeason: string;
  categories: string[];
  searchQualifier: string;
  maxRadiusKm?: number;
  seasonalAdvisory?: string;
}

export const CANONICAL_DESTINATIONS: CanonicalDestination[] = [
  {
    name: "Kedarnath",
    slug: "kedarnath",
    aliases: ["kedarnath temple", "kedarnath dham", "kedarnath uttarakhand"],
    state: "Uttarakhand",
    country: "India",
    coordinates: { lat: 30.7352, lng: 79.0669 },
    altitudeMeters: 3583,
    temp: { min: -5, max: 15 },
    bestSeason: "May – June & September – October",
    categories: ["Pilgrimage", "Himalayas", "Trekking", "Spiritual"],
    searchQualifier: "Kedarnath Temple Rudraprayag Uttarakhand India",
    maxRadiusKm: 45,
    seasonalAdvisory:
      "Kedarnath Temple is closed during winter (typically November to April/early May) due to heavy snow. Motorable road ends at Gaurikund (~16 km uphill trek, pony, palki, or helicopter from Phata/Sersi/Guptkashi). No private vehicles or fuel stations exist inside Kedarnath town.",
  },
  {
    name: "Manali",
    slug: "manali",
    aliases: ["old manali", "solang", "kullu manali"],
    state: "Himachal Pradesh",
    country: "India",
    coordinates: { lat: 32.2432, lng: 77.1892 },
    altitudeMeters: 2050,
    temp: { min: -2, max: 22 },
    bestSeason: "October – February (Snow) & March – June (Pleasant)",
    categories: ["Mountains & Hills", "Adventure", "Snow", "Trekking"],
    searchQualifier: "Manali Himachal Pradesh India",
    maxRadiusKm: 45,
  },
  {
    name: "Goa",
    slug: "goa",
    aliases: ["north goa", "south goa"],
    state: "Goa",
    country: "India",
    coordinates: { lat: 15.2993, lng: 74.124 },
    altitudeMeters: 15,
    temp: { min: 22, max: 34 },
    bestSeason: "November – February",
    categories: ["Beaches & Islands", "Nightlife", "Heritage", "Coastal"],
    searchQualifier: "Goa beaches India",
    maxRadiusKm: 80,
  },
  {
    name: "Panaji",
    slug: "panaji",
    aliases: ["panjim", "panaji goa"],
    state: "Goa",
    country: "India",
    coordinates: { lat: 15.4909, lng: 73.8278 },
    altitudeMeters: 7,
    temp: { min: 22, max: 33 },
    bestSeason: "November – February",
    categories: ["Heritage", "Coastal", "Urban Explorations", "Culture"],
    searchQualifier: "Panaji Fontainhas Mandovi Goa India",
    maxRadiusKm: 35,
  },
  {
    name: "Jaipur",
    slug: "jaipur",
    aliases: ["pink city", "jaipur rajasthan"],
    state: "Rajasthan",
    country: "India",
    coordinates: { lat: 26.9124, lng: 75.7873 },
    altitudeMeters: 431,
    temp: { min: 8, max: 42 },
    bestSeason: "October – March",
    categories: ["Heritage & Culture", "Palaces", "Forts", "Shopping"],
    searchQualifier: "Jaipur Hawa Mahal Rajasthan India",
    maxRadiusKm: 40,
  },
  {
    name: "Bhubaneswar",
    slug: "bhubaneswar",
    aliases: ["bhubaneshwar", "bhubaneswar odisha"],
    state: "Odisha",
    country: "India",
    coordinates: { lat: 20.2961, lng: 85.8245 },
    altitudeMeters: 45,
    temp: { min: 15, max: 38 },
    bestSeason: "October – March",
    categories: ["Heritage & Culture", "Temples", "History", "Urban"],
    searchQualifier: "Bhubaneswar Lingaraj Temple Odisha India",
    maxRadiusKm: 50,
  },
  {
    name: "Guwahati",
    slug: "guwahati",
    aliases: ["guwahati assam", "gauhati"],
    state: "Assam",
    country: "India",
    coordinates: { lat: 26.1445, lng: 91.7362 },
    altitudeMeters: 55,
    temp: { min: 11, max: 33 },
    bestSeason: "October – April",
    categories: ["Riverfront", "Spiritual", "Northeast Gateway", "Culture"],
    searchQualifier: "Guwahati Brahmaputra Kamakhya Assam India",
    maxRadiusKm: 45,
  },
  {
    name: "Kolkata",
    slug: "kolkata",
    aliases: ["calcutta", "kolkata west bengal"],
    state: "West Bengal",
    country: "India",
    coordinates: { lat: 22.5726, lng: 88.3639 },
    altitudeMeters: 9,
    temp: { min: 13, max: 37 },
    bestSeason: "October – March",
    categories: ["Urban Explorations", "Heritage & Culture", "Food", "Art"],
    searchQualifier: "Kolkata Victoria Memorial Howrah Bridge India",
    maxRadiusKm: 40,
  },
  {
    name: "Ahmedabad",
    slug: "ahmedabad",
    aliases: ["amdavad", "ahmedabad gujarat"],
    state: "Gujarat",
    country: "India",
    coordinates: { lat: 23.0225, lng: 72.5714 },
    altitudeMeters: 53,
    temp: { min: 12, max: 42 },
    bestSeason: "November – February",
    categories: ["Heritage & Culture", "Urban Explorations", "Architecture", "Food"],
    searchQualifier: "Ahmedabad Sabarmati Adalaj Gujarat India",
    maxRadiusKm: 40,
  },
  {
    name: "Agra",
    slug: "agra",
    aliases: ["taj mahal", "agra uttar pradesh"],
    state: "Uttar Pradesh",
    country: "India",
    coordinates: { lat: 27.1767, lng: 78.0081 },
    altitudeMeters: 171,
    temp: { min: 8, max: 43 },
    bestSeason: "October – March",
    categories: ["Heritage & Culture", "Mughal History", "Architecture"],
    searchQualifier: "Agra Taj Mahal Uttar Pradesh India",
    maxRadiusKm: 40,
  },
  {
    name: "Shimla",
    slug: "shimla",
    state: "Himachal Pradesh",
    country: "India",
    coordinates: { lat: 31.1048, lng: 77.1734 },
    altitudeMeters: 2205,
    temp: { min: -1, max: 25 },
    bestSeason: "March – June & December – February",
    categories: ["Mountains & Hills", "Hill Station", "Heritage"],
    searchQualifier: "Shimla Ridge Himachal Pradesh India",
    maxRadiusKm: 40,
  },
  {
    name: "Leh Ladakh",
    slug: "leh-ladakh",
    aliases: ["leh", "ladakh"],
    state: "Ladakh",
    country: "India",
    coordinates: { lat: 34.1526, lng: 77.5771 },
    altitudeMeters: 3500,
    temp: { min: -15, max: 25 },
    bestSeason: "May – September",
    categories: ["Mountains & Hills", "Adventure", "Monasteries", "High Altitude"],
    searchQualifier: "Leh Ladakh Pangong Monastery India",
    maxRadiusKm: 120,
    seasonalAdvisory:
      "High altitude (3,500m+): acclimatize for 24–48 hours upon arrival. Mountain passes (Khardung La, Chang La) may close during winter snowfall.",
  },
  {
    name: "Munnar",
    slug: "munnar",
    state: "Kerala",
    country: "India",
    coordinates: { lat: 10.0889, lng: 77.0595 },
    altitudeMeters: 1532,
    temp: { min: 10, max: 25 },
    bestSeason: "September – March",
    categories: ["Mountains & Hills", "Tea Gardens", "Nature"],
    searchQualifier: "Munnar tea plantations Kerala India",
    maxRadiusKm: 40,
  },
  {
    name: "Gangtok",
    slug: "gangtok",
    state: "Sikkim",
    country: "India",
    coordinates: { lat: 27.3314, lng: 88.6138 },
    altitudeMeters: 1650,
    temp: { min: 4, max: 22 },
    bestSeason: "March – May & October – December",
    categories: ["Mountains & Hills", "Monasteries", "Nature"],
    searchQualifier: "Gangtok Sikkim Himalayas India",
    maxRadiusKm: 45,
  },
  {
    name: "Rishikesh",
    slug: "rishikesh",
    state: "Uttarakhand",
    country: "India",
    coordinates: { lat: 30.0869, lng: 78.2676 },
    altitudeMeters: 372,
    temp: { min: 6, max: 40 },
    bestSeason: "September – November & February – May",
    categories: ["Mountains & Hills", "Spiritual", "Adventure", "Yoga"],
    searchQualifier: "Rishikesh Lakshman Jhula Ganga Uttarakhand India",
    maxRadiusKm: 35,
  },
  {
    name: "Darjeeling",
    slug: "darjeeling",
    state: "West Bengal",
    country: "India",
    coordinates: { lat: 27.041, lng: 88.2663 },
    altitudeMeters: 2042,
    temp: { min: 2, max: 20 },
    bestSeason: "March – May & October – December",
    categories: ["Mountains & Hills", "Tea Gardens", "Views"],
    searchQualifier: "Darjeeling tea garden Kanchenjunga India",
    maxRadiusKm: 40,
  },
  {
    name: "Andaman",
    slug: "andaman",
    aliases: ["andaman islands", "port blair", "havelock"],
    state: "Andaman and Nicobar Islands",
    country: "India",
    coordinates: { lat: 11.6234, lng: 92.7265 },
    altitudeMeters: 16,
    temp: { min: 23, max: 31 },
    bestSeason: "October – May",
    categories: ["Beaches & Islands", "Diving", "Snorkeling"],
    searchQualifier: "Andaman Islands Havelock beach India",
    maxRadiusKm: 100,
  },
  {
    name: "Kochi",
    slug: "kochi",
    aliases: ["cochin", "fort kochi"],
    state: "Kerala",
    country: "India",
    coordinates: { lat: 9.9312, lng: 76.2673 },
    altitudeMeters: 4,
    temp: { min: 23, max: 33 },
    bestSeason: "October – March",
    categories: ["Beaches & Islands", "Heritage", "Backwaters"],
    searchQualifier: "Fort Kochi Chinese fishing nets Kerala India",
    maxRadiusKm: 35,
  },
  {
    name: "Pondicherry",
    slug: "pondicherry",
    aliases: ["puducherry", "pondy"],
    state: "Puducherry",
    country: "India",
    coordinates: { lat: 11.9416, lng: 79.8083 },
    altitudeMeters: 3,
    temp: { min: 22, max: 36 },
    bestSeason: "October – March",
    categories: ["Beaches & Islands", "Heritage", "French Quarter"],
    searchQualifier: "Pondicherry White Town Promenade Beach India",
    maxRadiusKm: 35,
  },
  {
    name: "Varkala",
    slug: "varkala",
    state: "Kerala",
    country: "India",
    coordinates: { lat: 8.7379, lng: 76.7163 },
    altitudeMeters: 20,
    temp: { min: 23, max: 33 },
    bestSeason: "October – March",
    categories: ["Beaches & Islands", "Cliffs", "Relaxation"],
    searchQualifier: "Varkala cliff beach Kerala India",
    maxRadiusKm: 30,
  },
  {
    name: "Lakshadweep",
    slug: "lakshadweep",
    state: "Lakshadweep",
    country: "India",
    coordinates: { lat: 10.5667, lng: 72.6417 },
    altitudeMeters: 2,
    temp: { min: 24, max: 32 },
    bestSeason: "October – May",
    categories: ["Beaches & Islands", "Coral Reefs", "Diving"],
    searchQualifier: "Lakshadweep islands turquoise lagoon India",
    maxRadiusKm: 120,
  },
  {
    name: "Udaipur",
    slug: "udaipur",
    state: "Rajasthan",
    country: "India",
    coordinates: { lat: 24.5854, lng: 73.7125 },
    altitudeMeters: 598,
    temp: { min: 10, max: 38 },
    bestSeason: "September – March",
    categories: ["Heritage & Culture", "Lakes", "Palaces"],
    searchQualifier: "Udaipur Lake Pichola City Palace Rajasthan India",
    maxRadiusKm: 40,
  },
  {
    name: "Varanasi",
    slug: "varanasi",
    aliases: ["kashi", "banaras"],
    state: "Uttar Pradesh",
    country: "India",
    coordinates: { lat: 25.3176, lng: 82.9739 },
    altitudeMeters: 81,
    temp: { min: 9, max: 40 },
    bestSeason: "October – March",
    categories: ["Heritage & Culture", "Spiritual", "Ghats"],
    searchQualifier: "Varanasi Dashashwamedh Ghat Ganga India",
    maxRadiusKm: 35,
  },
  {
    name: "Hampi",
    slug: "hampi",
    state: "Karnataka",
    country: "India",
    coordinates: { lat: 15.335, lng: 76.46 },
    altitudeMeters: 467,
    temp: { min: 16, max: 38 },
    bestSeason: "October – February",
    categories: ["Heritage & Culture", "UNESCO", "Ruins"],
    searchQualifier: "Hampi Virupaksha Temple ruins Karnataka India",
    maxRadiusKm: 35,
  },
  {
    name: "Lucknow",
    slug: "lucknow",
    state: "Uttar Pradesh",
    country: "India",
    coordinates: { lat: 26.8467, lng: 80.9462 },
    altitudeMeters: 123,
    temp: { min: 8, max: 42 },
    bestSeason: "October – March",
    categories: ["Heritage & Culture", "Food", "Architecture"],
    searchQualifier: "Lucknow Bara Imambara Rumi Darwaza India",
    maxRadiusKm: 35,
  },
  {
    name: "Mysore",
    slug: "mysore",
    aliases: ["mysuru"],
    state: "Karnataka",
    country: "India",
    coordinates: { lat: 12.2958, lng: 76.6394 },
    altitudeMeters: 763,
    temp: { min: 16, max: 34 },
    bestSeason: "October – March",
    categories: ["Heritage & Culture", "Palaces"],
    searchQualifier: "Mysore Palace Karnataka India",
    maxRadiusKm: 35,
  },
  {
    name: "Mumbai",
    slug: "mumbai",
    aliases: ["bombay"],
    state: "Maharashtra",
    country: "India",
    coordinates: { lat: 19.076, lng: 72.8777 },
    altitudeMeters: 14,
    temp: { min: 18, max: 35 },
    bestSeason: "November – February",
    categories: ["Urban Explorations", "Coastal", "Food", "Nightlife"],
    searchQualifier: "Mumbai Gateway of India Marine Drive",
    maxRadiusKm: 45,
  },
  {
    name: "New Delhi",
    slug: "new-delhi",
    aliases: ["delhi"],
    state: "Delhi",
    country: "India",
    coordinates: { lat: 28.6139, lng: 77.209 },
    altitudeMeters: 216,
    temp: { min: 7, max: 42 },
    bestSeason: "October – March",
    categories: ["Urban Explorations", "Heritage & Culture", "Food"],
    searchQualifier: "New Delhi India Gate Humayun Tomb",
    maxRadiusKm: 45,
  },
  {
    name: "Bengaluru",
    slug: "bengaluru",
    aliases: ["bangalore"],
    state: "Karnataka",
    country: "India",
    coordinates: { lat: 12.9716, lng: 77.5946 },
    altitudeMeters: 920,
    temp: { min: 15, max: 33 },
    bestSeason: "October – February",
    categories: ["Urban Explorations", "Parks", "Cafes", "Tech"],
    searchQualifier: "Bengaluru Vidhana Soudha Lalbagh India",
    maxRadiusKm: 40,
  },
  {
    name: "Hyderabad",
    slug: "hyderabad",
    state: "Telangana",
    country: "India",
    coordinates: { lat: 17.385, lng: 78.4867 },
    altitudeMeters: 542,
    temp: { min: 15, max: 40 },
    bestSeason: "October – March",
    categories: ["Urban Explorations", "Heritage", "Food"],
    searchQualifier: "Hyderabad Charminar Golconda India",
    maxRadiusKm: 40,
  },
  {
    name: "Chennai",
    slug: "chennai",
    aliases: ["madras"],
    state: "Tamil Nadu",
    country: "India",
    coordinates: { lat: 13.0827, lng: 80.2707 },
    altitudeMeters: 6,
    temp: { min: 21, max: 38 },
    bestSeason: "November – February",
    categories: ["Urban Explorations", "Beaches", "Temples"],
    searchQualifier: "Chennai Marina Beach Kapaleeshwarar Temple India",
    maxRadiusKm: 40,
  },
  {
    name: "Amritsar",
    slug: "amritsar",
    state: "Punjab",
    country: "India",
    coordinates: { lat: 31.634, lng: 74.8723 },
    altitudeMeters: 234,
    temp: { min: 4, max: 42 },
    bestSeason: "October – March",
    categories: ["Heritage & Culture", "Spiritual", "Food"],
    searchQualifier: "Amritsar Golden Temple Punjab India",
    maxRadiusKm: 40,
  },
  {
    name: "Srinagar",
    slug: "srinagar",
    state: "Jammu & Kashmir",
    country: "India",
    coordinates: { lat: 34.0837, lng: 74.7973 },
    altitudeMeters: 1585,
    temp: { min: -2, max: 30 },
    bestSeason: "April – October",
    categories: ["Mountains & Hills", "Lakes", "Nature"],
    searchQualifier: "Srinagar Dal Lake Kashmir India",
    maxRadiusKm: 45,
  },
  {
    name: "Chandigarh",
    slug: "chandigarh",
    state: "Chandigarh",
    country: "India",
    coordinates: { lat: 30.7333, lng: 76.7794 },
    altitudeMeters: 321,
    temp: { min: 6, max: 40 },
    bestSeason: "October – March",
    categories: ["Urban Explorations", "Architecture", "Gardens"],
    searchQualifier: "Chandigarh Sukhna Lake Rock Garden India",
    maxRadiusKm: 35,
  },
  {
    name: "Dehradun",
    slug: "dehradun",
    state: "Uttarakhand",
    country: "India",
    coordinates: { lat: 30.3165, lng: 78.0322 },
    altitudeMeters: 435,
    temp: { min: 6, max: 36 },
    bestSeason: "March – June & October – December",
    categories: ["Mountains & Hills", "Nature", "Gateway"],
    searchQualifier: "Dehradun Uttarakhand foothills India",
    maxRadiusKm: 40,
  },
  {
    name: "Jammu",
    slug: "jammu",
    state: "Jammu & Kashmir",
    country: "India",
    coordinates: { lat: 32.7266, lng: 74.857 },
    altitudeMeters: 327,
    temp: { min: 7, max: 40 },
    bestSeason: "October – March",
    categories: ["Heritage", "Spiritual"],
    searchQualifier: "Jammu Bahu Fort Vaishno Devi region India",
    maxRadiusKm: 45,
  },
  {
    name: "Thiruvananthapuram",
    slug: "thiruvananthapuram",
    aliases: ["trivandrum"],
    state: "Kerala",
    country: "India",
    coordinates: { lat: 8.5241, lng: 76.9366 },
    altitudeMeters: 10,
    temp: { min: 23, max: 33 },
    bestSeason: "October – February",
    categories: ["Beaches", "Temples", "Culture"],
    searchQualifier: "Thiruvananthapuram Kovalam Padmanabhaswamy Kerala India",
    maxRadiusKm: 35,
  },
  {
    name: "Visakhapatnam",
    slug: "visakhapatnam",
    aliases: ["vizag"],
    state: "Andhra Pradesh",
    country: "India",
    coordinates: { lat: 17.6868, lng: 83.2185 },
    altitudeMeters: 45,
    temp: { min: 19, max: 36 },
    bestSeason: "October – March",
    categories: ["Beaches", "Coastal", "Hills"],
    searchQualifier: "Visakhapatnam RK Beach Kailasagiri Andhra Pradesh India",
    maxRadiusKm: 40,
  },
  {
    name: "Madurai",
    slug: "madurai",
    state: "Tamil Nadu",
    country: "India",
    coordinates: { lat: 9.9252, lng: 78.1198 },
    altitudeMeters: 134,
    temp: { min: 21, max: 38 },
    bestSeason: "October – March",
    categories: ["Heritage & Culture", "Temples"],
    searchQualifier: "Madurai Meenakshi Temple Tamil Nadu India",
    maxRadiusKm: 35,
  },
  {
    name: "Vijayawada",
    slug: "vijayawada",
    state: "Andhra Pradesh",
    country: "India",
    coordinates: { lat: 16.5062, lng: 80.648 },
    altitudeMeters: 23,
    temp: { min: 19, max: 40 },
    bestSeason: "October – March",
    categories: ["Heritage", "Urban Explorations"],
    searchQualifier: "Vijayawada Prakasam Barrage Krishna River India",
    maxRadiusKm: 35,
  },
  {
    name: "Bhopal",
    slug: "bhopal",
    state: "Madhya Pradesh",
    country: "India",
    coordinates: { lat: 23.2599, lng: 77.4126 },
    altitudeMeters: 527,
    temp: { min: 10, max: 40 },
    bestSeason: "October – March",
    categories: ["Lakes", "Heritage", "Urban"],
    searchQualifier: "Bhopal Upper Lake Madhya Pradesh India",
    maxRadiusKm: 40,
  },
  {
    name: "Indore",
    slug: "indore",
    state: "Madhya Pradesh",
    country: "India",
    coordinates: { lat: 22.7196, lng: 75.8577 },
    altitudeMeters: 553,
    temp: { min: 10, max: 40 },
    bestSeason: "October – March",
    categories: ["Food", "Heritage", "Urban"],
    searchQualifier: "Indore Rajwada Palace Madhya Pradesh India",
    maxRadiusKm: 40,
  },
  {
    name: "Pune",
    slug: "pune",
    state: "Maharashtra",
    country: "India",
    coordinates: { lat: 18.5204, lng: 73.8567 },
    altitudeMeters: 560,
    temp: { min: 12, max: 37 },
    bestSeason: "October – March",
    categories: ["Urban", "Heritage", "Hills"],
    searchQualifier: "Pune Shaniwar Wada Maharashtra India",
    maxRadiusKm: 40,
  },
  {
    name: "Raipur",
    slug: "raipur",
    state: "Chhattisgarh",
    country: "India",
    coordinates: { lat: 21.2514, lng: 81.6296 },
    altitudeMeters: 298,
    temp: { min: 13, max: 41 },
    bestSeason: "October – March",
    categories: ["Urban", "Nature"],
    searchQualifier: "Raipur Chhattisgarh India",
    maxRadiusKm: 40,
  },
  {
    name: "Surat",
    slug: "surat",
    state: "Gujarat",
    country: "India",
    coordinates: { lat: 21.1702, lng: 72.8311 },
    altitudeMeters: 13,
    temp: { min: 15, max: 38 },
    bestSeason: "November – February",
    categories: ["Urban", "Coastal", "Food"],
    searchQualifier: "Surat Tapi River Gujarat India",
    maxRadiusKm: 40,
  },
  {
    name: "Patna",
    slug: "patna",
    state: "Bihar",
    country: "India",
    coordinates: { lat: 25.5941, lng: 85.1376 },
    altitudeMeters: 53,
    temp: { min: 9, max: 39 },
    bestSeason: "October – March",
    categories: ["Heritage", "History", "Riverfront"],
    searchQualifier: "Patna Golghar Ganga Bihar India",
    maxRadiusKm: 40,
  },
  {
    name: "Ranchi",
    slug: "ranchi",
    state: "Jharkhand",
    country: "India",
    coordinates: { lat: 23.3441, lng: 85.3096 },
    altitudeMeters: 651,
    temp: { min: 10, max: 36 },
    bestSeason: "October – March",
    categories: ["Waterfalls", "Nature", "Hills"],
    searchQualifier: "Ranchi Hundru Falls Jharkhand India",
    maxRadiusKm: 45,
  },
  {
    name: "Shillong",
    slug: "shillong",
    state: "Meghalaya",
    country: "India",
    coordinates: { lat: 25.5788, lng: 91.8933 },
    altitudeMeters: 1525,
    temp: { min: 6, max: 24 },
    bestSeason: "March – June & October – November",
    categories: ["Mountains & Hills", "Waterfalls", "Nature"],
    searchQualifier: "Shillong Umiam Lake Meghalaya India",
    maxRadiusKm: 50,
  },
  {
    name: "Imphal",
    slug: "imphal",
    state: "Manipur",
    country: "India",
    coordinates: { lat: 24.817, lng: 93.9368 },
    altitudeMeters: 786,
    temp: { min: 7, max: 30 },
    bestSeason: "October – March",
    categories: ["Lakes", "Culture", "Nature"],
    searchQualifier: "Imphal Loktak Lake Manipur India",
    maxRadiusKm: 45,
  },
  {
    name: "Kohima",
    slug: "kohima",
    state: "Nagaland",
    country: "India",
    coordinates: { lat: 25.6751, lng: 94.1086 },
    altitudeMeters: 1444,
    temp: { min: 6, max: 26 },
    bestSeason: "October – May",
    categories: ["Mountains & Hills", "Culture", "Heritage"],
    searchQualifier: "Kohima Dzukou Valley Nagaland India",
    maxRadiusKm: 45,
  },
  {
    name: "Agartala",
    slug: "agartala",
    state: "Tripura",
    country: "India",
    coordinates: { lat: 23.8315, lng: 91.2868 },
    altitudeMeters: 13,
    temp: { min: 11, max: 34 },
    bestSeason: "October – March",
    categories: ["Heritage", "Palaces", "Culture"],
    searchQualifier: "Agartala Ujjayanta Palace Tripura India",
    maxRadiusKm: 45,
  },
  {
    name: "Aizawl",
    slug: "aizawl",
    state: "Mizoram",
    country: "India",
    coordinates: { lat: 23.7271, lng: 92.7176 },
    altitudeMeters: 1132,
    temp: { min: 11, max: 28 },
    bestSeason: "October – March",
    categories: ["Mountains & Hills", "Culture"],
    searchQualifier: "Aizawl Mizoram hills India",
    maxRadiusKm: 40,
  },
  {
    name: "Itanagar",
    slug: "itanagar",
    state: "Arunachal Pradesh",
    country: "India",
    coordinates: { lat: 27.0844, lng: 93.6053 },
    altitudeMeters: 440,
    temp: { min: 10, max: 32 },
    bestSeason: "October – April",
    categories: ["Mountains & Hills", "Nature", "Monasteries"],
    searchQualifier: "Itanagar Arunachal Pradesh India",
    maxRadiusKm: 45,
  },
  {
    name: "Palampur",
    slug: "palampur",
    state: "Himachal Pradesh",
    country: "India",
    coordinates: { lat: 32.1109, lng: 76.5363 },
    altitudeMeters: 1220,
    temp: { min: 6, max: 28 },
    bestSeason: "March – June & September – November",
    categories: ["Mountains & Hills", "Tea Gardens", "Nature"],
    searchQualifier: "Palampur tea gardens Dhauladhar Himachal Pradesh India",
    maxRadiusKm: 35,
  },
  {
    name: "Ooty",
    slug: "ooty",
    aliases: ["udhagamandalam"],
    state: "Tamil Nadu",
    country: "India",
    coordinates: { lat: 11.4102, lng: 76.695 },
    altitudeMeters: 2240,
    temp: { min: 5, max: 22 },
    bestSeason: "March – June & October – November",
    categories: ["Mountains & Hills", "Tea Gardens", "Botanical"],
    searchQualifier: "Ooty Nilgiri hills Tamil Nadu India",
    maxRadiusKm: 35,
  },
  {
    name: "Guptkashi",
    slug: "guptkashi",
    state: "Uttarakhand",
    country: "India",
    coordinates: { lat: 30.525, lng: 79.0772 },
    altitudeMeters: 1319,
    temp: { min: 2, max: 25 },
    bestSeason: "April – June & September – November",
    categories: ["Pilgrimage", "Mountains & Hills"],
    searchQualifier: "Guptkashi Rudraprayag Uttarakhand India",
    maxRadiusKm: 35,
  },
  {
    name: "Chopta",
    slug: "chopta",
    aliases: ["chopta-tungnath", "tungnath"],
    state: "Uttarakhand",
    country: "India",
    coordinates: { lat: 30.4907, lng: 79.2272 },
    altitudeMeters: 2680,
    temp: { min: -4, max: 18 },
    bestSeason: "April – June & September – November",
    categories: ["Mountains & Hills", "Trekking", "Snow"],
    searchQualifier: "Chopta Tungnath meadows Uttarakhand India",
    maxRadiusKm: 35,
  },
  {
    name: "Ukhimath",
    slug: "ukhimath",
    state: "Uttarakhand",
    country: "India",
    coordinates: { lat: 30.5186, lng: 79.1706 },
    altitudeMeters: 1311,
    temp: { min: 2, max: 24 },
    bestSeason: "March – June & September – November",
    categories: ["Pilgrimage", "Mountains & Hills"],
    searchQualifier: "Ukhimath Omkareshwar Uttarakhand India",
    maxRadiusKm: 35,
  },
  {
    name: "Harshil Valley",
    slug: "harshil-valley",
    aliases: ["harshil", "harsil"],
    state: "Uttarakhand",
    country: "India",
    coordinates: { lat: 31.0383, lng: 78.7377 },
    altitudeMeters: 2620,
    temp: { min: -2, max: 20 },
    bestSeason: "April – June & September – November",
    categories: ["Mountains & Hills", "Valleys", "Nature"],
    searchQualifier: "Harsil Valley Uttarkashi Uttarakhand India",
    maxRadiusKm: 35,
  },
  {
    name: "Bali",
    slug: "bali",
    state: "Bali",
    country: "Indonesia",
    coordinates: { lat: -8.3405, lng: 115.092 },
    altitudeMeters: 15,
    temp: { min: 23, max: 31 },
    bestSeason: "April – October",
    categories: ["Beaches & Islands", "Culture", "Nature"],
    searchQualifier: "Bali Ubud Tanah Lot Indonesia",
    maxRadiusKm: 80,
  },
  {
    name: "Tokyo",
    slug: "tokyo",
    state: "Tokyo",
    country: "Japan",
    coordinates: { lat: 35.6762, lng: 139.6503 },
    altitudeMeters: 40,
    temp: { min: 2, max: 31 },
    bestSeason: "March – May & October – November",
    categories: ["Urban Explorations", "Culture", "Food"],
    searchQualifier: "Tokyo Shibuya Senso-ji Japan",
    maxRadiusKm: 45,
  },
  {
    name: "Paris",
    slug: "paris",
    state: "Ile-de-France",
    country: "France",
    coordinates: { lat: 48.8566, lng: 2.3522 },
    altitudeMeters: 35,
    temp: { min: 3, max: 25 },
    bestSeason: "April – June & September – October",
    categories: ["Urban Explorations", "Art", "Heritage"],
    searchQualifier: "Paris Eiffel Tower Seine France",
    maxRadiusKm: 35,
  },
  {
    name: "London",
    slug: "london",
    state: "England",
    country: "United Kingdom",
    coordinates: { lat: 51.5072, lng: -0.1276 },
    altitudeMeters: 11,
    temp: { min: 2, max: 23 },
    bestSeason: "May – September",
    categories: ["Urban Explorations", "Heritage", "Culture"],
    searchQualifier: "London Big Ben Thames UK",
    maxRadiusKm: 40,
  },
];

const RESERVED_NON_DESTINATIONS = new Set([
  "api",
  "auth",
  "chat",
  "destination",
  "destinations",
  "profile",
  "reset-password",
  "test",
  "trips",
  "login",
  "signup",
  "register",
  "favicon.ico",
  "robots.txt",
  "sitemap.xml",
  "non-existing-destination",
  "nonexistent",
  "not-found",
  "404",
  "null",
  "undefined",
]);

/**
 * Safely URL-decodes a string without throwing on malformed % sequences.
 */
export function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Normalizes any destination name or URL segment into a canonical lowercase hyphenated slug.
 * Never preserves leading/trailing hyphens (prevents "- kedarnath" bugs).
 */
export function toDestinationSlug(input: string): string {
  const decoded = safeDecodeURIComponent(String(input || ""))
    .trim()
    .toLowerCase()
    .replace(/['"`]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  // Check alias mapping to canonical slug if it matches an alias directly
  const byAlias = findCanonicalDestination(decoded);
  if (byAlias) return byAlias.slug;

  return decoded;
}

/**
 * Checks whether a slug looks like a valid destination slug (vs static asset, reserved route, or garbage).
 */
export function isValidDestinationSlugFormat(slug: string): boolean {
  if (!slug) return false;
  const cleaned = slug.trim().toLowerCase();
  if (cleaned.length < 2 || cleaned.length > 80) return false;
  if (RESERVED_NON_DESTINATIONS.has(cleaned)) return false;
  // Reject file extensions (.png, .js, .css, .ico, etc.)
  if (/\.[a-z0-9]{1,5}$/i.test(cleaned)) return false;
  // Reject obvious invalid/placeholder tokens
  if (/^(test|unknown|invalid|none|n-a|placeholder|non-existing)/i.test(cleaned)) return false;
  // Must contain at least two letters
  const letters = cleaned.match(/[a-z]/g);
  if (!letters || letters.length < 2) return false;
  return true;
}

/**
 * Formats a slug into a clean Title Case display name (e.g., "leh-ladakh" -> "Leh Ladakh").
 */
export function formatDestinationTitle(slugOrName: string): string {
  const found = findCanonicalDestination(slugOrName);
  if (found) return found.name;

  const decoded = safeDecodeURIComponent(String(slugOrName || ""))
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!decoded) return "";
  return decoded
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Finds a verified destination entry by exact slug, name, or alias.
 */
export function findCanonicalDestination(slugOrName: string): CanonicalDestination | null {
  if (!slugOrName) return null;
  const decoded = safeDecodeURIComponent(String(slugOrName))
    .trim()
    .toLowerCase()
    .replace(/^[\s\-_]+|[\s\-_]+$/g, "");

  if (!decoded) return null;
  const hyphenated = decoded.replace(/[\s_]+/g, "-").replace(/-+/g, "-");
  const spaced = decoded.replace(/[-_]+/g, " ").replace(/\s+/g, " ");

  for (const dest of CANONICAL_DESTINATIONS) {
    if (dest.slug === hyphenated || dest.name.toLowerCase() === spaced) {
      return dest;
    }
    if (dest.aliases?.some((a) => a.toLowerCase() === spaced || a.toLowerCase().replace(/\s+/g, "-") === hyphenated)) {
      return dest;
    }
  }
  return null;
}

/**
 * Cleanly extracts a destination name from natural language prompts like:
 * "Plan a budget-friendly Kedarnath trip with friends" -> "Kedarnath"
 */
export function extractCleanDestinationName(input: string): string {
  if (!input) return "";
  const raw = safeDecodeURIComponent(input).trim();

  // 1. Direct registry match
  const direct = findCanonicalDestination(raw);
  if (direct) return direct.name;

  // 2. Match known canonical destinations or aliases inside a full sentence (longest match first)
  const lowerRaw = raw.toLowerCase();
  const candidates: Array<{ token: string; name: string }> = [];
  for (const d of CANONICAL_DESTINATIONS) {
    candidates.push({ token: d.name.toLowerCase(), name: d.name });
    for (const a of d.aliases || []) {
      candidates.push({ token: a.toLowerCase(), name: d.name });
    }
  }
  candidates.sort((a, b) => b.token.length - a.token.length);
  for (const c of candidates) {
    const escaped = c.token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    if (regex.test(lowerRaw)) {
      return c.name;
    }
  }

  // 3. Fallback strip conversational fillers AND leading/trailing hyphens/punctuation
  const stripped = raw
    .replace(/\b(plan|make|create|build|suggest|give|a|an|the|budget-friendly|budget|friendly|cheap|affordable|luxury|relaxing|adventure-focused|adventure|short|long|trip|itinerary|vacation|tour|journey|travel|to|for|with|in|of|and|friends|family|couple|solo|honeymoon|days?|nights?|per|person|must-visit|places|scenic|spots|cafes|guide|me|please)\b/gi, " ")
    .replace(/\b\d+\b/g, " ")
    .replace(/₹\s*[\d,]+/g, " ")
    .replace(/\$?\s*[\d,]+/g, " ")
    .replace(/^[\s\-–—,.:;!?]+|[\s\-–—,.:;!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return stripped ? formatDestinationTitle(stripped) : raw.replace(/^[\s\-–—]+|[\s\-–—]+$/g, "").trim();
}

/**
 * Builds canonical `/destination/<slug>` URL consistently across the app.
 */
export function getDestinationUrl(destinationOrSlug: string): string {
  const slug = toDestinationSlug(destinationOrSlug);
  return `/destination/${encodeURIComponent(slug)}`;
}

/**
 * Checks if coordinates are valid finite non-zero WGS84 bounds.
 */
export function areValidCoordinates(
  coords?: { lat?: number; lng?: number } | null
): coords is { lat: number; lng: number } {
  if (!coords) return false;
  const { lat, lng } = coords;
  if (typeof lat !== "number" || typeof lng !== "number") return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat === 0 && lng === 0) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  return true;
}

/**
 * Haversine distance in kilometers between two coordinates.
 */
export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinDLng *
      sinDLng;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
